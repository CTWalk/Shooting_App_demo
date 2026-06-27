import pytest
import psycopg

from shared.config import DATABASE_URL, wait_for_ready
from shared.reset import reset_state


@pytest.fixture(scope="session", autouse=True)
def ready_services():
    wait_for_ready()


@pytest.fixture(autouse=True)
def clean_state():
    reset_state()


@pytest.fixture
def db():
    with psycopg.connect(DATABASE_URL, autocommit=True) as connection:
        yield connection
