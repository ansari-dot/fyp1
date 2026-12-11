# ReWearX browser tests (Selenium 4 + Pytest)

Six end-to-end tests that drive a real Chrome browser against the web app.

| ID | Test | What it checks |
|---|---|---|
| TC-01 | `test_login_success` | Correct login opens Browse and stores a session |
| TC-02 | `test_login_wrong_password` | Wrong password shows "Invalid email or password" and stays on /login |
| TC-03 | `test_protected_page_requires_login` | Logged-out visitor opening /items/new is sent to /login |
| TC-04 | `test_ai_analysis_fills_listing_fields` | "Analyse with AI" on a clothing photo fills the listing form (fields marked AI) |
| TC-05 | `test_non_clothing_image_is_rejected` | A non-clothing photo shows the "fill the details yourself" warning |
| TC-06 | `test_visual_search_returns_matches` | AI visual search with a clothing photo lists at least one match |

## Before running

1. Start MySQL, the AI engine (port 8090), the Node backend (port 4100) and the web client (port 5173).
2. Google Chrome must be installed. Selenium downloads the matching driver itself.
3. `pip install -r requirements.txt` (once).
4. Copy `.env.example` to `.env` and put in a **dedicated test account**, never a personal one.

## Run

```
cd selenium-tests
python -m pytest
```

Set `HEADLESS=1` in `.env` to run without opening a Chrome window.
When a test fails, a screenshot is saved in `screenshots/`.
