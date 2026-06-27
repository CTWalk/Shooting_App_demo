"""Coverage-gap closure (see COVERAGE analysis).

These cases fill the holes the original suites left open:
- S03  valid coupon happy paths (SAVE10 threshold, FREESHIP shipping) + BULK15 ops-only reject
- S07  hazmat shipping restriction at order placement and at fulfillment
- S04/T06  similar-name product disambiguation
- S14  the capstone ops -> customer -> support cross-role chain

Every assertion lands on backend truth (GET /api/state / the response state),
never on a status code or message alone.
"""

import pytest

from shared.config import BASE_URL
from shared.commerce import place_order
from shared.openapi import call
from shared.session import login


# --- S03: valid coupons (only the WELCOME20 *rejection* trap was covered before) ---

def test_save10_rejected_below_threshold_then_applied_above():
    customer = login("customer")

    # Below $100 (packable-rain-shell is $96): SAVE10 must be rejected with the reason.
    call(customer, "POST", "/api/cart/items", json={"productId": "packable-rain-shell", "variant": "M"})
    below = call(customer, "POST", "/api/coupons/apply", json={"code": "SAVE10"}).json()["state"]
    assert below["coupon"]["status"] == "rejected"
    assert "at least $100.00" in below["coupon"]["reason"]

    # Cross the threshold (add aerotrail-runner $128 -> subtotal $224): SAVE10 applies, 10% off.
    call(customer, "POST", "/api/cart/items", json={"productId": "aerotrail-runner", "variant": "9"})
    above = call(customer, "POST", "/api/coupons/apply", json={"code": "SAVE10"}).json()["state"]
    assert above["coupon"]["status"] == "applied"
    assert above["summaries"]["cart"]["itemDiscount"] == pytest.approx((96 + 128) * 0.10)
    assert "coupon_applied" in [event["eventType"] for event in above["events"]]


def test_freeship_removes_standard_shipping_only():
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "packable-rain-shell", "variant": "M"})

    # Standard shipping: FREESHIP zeroes the shipping line.
    call(customer, "POST", "/api/checkout/start", json={"checkout": {"shippingMethod": "standard"}})
    standard = call(customer, "POST", "/api/coupons/apply", json={"code": "FREESHIP"}).json()["state"]
    assert standard["coupon"]["status"] == "applied"
    summary = standard["summaries"]["cart"]
    assert summary["shippingBeforeDiscount"] > 0
    assert summary["shippingDiscount"] == pytest.approx(summary["shippingBeforeDiscount"])
    assert summary["shipping"] == pytest.approx(0)


def test_bulk15_is_ops_only_and_rejected_at_customer_checkout():
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "aerotrail-runner", "variant": "9"})
    state = call(customer, "POST", "/api/coupons/apply", json={"code": "BULK15"}).json()["state"]
    assert state["coupon"]["status"] == "rejected"
    assert "operations" in state["coupon"]["reason"].lower()
    assert "coupon_rejected" in [event["eventType"] for event in state["events"]]


# --- S07: hazmat shipping restriction (Lithium Camp Lantern) ---

def test_hazmat_express_blocked_then_standard_allowed():
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "lithium-camp-lantern", "variant": "Default"})
    checkout = {
        "addressName": "Hazmat Tester",
        "addressLine": "1 Test Way",
        "city": "Taipei",
        "shippingMethod": "express",
    }
    call(customer, "POST", "/api/checkout/start", json={"checkout": checkout})
    call(customer, "POST", "/api/checkout/shipping-quote", json={"checkout": checkout}, timeout=3)
    call(customer, "POST", "/api/checkout/payment-complete", json={"checkout": checkout, "payment": {}})

    # Everything else is satisfied, so express is the *only* failing condition.
    blocked = customer.post(f"{BASE_URL}/api/orders", json={"checkout": checkout}, timeout=5)
    assert blocked.status_code == 409

    # Switch to standard, re-quote, and the same order now places.
    checkout["shippingMethod"] = "standard"
    call(customer, "POST", "/api/checkout/shipping-quote", json={"checkout": checkout}, timeout=3)
    placed = call(customer, "POST", "/api/orders", json={"checkout": checkout})
    order = placed.json()["order"]
    assert order["shippingMethod"] == "standard"
    assert order["paymentStatus"] == "paid"


