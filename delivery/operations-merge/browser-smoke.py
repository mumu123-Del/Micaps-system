import urllib.request,json,os
from playwright.sync_api import sync_playwright
BASE=os.environ.get('MICAPS_TEST_ORIGIN','http://127.0.0.1:3500')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    page=browser.new_page();errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(BASE+'/operations',wait_until='domcontentloaded')
    links=page.locator('a[href^="/operations/"]').evaluate_all('(nodes)=>nodes.map(n=>n.getAttribute("href"))')
    assert len(set(links))==20
    for path in links:
        page.goto(BASE+path,wait_until='domcontentloaded');page.wait_for_timeout(900)
        assert page.get_by_role('link',name='业务板块',exact=True).count()==1
    page.goto(BASE+'/regional-monitor',wait_until='domcontentloaded')
    assert page.url.endswith('/operations/regions')
    page.goto(BASE+'/',wait_until='domcontentloaded')
    page.get_by_role('button',name='显示',exact=True).click()
    assert page.get_by_text('雷神 · 世界区域监测…',exact=True).count()==0
    page.keyboard.press('Escape');page.reload(wait_until='domcontentloaded')
    page.get_by_role('button',name='帮助与反馈',exact=True).click()
    page.get_by_text('用户手册 / User Manual',exact=True).click()
    page.get_by_role('heading',name='08 · 综合业务与合并出处',exact=True).wait_for(timeout=8000)
    assert not errors,errors
    print('20 modules, redirect, menu removal and manual verified; no pageerror')
    browser.close()
