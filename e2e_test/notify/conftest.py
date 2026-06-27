import os
import time

import pytest
import requests

from shared.config import wait_for_ready
from shared.reset import reset_state

MOCK_URL = os.environ.get("MOCK_CHAT_URL", "http://127.0.0.1:4176")


@pytest.fixture(scope="session", autouse=True)
def ready_services():
    wait_for_ready()
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        try:
            if requests.get(f"{MOCK_URL}/__captured", timeout=1).ok:
                return
        except requests.RequestException:
            pass
        time.sleep(0.1)
    raise RuntimeError("Mock chat did not become ready.")


@pytest.fixture(autouse=True)
def clean_state_and_mock():
    reset_state()
    requests.delete(f"{MOCK_URL}/__captured", timeout=2).raise_for_status()
