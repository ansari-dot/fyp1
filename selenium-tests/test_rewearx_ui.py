"""ReWearX browser tests (Selenium 4 + Pytest).

Needs the web client, the Node backend and the AI engine running.
Run from this folder:  python -m pytest
"""
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import (
    BASE_URL,
    CLOTHING_IMAGE,
    NON_CLOTHING_IMAGE,
    login,
    upload_to_hidden_input,
    wait,
)

AI_SECONDS = 90  # the AI engine can take a while on the first image


def body_text(drv):
    return drv.find_element(By.TAG_NAME, "body").text


# ---------------------------------------------------------------- TC-01
def test_login_success(driver, credentials):
    """A registered user with the right password lands on the Browse page."""
    login(driver, *credentials)
    wait(driver).until(EC.url_contains("/browse"))
    # Prove the user is really signed in: the welcome message appears and
    # an access token was stored.
    wait(driver).until(lambda d: "Welcome back" in body_text(d))
    assert driver.execute_script("return Object.keys(localStorage).length") > 0


# ---------------------------------------------------------------- TC-02
def test_login_wrong_password(driver, credentials):
    """A wrong password shows an error and the user stays on the login page."""
    email, _ = credentials
    login(driver, email, "WrongPass999")
    wait(driver).until(lambda d: "Invalid email or password" in body_text(d))
    assert "/login" in driver.current_url


# ---------------------------------------------------------------- TC-03
def test_protected_page_requires_login(driver):
    """A logged-out visitor who opens 'List an item' is sent to the login page."""
    driver.get(f"{BASE_URL}/items/new")
    wait(driver).until(EC.url_contains("/login"))
    assert "/login" in driver.current_url


def _open_listing_form_with_photo(driver, credentials, image_path):
    login(driver, *credentials)
    wait(driver).until(EC.url_contains("/browse"))
    driver.get(f"{BASE_URL}/items/new")
    file_input = wait(driver).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "input[type='file'][multiple]"))
    )
    upload_to_hidden_input(driver, file_input, image_path)
    analyse = wait(driver).until(
        EC.element_to_be_clickable((By.XPATH, "//button[contains(., 'Analyse with AI')]"))
    )
    analyse.click()


# ---------------------------------------------------------------- TC-04
def test_ai_analysis_fills_listing_fields(driver, credentials):
    """Analysing a clothing photo fills the listing form and marks fields as AI."""
    _open_listing_form_with_photo(driver, credentials, CLOTHING_IMAGE)
    wait(driver, AI_SECONDS).until(lambda d: "Detected:" in body_text(d))

    driver.find_element(By.XPATH, "//button[contains(., 'Continue')]").click()
    title = wait(driver).until(
        EC.visibility_of_element_located((By.CSS_SELECTOR, "input[maxlength='150']"))
    )
    ai_badges = driver.find_elements(By.XPATH, "//label/span[normalize-space()='AI']")
    assert title.get_attribute("value").strip() != "", "AI did not fill the title"
    assert len(ai_badges) >= 1, "No fields were marked as AI-filled"


# ---------------------------------------------------------------- TC-05
def test_non_clothing_image_is_rejected(driver, credentials):
    """A photo that is not clothing gets a warning instead of filled fields."""
    _open_listing_form_with_photo(driver, credentials, NON_CLOTHING_IMAGE)
    wait(driver, AI_SECONDS).until(lambda d: "fill the details yourself" in body_text(d))
    assert "Detected:" not in body_text(driver)


# ---------------------------------------------------------------- TC-07
def test_publish_listing(driver, credentials):
    """A logged-in user fills the listing form by hand and publishes it.

    Creates a real listing owned by the dedicated test account; its title
    starts with "[Selenium test]" so it is easy to find and remove.
    """
    import time
    from selenium.webdriver.support.ui import Select

    login(driver, *credentials)
    wait(driver).until(EC.url_contains("/browse"))
    driver.get(f"{BASE_URL}/items/new")

    # Step 1: photo
    file_input = wait(driver).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "input[type='file'][multiple]"))
    )
    upload_to_hidden_input(driver, file_input, CLOTHING_IMAGE)
    wait(driver).until(EC.element_to_be_clickable((By.XPATH, "//button[contains(., 'Continue')]"))).click()

    # Step 2: details, filled manually (no AI)
    title = f"[Selenium test] Knit sweater {int(time.time())}"
    wait(driver).until(
        EC.visibility_of_element_located((By.CSS_SELECTOR, "input[maxlength='150']"))
    ).send_keys(title)
    for sel in driver.find_elements(By.TAG_NAME, "select"):
        Select(sel).select_by_index(1)  # category, location, colour
    for group in ["Size", "Gender", "Condition", "Sleeve Length", "Pattern", "Occasion", "Season"]:
        button = driver.find_element(
            By.XPATH, f"//label[contains(., '{group}')]/following-sibling::div[1]//button[1]"
        )
        driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", button)
        button.click()
    driver.find_element(By.XPATH, "//button[contains(., 'Continue')]").click()

    # Step 3: review and publish
    wait(driver).until(
        EC.element_to_be_clickable((By.XPATH, "//button[contains(., 'Publish listing')]"))
    ).click()

    # Published listing opens on its own page and shows the title
    wait(driver, 60).until(lambda d: "/items/" in d.current_url and "/items/new" not in d.current_url)
    wait(driver).until(lambda d: title in body_text(d))
    assert driver.current_url.rstrip("/").split("/")[-1].isdigit()


# ---------------------------------------------------------------- TC-06
def test_visual_search_returns_matches(driver, credentials):
    """Searching with a clothing photo lists at least one matching item."""
    login(driver, *credentials)
    wait(driver).until(EC.url_contains("/browse"))
    # The "Welcome back" message covers the search button until it fades out.
    wait(driver, 20).until(lambda d: "Welcome back" not in body_text(d))
    wait(driver).until(
        EC.element_to_be_clickable((By.CSS_SELECTOR, "button[aria-label='Open AI Visual Search']"))
    ).click()
    file_input = wait(driver).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "input[type='file'][accept='image/*']"))
    )
    upload_to_hidden_input(driver, file_input, CLOTHING_IMAGE)

    heading = wait(driver, AI_SECONDS).until(
        EC.visibility_of_element_located((By.XPATH, "//h3[contains(., 'Matches Found')]"))
    )
    count = int(heading.text.split("(")[1].split(")")[0])
    assert count >= 1, "Visual search returned no matches"
