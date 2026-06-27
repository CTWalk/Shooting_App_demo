import hashlib
import hmac
import json
import os
import subprocess
import time
from pathlib import Path

import requests

from shared.commerce import place_order
from shared.session import login

# App code (server.js) lives at the app root, two levels above this suite,
# so spawn it by absolute path and run it there regardless of pytest's cwd.
APP_ROOT = Path(__file__).parents[2]
SINK_URL = os.environ.get("WEBHOOK_SINK_URL", "http://127.0.0.1:4174")
SECRET = os.environ.get("WEBHOOK_OUT_SECRET", "test-out-secret").encode()


def deliveries(expected=1, timeout=6):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = requests.get(f"{SINK_URL}/__deliveries", timeout=2).json()
        if len(result) >= expected:
            return result
        time.sleep(0.05)
    return result


def valid_signature(delivery):
    raw = json.dumps(delivery["body"], separators=(",", ":")).encode()
    expected = "sha256=" + hmac.new(SECRET, raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, delivery["headers"]["x-signature"])


def test_outbound_order_delivery_is_signed():
    order = place_order(login("customer"))
    received = deliveries()
    assert len(received) == 1
    assert received[0]["body"]["type"] == "order_placed"
    assert received[0]["body"]["data"]["entityId"] == order["id"]
    assert valid_signature(received[0])


def test_outbound_retries_and_never_breaks_order_api():
    requests.post(f"{SINK_URL}/__failures", json={"count": 2, "status": 500}, timeout=2).raise_for_status()
    order = place_order(login("customer"))
    assert order["id"] == "ORD-2001"
    received = deliveries(expected=3)
    assert len(received) == 3
    assert len({item["body"]["id"] for item in received}) == 1


def test_webhook_feature_is_inert_when_unset(tmp_path):
    requests.delete(f"{SINK_URL}/__deliveries", timeout=2)
    env = os.environ.copy()
    for key in ["WEBHOOK_OUT_URL", "WEBHOOK_OUT_SECRET", "WEBHOOK_IN_SECRET", "WEBHOOK_OUT_EVENTS"]:
        env.pop(key, None)
    env["PORT"] = "4180"
    process = subprocess.Popen(
        ["node", str(APP_ROOT / "server.js")], cwd=APP_ROOT, env=env,
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            try:
                if requests.get("http://127.0.0.1:4180/api/state", timeout=0.5).ok:
                    break
            except requests.RequestException:
                time.sleep(0.05)
        requests.post(
            "http://127.0.0.1:4180/api/events",
            json={"eventType": "order_placed", "entityId": "ORD-INERT"},
            timeout=2,
        ).raise_for_status()
        time.sleep(0.2)
        assert requests.get(f"{SINK_URL}/__deliveries", timeout=2).json() == []
    finally:
        process.terminate()
        process.wait(timeout=5)
