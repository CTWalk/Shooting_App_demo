from .openapi import call


def place_order(customer, product_id="packable-rain-shell", variant="M"):
    call(customer, "POST", "/api/cart/items", json={"productId": product_id, "variant": variant})
    checkout = {
        "addressName": "Automation Tester",
        "addressLine": "1 Test Way",
        "city": "Taipei",
        "shippingMethod": "standard",
    }
    call(customer, "POST", "/api/checkout/start", json={"checkout": checkout})
    call(customer, "POST", "/api/checkout/shipping-quote", json={"checkout": checkout}, timeout=3)
    call(customer, "POST", "/api/checkout/payment-complete", json={"checkout": checkout, "payment": {}})
    response = call(customer, "POST", "/api/orders", json={"checkout": checkout})
    assert response.status_code == 200
    return response.json()["order"]