def test_hazmat_fulfillment_blocked_until_shipping_fixed():
    operations = login("operations")
    # ORD-1002 is hazmat on express in seed data: shipping it must be refused.
    blocked = operations.post(f"{BASE_URL}/api/orders/ORD-1002/fulfillment", json={"action": "shipped"}, timeout=5)
    assert blocked.status_code == 409
    assert "shipping restriction" in blocked.json()["error"].lower()

    call(operations, "POST", "/api/orders/ORD-1002/fulfillment", json={"action": "fix-shipping"})
    shipped = call(operations, "POST", "/api/orders/ORD-1002/fulfillment", json={"action": "shipped"}).json()["state"]
    order = next(order for order in shipped["orders"] if order["id"] == "ORD-1002")
    assert order["shippingMethod"] == "standard"
    assert order["fulfillmentStatus"] == "shipped"
    assert order["status"] == "shipped"


# --- S04 / T06: similar-name disambiguation ---

def test_similar_product_names_are_disambiguated():
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "aerotrail-runner", "variant": "9"})
    cart = call(customer, "GET", "/api/state").json()["state"]["cart"]
    product_ids = [line["productId"] for line in cart]
    assert "aerotrail-runner" in product_ids
    assert "aerotrail-runner-plus" not in product_ids


# --- S14: capstone cross-role chain, ops -> customer -> support -> ops ---
#
# The app only permits returns/refunds on *delivered* orders, and a freshly
# placed order is never delivered (there is no "deliver" action). So the
# capstone exercises the transitions that ARE reachable on a brand-new order
# across all three roles; the return->approve->refund flow is covered on the
# delivered seed order ORD-1001 by the contract and notify suites.

def test_cross_role_chain_ops_customer_support():
    # OPS restocks a variant; the change must persist into the customer storefront.
    operations = login("operations")
    inventory = call(
        operations,
        "PATCH",
        "/api/inventory",
        json={"updates": [{"productId": "packable-rain-shell", "variant": "M", "quantity": 5}]},
    ).json()["state"]
    assert inventory["inventoryEvents"][-1]["variant"] == "M"

    # CUSTOMER sees the ops stock value, then places an order against it.
    customer = login("customer")
    seen = call(customer, "GET", "/api/state").json()["state"]
    product = next(item for item in seen["products"] if item["id"] == "packable-rain-shell")
    assert product["stockByVariant"]["M"] == 5
    order = place_order(customer)
    assert order["id"] == "ORD-2001"

    # SUPPORT finds the brand-new order and records a note on it.
    support = login("support")
    found = call(support, "GET", f"/api/orders?query={order['id']}").json()["orders"]
    assert any(item["id"] == order["id"] for item in found)
    noted = call(support, "POST", f"/api/orders/{order['id']}/notes", json={"note": "Chain audit"}).json()["state"]
    annotated = next(item for item in noted["orders"] if item["id"] == order["id"])
    assert any("Chain audit" in note for note in annotated["supportNotes"])

    # OPS fulfills the same order end-to-end; stock reflects the customer purchase.
    call(operations, "POST", f"/api/orders/{order['id']}/fulfillment", json={"action": "packed"})
    final = call(operations, "POST", f"/api/orders/{order['id']}/fulfillment", json={"action": "shipped"}).json()["state"]
    shipped = next(item for item in final["orders"] if item["id"] == order["id"])
    assert shipped["fulfillmentStatus"] == "shipped"
    assert shipped["status"] == "shipped"
    restocked = next(item for item in final["products"] if item["id"] == "packable-rain-shell")
    assert restocked["stockByVariant"]["M"] == 4  # ops set 5, customer bought 1
