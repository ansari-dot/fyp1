"""Shared Selenium setup for the ReWearX browser tests."""
import os
from datetime import datetime
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
SCREENSHOTS = HERE / "screenshots"


def _load_env_file():
    """Read selenium-tests/.env (KEY=VALUE lines) without extra libraries."""
    env_file = HERE / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())


_load_env_file()

BASE_URL = os.environ.get("REWEARX_BASE_URL", "http://localhost:5173").rstrip("/")

# Existing project images (from the mobile app's sample assets).
IMAGES = REPO / "mobile-app" / "assets" / "images"
CLOTHING_IMAGE = IMAGES / "products" / "sweater.jpg"
NON_CLOTHING_IMAGE = IMAGES / "react-logo@3x.png"


@pytest.fixture
def credentials():
    email = os.environ.get("REWEARX_E2E_EMAIL")
    password = os.environ.get("REWEARX_E2E_PASSWORD")
    if not email or not password:
        pytest.fail("Set REWEARX_E2E_EMAIL and REWEARX_E2E_PASSWORD in selenium-tests/.env")
    return email, password


@pytest.fixture
def driver():
    """A fresh Chrome window per test, so no login state leaks between tests."""
    options = webdriver.ChromeOptions()
    if os.environ.get("HEADLESS", "0") == "1":
        options.add_argument("--headless=new")
    options.add_argument("--window-size=1400,1000")
    drv = webdriver.Chrome(options=options)  # Selenium Manager finds the driver
    drv.implicitly_wait(0)
    yield drv
    drv.quit()


def wait(drv, seconds=15):
    return WebDriverWait(drv, seconds)


def login(drv, email, password):
    """Log in through the real login page."""
    drv.get(f"{BASE_URL}/login")
    wait(drv).until(EC.visibility_of_element_located((By.ID, "email"))).send_keys(email)
    drv.find_element(By.ID, "password").send_keys(password)
    # Click the submit button of the form that holds the password field
    # (the navbar also has a submit button, for its search box).
    drv.find_element(By.XPATH, "//form[.//input[@id='password']]//button[@type='submit']").click()


def upload_to_hidden_input(drv, input_element, file_path):
    """File inputs in the app are hidden behind styled buttons; reveal, then type the path."""
    drv.execute_script("arguments[0].classList.remove('hidden'); arguments[0].style.display='block';", input_element)
    input_element.send_keys(str(file_path))


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    """Save a screenshot whenever a test fails."""
    outcome = yield
    report = outcome.get_result()
    if report.when == "call" and report.failed:
        drv = item.funcargs.get("driver")
        if drv is not None:
            SCREENSHOTS.mkdir(exist_ok=True)
            name = f"{item.name}_{datetime.now():%Y%m%d_%H%M%S}.png"
            drv.save_screenshot(str(SCREENSHOTS / name))
            print(f"\nScreenshot saved: {SCREENSHOTS / name}")
