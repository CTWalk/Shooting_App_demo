import time

import requests
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

from shared.config import BASE_URL
from shared.testids import TEST_IDS
from mobile.conftest import first_webview


def by_testid(driver, testid):
    return WebDriverWait(driver, 15).until(
        lambda current: current.find_element(By.CSS_SELECTOR, f'[data-testid="{testid}"]')
    )


def login_customer(driver):
    by_testid(driver, TEST_IDS["loginEmail"]).send_keys("customer@example.com")
    by_testid(driver, TEST_IDS["loginPassword"]).send_keys("commerce-demo")
    by_testid(driver, TEST_IDS["loginSubmit"]).click()


def test_context_switch_lists_native_and_webview(driver):
    assert "NATIVE_APP" in driver.contexts
    webview = first_webview(driver)
    assert webview.startswith("WEBVIEW_")
    assert "CommerceOps" in driver.title


def test_shadow_picker_is_reachable_in_webview(driver):
    first_webview(driver)
    login_customer(driver)
    by_testid(driver, "store-product-aerotrail-runner").click()
    selected = driver.execute_script(
        'return document.querySelector(\'[data-testid="product-size-picker"]\')'
        '.shadowRoot.querySelector(\'[data-testid="size-option-9"]\')'
    )
    selected.click()
    assert "9" in by_testid(driver, TEST_IDS["productSizePicker"]).get_attribute("selected")


def test_s01_checkout_updates_backend_truth(driver):
    first_webview(driver)
    login_customer(driver)
    by_testid(driver, "store-product-packable-rain-shell").click()
    by_testid(driver, "product-variant-M").click()
    by_testid(driver, TEST_IDS["productAddToCart"]).click()
    by_testid(driver, TEST_IDS["cartCheckout"]).click()
    by_testid(driver, TEST_IDS["checkoutAddressName"]).send_keys("Appium Tester")
    by_testid(driver, TEST_IDS["checkoutAddressLine"]).send_keys("1 Mobile Way")
    by_testid(driver, TEST_IDS["checkoutCity"]).send_keys("Taipei")
    by_testid(driver, TEST_IDS["checkoutRequestQuote"]).click()
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        if requests.get(f"{BASE_URL}/api/state", timeout=1).json()["state"]["checkout"]["quoteStatus"] == "ready":
            break
        time.sleep(0.1)
    frame = by_testid(driver, TEST_IDS["checkoutPaymentFrame"])
    driver.switch_to.frame(frame)
    driver.find_element(By.NAME, "cardName").send_keys("Appium Tester")
    driver.find_element(By.NAME, "cardNumber").send_keys("4242424242424242")
    driver.find_element(By.NAME, "cardExpiry").send_keys("12/30")
    driver.find_element(By.NAME, "cardCvc").send_keys("123")
    driver.find_element(By.CSS_SELECTOR, 'button[type="submit"]').click()
    driver.switch_to.default_content()
    WebDriverWait(driver, 5).until(
        lambda _: requests.get(f"{BASE_URL}/api/state", timeout=1).json()["state"]["checkout"]["paymentComplete"]
    )
    by_testid(driver, TEST_IDS["checkoutPlaceOrder"]).click()
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline:
        state = requests.get(f"{BASE_URL}/api/state", timeout=1).json()["state"]
        if state["orders"][0]["id"] == "ORD-2001":
            break
        time.sleep(0.1)
    assert state["orders"][0]["paymentStatus"] == "paid"
    assert state["orders"][0]["fulfillmentStatus"] == "pending"


def test_native_web_roundtrip_preserves_webview_state(driver):
    webview = first_webview(driver)
    login_customer(driver)
    by_testid(driver, "store-product-packable-rain-shell").click()
    assert "#/product/" in driver.current_url
    driver.switch_to.context("NATIVE_APP")
    driver.back()
    driver.switch_to.context(webview)
    WebDriverWait(driver, 10).until(lambda current: current.current_url.endswith("#/store"))
