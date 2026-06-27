import requests

from .config import BASE_URL

CREDS = {
    "customer": "customer@example.com",
    "support": "support@example.com",
    "operations": "ops@example.com",
}


def login(role):
    session = requests.Session()
    response = session.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": CREDS[role], "password": "commerce-demo"},
        timeout=5,
    )
    response.raise_for_status()
    assert response.json()["user"]["role"] == role
    return session
