import os
from playwright.sync_api import sync_playwright

base = os.environ.get('MICAPS_TEST_ORIGIN', 'http://127.0.0.1:3501')
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    for path in ('/operations', '/operations/regions', '/operations/satellite'):
        page.goto(base + path, wait_until='domcontentloaded')
        page.wait_for_timeout(1100)
        page.mouse.move(1250, 550)
        page.mouse.wheel(0, 1100)
        page.wait_for_timeout(400)
        down = page.evaluate('scrollY')
        assert down > 0, (path, down)
        page.mouse.wheel(0, -1100)
        page.wait_for_timeout(400)
        assert page.evaluate('scrollY') < down
    page.get_by_role('link', name='MICAPS 工作台', exact=True).click()
    page.wait_for_timeout(700)
    assert page.evaluate('getComputedStyle(document.documentElement).overflowY') == 'hidden'
    assert page.evaluate('scrollY') == 0
    assert not errors, errors
    browser.close()
    print('Business pages scroll both ways; workstation remains full-screen.')
