import os
import time
from pathlib import Path

import pytest
from appium import webdriver
from appium.options.android import UiAutomator2Options
from appium.options.ios import XCUITestOptions
from shared.config import wait_for_ready
from shared.reset import reset_state

ROOT = Path(__file__).parents[2]


def first_webview(driver, timeout=30):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        webviews = [context for context in driver.contexts if context.startswith("WEBVIEW_")]
        if webviews:
            driver.switch_to.context(webviews[0])
            return webviews[0]
        time.sleep(0.5)
    raise AssertionError(f"No WEBVIEW context found. Contexts: {driver.contexts}")


@pytest.fixture(scope="session")
def platform():
    return os.environ.get("APPIUM_PLATFORM", "android").lower()


@pytest.fixture(autouse=True)
def clean_backend():
    if os.environ.get("RUN_APPIUM") != "1":
        pytest.skip("Set RUN_APPIUM=1 with an Appium server and emulator/simulator.")
    wait_for_ready()
    reset_state()


@pytest.fixture
def driver(platform):
    if os.environ.get("RUN_APPIUM") != "1":
        pytest.skip("Set RUN_APPIUM=1 with an Appium server and emulator/simulator.")
    server = os.environ.get("APPIUM_SERVER_URL", "http://127.0.0.1:4723")
    if platform == "ios":
        options = XCUITestOptions().load_capabilities({
            "platformName": "iOS",
            "appium:automationName": "XCUITest",
            "appium:app": os.environ["APPIUM_IOS_APP"],
            "appium:autoWebview": False,
            "appium:udid": os.environ["APPIUM_IOS_UDID"],
        })
    else:
        options = UiAutomator2Options().load_capabilities({
            "platformName": "Android",
            "appium:automationName": "UiAutomator2",
            "appium:app": str(ROOT / "android/app/build/outputs/apk/debug/app-debug.apk"),
            "appium:appPackage": "com.tpisoftware.commerceops",
            "appium:autoWebview": False,
        })
    session = webdriver.Remote(server, options=options)
    yield session
    session.quit()
