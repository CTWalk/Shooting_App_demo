import hashlib
import hmac
import json
import os
import subprocess

import psycopg
import pytest
import requests

from shared.commerce import place_order
from shared.config import BASE_URL, DATABASE_URL
from shared.openapi import call
from shared.session import login


pytestmark = pytest.mark.db


def scalar(db, query, params=()):
    return db.execute(query, params).fetchone()[0]


def test_schema_migration_and_seed_match_api(db):
    subprocess.run(
        ["node", "db.js", "migrate"],
        check=True,
        env={**os.environ, "DATABASE_URL": DATABASE_URL},
    )
    state = requests.get(f"{BASE_URL}/api/state", timeout=5).json()["state"]

    assert scalar(db, "SELECT max(version) FROM schema_migrations") == 1
    assert scalar(db, "SELECT count(*) FROM products") == len(state["products"]) == 6
    assert scalar(db, "SELECT count(*) FROM product_variants") == sum(
        len(product["variants"]) for product in state["products"]
    )
    assert scalar(db, "SELECT count(*) FROM orders") == len(state["orders"]) == 6
    assert scalar(db, "SELECT next_order_number FROM app_meta WHERE singleton") == state["nextOrderNumber"] == 2001


def test_backend_requires_database_url():
    env = os.environ.copy()
    env.pop("DATABASE_URL", None)
    result = subprocess.run(["node", "server.js"], capture_output=True, text=True, env=env)
    assert result.returncode != 0
    assert "DATABASE_URL is required" in result.stderr


def test_order_flow_persists_relations_atomically(db):
    order = place_order(login("customer"))

    row = db.execute(
        "SELECT customer_name, total, payment_status FROM orders WHERE id = %s",
        (order["id"],),
    ).fetchone()
    assert row[0] == "Automation Tester"
    assert float(row[1]) == pytest.approx(order["total"])
    assert row[2] == "paid"
    assert scalar(db, "SELECT count(*) FROM order_items WHERE order_id = %s", (order["id"],)) == 1
    assert scalar(
        db,
        "SELECT stock FROM product_variants WHERE product_id = %s AND variant = %s",
        ("packable-rain-shell", "M"),
    ) == 6
    assert scalar(db, "SELECT count(*) FROM cart_lines") == 0
    assert scalar(db, "SELECT count(*) FROM app_events WHERE event_type = 'order_placed'") == 1


def test_reset_restores_mutable_tables(db):
    customer = login("customer")
    call(customer, "POST", "/api/cart/items", json={"productId": "packable-rain-shell", "variant": "M"})
    assert scalar(db, "SELECT count(*) FROM cart_lines") == 1
    assert scalar(db, "SELECT count(*) FROM sessions") == 1

    requests.post(f"{BASE_URL}/api/reset", timeout=5).raise_for_status()

    assert scalar(db, "SELECT count(*) FROM cart_lines") == 0
    assert scalar(db, "SELECT count(*) FROM sessions") == 0
    assert scalar(db, "SELECT next_order_number FROM app_meta WHERE singleton") == 2001
    assert scalar(db, "SELECT event_type FROM app_events ORDER BY position DESC LIMIT 1") == "scenario_reset"


def test_constraints_rollback_invalid_stock(db):
    runner_before = scalar(
        db,
        "SELECT stock FROM product_variants WHERE product_id = %s AND variant = %s",
        ("aerotrail-runner", "9"),
    )
    shell_before = scalar(
        db,
        "SELECT stock FROM product_variants WHERE product_id = %s AND variant = %s",
        ("packable-rain-shell", "M"),
    )
    with pytest.raises(psycopg.errors.CheckViolation):
        with db.transaction():
            db.execute(
                "UPDATE product_variants SET stock = 2 WHERE product_id = %s AND variant = %s",
                ("aerotrail-runner", "9"),
            )
            db.execute(
                "UPDATE product_variants SET stock = -1 WHERE product_id = %s AND variant = %s",
                ("packable-rain-shell", "M"),
            )
    assert scalar(
        db,
        "SELECT stock FROM product_variants WHERE product_id = %s AND variant = %s",
        ("aerotrail-runner", "9"),
    ) == runner_before
    assert scalar(
        db,
        "SELECT stock FROM product_variants WHERE product_id = %s AND variant = %s",
        ("packable-rain-shell", "M"),
    ) == shell_before


def test_relational_constraints_reject_invalid_rows(db):
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        db.execute(
            "INSERT INTO sessions(id, user_id, created_at) VALUES ('bad-session', 'missing-user', now())"
        )
    with pytest.raises(psycopg.errors.UniqueViolation):
        db.execute(
            """INSERT INTO users(id, email, password, role, name, position)
               VALUES ('duplicate-email', 'CUSTOMER@example.com', 'x', 'customer', 'Duplicate', 99)"""
        )


def test_payment_webhook_duplicate_is_recorded_not_reapplied(db):
    raw = json.dumps(
        {"eventId": "db-repeat", "orderRef": "ORD-1003", "status": "paid"},
        separators=(",", ":"),
    ).encode()
    secret = os.environ.get("WEBHOOK_IN_SECRET", "test-in-secret").encode()
    signature = "sha256=" + hmac.new(secret, raw, hashlib.sha256).hexdigest()
    headers = {"Content-Type": "application/json", "X-Signature": signature}

    first = requests.post(f"{BASE_URL}/api/webhooks/payment", data=raw, headers=headers, timeout=5)
    second = requests.post(f"{BASE_URL}/api/webhooks/payment", data=raw, headers=headers, timeout=5)

    assert first.json()["applied"] is True
    assert second.json()["duplicate"] is True
    assert scalar(db, "SELECT count(*) FROM webhook_receipts WHERE event_id = 'db-repeat'") == 2
    assert scalar(
        db,
        "SELECT count(*) FROM app_events WHERE event_type = 'payment_webhook_received' AND entity_id = 'ORD-1003'",
    ) == 1
