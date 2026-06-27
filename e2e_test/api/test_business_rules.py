from concurrent.futures import ThreadPoolExecutor
import time

import requests
import pytest

from shared.config import BASE_URL
from shared.openapi import call
from shared.session import login


def event_types():
    return [event["eventType"] for event in requests.get(f"{BASE_URL}/api/events", timeout=5).json()["events"]]


@pytest.mark.parametrize(
    ("method", "path", "body", "wrong_role"),
    [
        ("GET", "/api/reports", None, "customer"),
        ("GET", "/api/orders", None, "customer"),
        ("POST", "/api/orders", {"checkout": {}}, "support"),
        ("POST", "/api/cart/items", {"productId": "aerotrail-runner", "variant": "9"}, "support"),
        ("PATCH", "/api/cart/items/missing", {"quantity": 1}, "support"),
        ("DELETE", "/api/cart/items/missing", None, "support"),
        ("POST", "/api/coupons/apply", {"code": "SAVE10"}, "support"),
        ("POST", "/api/checkout/start", {}, "support"),
        ("POST", "/api/checkout/shipping-quote", {"checkout": {}}, "support"),
        ("POST", "/api/checkout/payment-complete", {}, "support"),
        ("POST", "/api/orders/ORD-1001/return-request", {"reason": "test"}, "support"),
        ("POST", "/api/orders/ORD-1001/notes", {"note": "test"}, "customer"),
        ("POST", "/api/orders/ORD-1001/approve-return", None, "customer"),
        ("POST", "/api/orders/ORD-1001/refund", None, "customer"),
        ("POST", "/api/orders/ORD-1001/fulfillment", {"action": "packed"}, "customer"),
        ("PATCH", "/api/inventory", {"updates": []}, "customer"),
    ],
)
def test_rbac_matrix(method, path, body, wrong_role):
    anonymous = requests.Session()
    response = call(anonymous, method, path, json=body, validate_request=False)
    assert response.status_code == 401
    response = call(login(wrong_role), method, path, json=body)
    assert response.status_code == 403
    assert "auth_role_denied" in event_types()


@pytest.mark.smoke
def test_welcome20_is_rejected_in_backend_truth():
    customer = login("customer")
    response = call(customer, "POST", "/api/coupons/apply", json={"code": "WELCOME20"})
    assert response.status_code == 200
    state = call(customer, "GET", "/api/state").json()["state"]
    assert state["coupon"]["status"] == "rejected"
    assert state["summaries"]["cart"]["itemDiscount"] == 0
    assert "coupon_rejected" in [event["eventType"] for event in state["events"]]


def test_failed_payment_refund_guard():
    support = login("support")
    response = call(support, "POST", "/api/orders/ORD-1003/refund")
    assert response.status_code == 409
    state = response.json()["state"]
    order = next(order for order in state["orders"] if order["id"] == "ORD-1003")
    assert order["refundStatus"] == "not_applicable"
    types = [event["eventType"] for event in state["events"]]
    assert "refund_attempted" in types
    assert "refund_succeeded" not in types


def test_shipping_quote_transitions_without_fixed_sleep():
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "summit-hydration-pack", "variant": "Default"})
    checkout = {
        "addressName": "Quote Tester",
        "addressLine": "1 Test Way",
        "city": "Taipei",
        "shippingMethod": "standard",
    }
    with ThreadPoolExecutor(max_workers=1) as pool:
        pending_request = pool.submit(
            call,
            customer,
            "POST",
            "/api/checkout/shipping-quote",
            json={"checkout": checkout},
            timeout=3,
        )
        deadline = time.monotonic() + 3
        saw_pending = False
        while time.monotonic() < deadline:
            state = requests.get(f"{BASE_URL}/api/state", timeout=1).json()["state"]
            saw_pending |= state["checkout"]["quoteStatus"] == "pending"
            if pending_request.done():
                break
            time.sleep(0.05)
        response = pending_request.result()
    assert response.status_code == 200
    assert saw_pending
    assert response.json()["state"]["checkout"]["quoteStatus"] == "ready"
    assert response.json()["state"]["checkout"]["quoteValue"] is not None


def test_inventory_zero_rejects_later_cart_add():
    operations = login("operations")
    response = call(
        operations,
        "PATCH",
        "/api/inventory",
        json={"updates": [{"productId": "aerotrail-runner", "variant": "9", "quantity": 0}]},
    )
    state = response.json()["state"]
    product = next(product for product in state["products"] if product["id"] == "aerotrail-runner")
    assert product["stockByVariant"]["9"] == 0
    assert state["inventoryEvents"][-1]["variant"] == "9"

    customer = login("customer")
    response = call(customer, "POST", "/api/cart/items", json={"productId": "aerotrail-runner", "variant": "9"})
    assert response.status_code == 409
    assert response.json()["state"]["cart"] == []
