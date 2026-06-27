import hashlib
import hmac
import json
import os

import pytest
import requests

from shared.config import BASE_URL
from shared.openapi import call, validate_response
from shared.session import login


def sign(payload):
    secret = os.environ.get("WEBHOOK_IN_SECRET", "test-in-secret").encode()
    return "sha256=" + hmac.new(secret, payload, hashlib.sha256).hexdigest()


@pytest.mark.smoke
def test_contract_smoke():
    response = requests.get(f"{BASE_URL}/api/state", timeout=5)
    validate_response(response)


def test_openapi_live_covers_every_documented_route():
    anonymous = requests.Session()
    for path in ["/api/auth/session", "/api/state", "/api/events", "/api/products"]:
        assert call(anonymous, "GET", path).status_code == 200

    customer = login("customer")
    assert call(customer, "POST", "/api/coupons/apply", json={"code": "WELCOME20"}).status_code == 200
    assert call(customer, "POST", "/api/checkout/start", json={}).status_code == 200
    assert call(customer, "POST", "/api/cart/items", json={"productId": "aerotrail-runner", "variant": "9"}).status_code == 200
    line_id = call(customer, "GET", "/api/state").json()["state"]["cart"][0]["lineId"]
    assert call(customer, "PATCH", f"/api/cart/items/{line_id}", json={"quantity": 2}).status_code == 200
    assert call(customer, "DELETE", f"/api/cart/items/{line_id}").status_code == 200
    assert call(customer, "POST", "/api/cart/items", json={"productId": "packable-rain-shell", "variant": "M"}).status_code == 200
    checkout = {
        "addressName": "API Contract",
        "addressLine": "1 Test Way",
        "city": "Taipei",
        "shippingMethod": "standard",
    }
    assert call(customer, "POST", "/api/checkout/shipping-quote", json={"checkout": checkout}, timeout=3).status_code == 200
    assert call(customer, "POST", "/api/checkout/payment-complete", json={"checkout": checkout, "payment": {}}).status_code == 200
    assert call(customer, "POST", "/api/orders", json={"checkout": checkout}).status_code == 200
    assert call(customer, "POST", "/api/orders/ORD-1001/return-request", json={"reason": "Contract test"}).status_code == 200
    assert call(customer, "POST", "/api/events", json={"eventType": "contract_smoke"}).status_code == 200
    assert call(customer, "POST", "/api/auth/logout").status_code == 200

    support = login("support")
    assert call(support, "GET", "/api/orders?query=ORD-1001").status_code == 200
    assert call(support, "POST", "/api/orders/ORD-1001/notes", json={"note": "Contract"}).status_code == 200
    assert call(support, "POST", "/api/orders/ORD-1001/approve-return").status_code == 200
    assert call(support, "POST", "/api/orders/ORD-1001/refund").status_code == 200

    operations = login("operations")
    assert call(operations, "GET", "/api/reports").status_code == 200
    assert call(operations, "PATCH", "/api/inventory", json={"updates": []}).status_code == 200
    assert call(operations, "POST", "/api/orders/ORD-1002/fulfillment", json={"action": "fix-shipping"}).status_code == 200

    raw = json.dumps({"eventId": "contract-1", "orderRef": "ORD-1003", "status": "paid"}, separators=(",", ":")).encode()
    response = requests.post(
        f"{BASE_URL}/api/webhooks/payment",
        data=raw,
        headers={"Content-Type": "application/json", "X-Signature": sign(raw)},
        timeout=5,
    )
    validate_response(response)
    assert response.status_code == (200 if os.environ.get("WEBHOOK_IN_SECRET") else 401)

    assert call(anonymous, "POST", "/api/reset").status_code == 200
