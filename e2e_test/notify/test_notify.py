import hashlib
import hmac
import json
import os
import subprocess
import time
from pathlib import Path

import requests

from shared.commerce import place_order
from shared.openapi import call
from shared.session import login

# notify/index.js is app code at the app root, two levels above this suite.
APP_ROOT = Path(__file__).parents[2]
MOCK_URL = os.environ.get("MOCK_CHAT_URL", "http://127.0.0.1:4176")
NOTIFY_URL = os.environ.get("NOTIFY_URL", "http://127.0.0.1:4175")
SECRET = os.environ.get("WEBHOOK_OUT_SECRET", "test-out-secret").encode()


def captured(expected=2, timeout=6):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = requests.get(f"{MOCK_URL}/__captured", timeout=2).json()
        if len(result) >= expected:
            return result
        time.sleep(0.05)
    return result


def signed_event(event_type, order_id, details=None):
    event = {
        "id": "notify-direct",
        "type": event_type,
        "occurredAt": "2026-06-22T00:00:00.000Z",
        "data": {
            "timestamp": "2026-06-22T00:00:00.000Z",
            "role": "test",
            "route": "",
            "eventType": event_type,
            "entityType": "order",
            "entityId": order_id,
            "details": details or {},
        },
    }
    raw = json.dumps(event, separators=(",", ":")).encode()
    signature = "sha256=" + hmac.new(SECRET, raw, hashlib.sha256).hexdigest()
    return raw, signature


def test_receiver_rejects_bad_signature():
    response = requests.post(NOTIFY_URL, data=b"{}", headers={"X-Signature": "sha256=bad"}, timeout=2)
    assert response.status_code == 401


def test_order_fans_out_exact_slack_and_telegram_messages():
    order = place_order(login("customer"))
    messages = captured()
    expected = f"✅ Order {order['id']} placed — total ${order['total']:.2f}"
    assert messages == [
        {"path": "/slack/webhook", "headers": messages[0]["headers"], "body": {"text": expected}},
        {
            "path": "/bottest-token/sendMessage",
            "headers": messages[1]["headers"],
            "body": {"chat_id": "test-chat", "text": expected},
        },
    ]


def test_refund_template():
    support = login("support")
    call(support, "POST", "/api/orders/ORD-1001/approve-return")
    call(support, "POST", "/api/orders/ORD-1001/refund")
    messages = captured()
    expected = "💸 Refund issued for ORD-1001"
    assert messages[0]["body"]["text"] == expected
    assert messages[1]["body"]["text"] == expected


def test_notify_targets_are_inert_when_unset():
    env = os.environ.copy()
    env["NOTIFY_PORT"] = "4181"
    env["WEBHOOK_OUT_SECRET"] = SECRET.decode()
    for key in ["NOTIFY_SLACK_WEBHOOK", "NOTIFY_TELEGRAM_TOKEN", "NOTIFY_TELEGRAM_CHAT"]:
        env.pop(key, None)
    process = subprocess.Popen(
        ["node", str(APP_ROOT / "notify" / "index.js")], cwd=APP_ROOT, env=env,
        stdout=subprocess.DEVNULL,
    )
    try:
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            try:
                raw, signature = signed_event("order_placed", "ORD-INERT", {"total": 1})
                response = requests.post(
                    "http://127.0.0.1:4181/",
                    data=raw,
                    headers={"X-Signature": signature},
                    timeout=0.5,
                )
                if response.ok:
                    break
            except requests.RequestException:
                time.sleep(0.05)
        time.sleep(0.1)
        assert requests.get(f"{MOCK_URL}/__captured", timeout=2).json() == []
    finally:
        process.terminate()
        process.wait(timeout=5)
