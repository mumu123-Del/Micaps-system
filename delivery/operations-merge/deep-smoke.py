"""UI integration only: synthetic grid/auth fixtures do not represent observations or actual login."""
import os, pathlib
from playwright.sync_api import sync_playwright
origin=os.getenv('MICAPS_TEST_ORIGIN','http://127.0.0.1:3510')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    page=browser.new_page(viewport={'width':1600,'height':950})
    page.set_default_timeout(40000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    requests=[]
    def field(route):
        from urllib.parse import urlparse,parse_qs
        q=parse_qs(urlparse(route.request.url).query);step=q.get('step',['0.25'])[0];n=round(2/float(step))+1
        requests.append((q['field'][0],step))
        route.fulfill(json={'field':q['field'][0],'unit':'TEST','source':'SYNTHETIC-NOT-OBSERVED','method':'bilinear' if step=='0.10' else 'nearest','fetchedAt':'2026-12-20T00:00Z','lats':[33+i*float(step) for i in range(n)],'lons':[111+i*float(step) for i in range(n)],'times':['2026-12-20T%02d:00'%h for h in range(24)],'values':[[10]*n**2 for _ in range(24)]})
    page.route('**/api/live/field?*',field)
    page.goto(origin,wait_until='domcontentloaded');page.wait_for_timeout(3500)
    page.get_by_label('工作台基础要素').select_option('temp')
    page.get_by_role('button',name='定位数值网格').click()
    for step,dimensions in [('1.0','3×3'),('0.5','5×5'),('0.25','9×9'),('0.10','21×21')]:
        page.get_by_label('工作台分辨率').select_option(step)
        page.locator('[data-hud-interactive=true]').filter(has_text=dimensions).first.wait_for()
        assert ('temp',step) in requests
    print('PASS four grid resolutions, new request and dimension changes')
    page.goto(origin+'/account',wait_until='domcontentloaded')
    page.get_by_role('link',name='注册普通用户账号 →').click()
    page.wait_for_url('**/account/register')
    page.locator('[name=consent]').check()
    page.locator('[name=username]').fill('fixture_user')
    page.locator('[name=password]').fill('longpassword123')
    page.locator('[name=confirmPassword]').fill('differentpass123')
    page.get_by_role('button',name='创建账号',exact=True).click()
    assert '不一致' in page.locator('.account-error').inner_text()
    page.get_by_role('button',name='显示密码',exact=True).click()
    assert page.locator('[name=password]').get_attribute('type')=='text'
    page.route('**/api/account?*',lambda r:r.fulfill(status=201,json={'ok':True}))
    page.locator('[name=confirmPassword]').fill('longpassword123')
    page.get_by_role('button',name='创建账号',exact=True).click()
    page.locator('.account-success').wait_for()
    assert '注册成功' in page.locator('.account-success').inner_text()
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth')<=390
    print('PASS account validation, password toggle, mocked registration feedback, mobile layout')
    page.set_viewport_size({'width':1600,'height':950})
    page.goto(origin,wait_until='domcontentloaded');page.wait_for_timeout(2500)
    page.locator('.grid-selector summary').filter(has_text='本机资料').click()
    file=pathlib.Path(os.getenv('TEMP','C:/Users/ssau2013/AppData/Local/Temp'))/'micaps-grid-fixture.nc'
    if file.exists():
        page.get_by_label('导入格点文件').set_input_files(str(file))
        page.get_by_label('本机格点变量').wait_for()
        assert page.get_by_label('本机格点变量').locator('option').count()==2
        page.get_by_label('本机格点时次').select_option('1');page.get_by_label('本机格点层次').select_option('1')
        page.get_by_role('button',name='显示选中切片').click()
        page.locator('canvas.leaflet-tile').first.wait_for()
        print('PASS NetCDF multivariable/time/vertical slice and map rendering (synthetic file)')
    else: print('SKIP NetCDF fixture; generate a CF regular-grid file first')
    assert not errors,errors
    browser.close()
