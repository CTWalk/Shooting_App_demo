import requests

from .config import BASE_URL


def reset_state():
    response = requests.post(f"{BASE_URL}/api/reset", timeout=5)
    response.raise_for_status()
    state = response.json()["state"]
    assert state["nextOrderNumber"] == 2001
    assert state["cart"] == []
    return state
