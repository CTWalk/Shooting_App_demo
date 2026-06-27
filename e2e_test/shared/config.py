import os
import time

import requests

BASE_URL = os.environ.get("APP_BASE_URL", "http://127.0.0.1:4173")
DATABASE_URL = os.environ.get(
    "DATABASE_URL",
    "postgresql://commerceops:commerceops@127.0.0.1:5432/commerceops",
)


def wait_for_ready(timeout=15):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            if requests.get(f"{BASE_URL}/api/state", timeout=1).ok:
                return
        except requests.RequestException:
            pass
        time.sleep(0.1)
    raise RuntimeError(f"CommerceOps did not become ready at {BASE_URL}")
