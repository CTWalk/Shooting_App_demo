from .config import wait_for_ready
from .reset import reset_state
from .session import login


def test_shared_harness():
    wait_for_ready()
    state = reset_state()
    assert state["nextOrderNumber"] == 2001
    session = login("customer")
    assert "commerceops_session" in session.cookies
