from pathlib import Path

import cv2
import numpy as np

from shared.openapi import call
from shared.session import login

BASELINE = Path(__file__).parent / "baseline" / "seed-report.png"


def read(path):
    image = cv2.imread(str(path))
    assert image is not None
    assert image.shape[:2] == (430, 840)
    return image


def ssim(left, right):
    left = cv2.cvtColor(left, cv2.COLOR_BGR2GRAY).astype(np.float64)
    right = cv2.cvtColor(right, cv2.COLOR_BGR2GRAY).astype(np.float64)
    c1, c2 = 6.5025, 58.5225
    mean_left, mean_right = left.mean(), right.mean()
    variance_left, variance_right = left.var(), right.var()
    covariance = ((left - mean_left) * (right - mean_right)).mean()
    return ((2 * mean_left * mean_right + c1) * (2 * covariance + c2)) / (
        (mean_left**2 + mean_right**2 + c1) * (variance_left + variance_right + c2)
    )


def components(image, rgb):
    target = np.array(rgb[::-1], dtype=np.int16)
    distance = np.max(np.abs(image.astype(np.int16) - target), axis=2)
    count, _, stats, _ = cv2.connectedComponentsWithStats((distance <= 8).astype(np.uint8), 8)
    return [stat for stat in stats[1:count] if stat[cv2.CC_STAT_AREA] >= 30]


def test_capture_is_fixed_size(capture):
    read(capture())


def test_seed_canvas_matches_baseline_and_blank_fails(capture):
    actual = read(capture())
    baseline = read(BASELINE)
    assert ssim(actual, baseline) >= 0.98
    assert ssim(np.full_like(actual, 255), baseline) < 0.98


def test_paid_and_failed_bars_match_backend(capture):
    image = read(capture())
    teal = components(image, (18, 107, 99))
    red = components(image, (180, 35, 24))
    state = call(login("operations"), "GET", "/api/reports").json()["state"]
    visible_orders = state["orders"][:8]
    paid = sum(order["paymentStatus"] == "paid" for order in visible_orders)
    failed = sum(order["paymentStatus"] == "failed" for order in visible_orders)
    assert sum(component[cv2.CC_STAT_AREA] > 300 for component in teal) == paid
    assert sum(component[cv2.CC_STAT_AREA] > 300 for component in red) == failed


def test_refund_marker_count_matches_report(capture):
    support = login("support")
    call(support, "POST", "/api/orders/ORD-1001/approve-return")
    call(support, "POST", "/api/orders/ORD-1001/refund")
    image = read(capture("refunded.png", no_reset=True))
    red = components(image, (180, 35, 24))
    markers = sum(80 <= component[cv2.CC_STAT_AREA] <= 220 for component in red)
    report = call(login("operations"), "GET", "/api/reports").json()["report"]
    assert markers == report["refundCount"] == 1
