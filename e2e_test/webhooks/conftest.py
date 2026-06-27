import os
import time

import pytest
import requests

from shared.config import wait_for_ready
from shared.reset import reset_state

SINK_URL = os.environ.get("WEBHOOK_SINK_URL", "http://127.0.0.1:4174")


def wait_for_sink():
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        try:
            if requests.get(f"{SINK_URL}/__deliveries", timeout=1).ok:
                return
        except requests.RequestException:
            pass
        time.sleep(0.1)
    raise RuntimeError("Webhook sink did not become ready.")


@pytest.fixture(scope="session", autouse=True)
def ready_services():
    wait_for_ready()
    wait_for_sink()


@pytest.fixture(autouse=True)
def clean_state_and_sink():
    reset_state()
    requests.delete(f"{SINK_URL}/__deliveries", timeout=2).raise_for_status()
    requests.post(f"{SINK_URL}/__failures", json={"count": 0}, timeout=2).raise_for_status()
