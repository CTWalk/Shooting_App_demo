import hashlib
import hmac
import json
import os

import requests

from shared.config import BASE_URL

SECRET = os.environ.get("WEBHOOK_IN_SECRET", "test-in-secret").encode()


def payload(event_id="evt-1", order_ref="ORD-1003", status="paid"):
    return json.dumps(
        {"eventId": event_id, "orderRef": order_ref, "status": status},
        separators=(",", ":"),
    ).encode()


def signature(raw, secret=SECRET):
    return "sha256=" + hmac.new(secret, raw, hashlib.sha256).hexdigest()


def send(raw, signed=True):
    headers = {"Content-Type": "application/json"}
    if signed:
        headers["X-Signature"] = signature(raw)
    return requests.post(f"{BASE_URL}/api/webhooks/payment", data=raw, headers=headers, timeout=5)


def test_inbound_signature_and_state_apply():
    assert send(payload(), signed=False).status_code == 401
    assert send(payload(), signed=True).status_code == 200
    state = requests.get(f"{BASE_URL}/api/state", timeout=5).json()["state"]
    order = next(order for order in state["orders"] if order["id"] == "ORD-1003")
    assert order["paymentStatus"] == "paid"
    assert order["status"] == "paid"
    assert order["fulfillmentStatus"] == "pending"
    assert state["events"][-1]["eventType"] == "payment_webhook_received"


def test_inbound_idempotency_records_duplicate_without_reapply():
    raw = payload("evt-repeat")
    assert send(raw).json()["applied"] is True
    first = requests.get(f"{BASE_URL}/api/state", timeout=5).json()["state"]
    event_count = len(first["events"])
    assert send(raw).json()["duplicate"] is True
    second = requests.get(f"{BASE_URL}/api/state", timeout=5).json()["state"]
    assert len(second["webhookReceipts"]) == 2
    assert len(second["events"]) == event_count


def test_inbound_error_codes():
    malformed = b'{"eventId":'
    assert requests.post(
        f"{BASE_URL}/api/webhooks/payment",
        data=malformed,
        headers={"Content-Type": "application/json", "X-Signature": signature(malformed)},
        timeout=5,
    ).status_code == 400
    assert send(payload("evt-bad-status", status="other")).status_code == 400
    assert send(payload("evt-missing", order_ref="ORD-9999")).status_code == 404
