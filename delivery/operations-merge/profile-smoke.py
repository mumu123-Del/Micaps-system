"""Run against a local production build; CSV is a synthetic test fixture, not observations."""
import os
from playwright.sync_api import sync_playwright
origin = os.environ.get('MICAPS_TEST_ORIGIN','http://127.0.0.1:3507')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    page=browser.new_page(viewport={'width':1600,'height':950})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_default_timeout(65000)
    page.goto(origin,wait_until='domcontentloaded')
    page.wait_for_timeout(4000)
    page.locator('.grid-selector summary').first.click()
    source=page.get_by_label('格点档案')
    source.select_option('gfs')
    page.locator('canvas.leaflet-tile').first.wait_for()
    page.locator('.grid-selector select').nth(4).select_option('1')
    page.locator('.leaflet-overlay-pane canvas').first.wait_for()
    source.select_option('')
    page.locator('[title*="Hodograph (T)"]').first.click()
    profile=page.locator('.profile-view')
    page.locator('.profile-view').get_by_role('button',name='时间–气压剖面',exact=True).click()
    page.locator('[aria-label="冬季时间—高度探高"]').wait_for()
    print('PASS winter height section')
    page.locator('.profile-view').get_by_role('button',name='Skew-T / Hodograph',exact=True).click()
    profile.locator('svg').nth(1).wait_for()
    coord=profile.locator('b').first.inner_text().replace(' ','')
    time=page.get_by_label('剖面有效时次').input_value().removesuffix('Z')+'Z'
    profile.get_by_role('button',name='时间–气压剖面',exact=True).click()
    pressure='500'
    assert profile.locator('tbody tr').filter(has_text='500').count()
    profile.get_by_role('button',name='误差检验',exact=True).click()
    assert not profile.locator('table').count()
    text=f'utc,lat,lon,pressure,height,temp,dewpoint,windDir,windSpeed\n{time},{coord},{pressure},100,15,10,90,5'
    profile.locator('input[type=file]').set_input_files({'name':'fixture.csv','mimeType':'text/csv','buffer':text.encode()})
    profile.locator('tbody tr').first.wait_for()
    assert profile.locator('tbody tr').count()==1
    search=profile.get_by_label('搜索探空站')
    search.fill('usm00072357')
    station=profile.get_by_label('实测探空站',exact=True)
    station.select_option('USM00072357')
    assert 'NORMAN' in station.locator('option:checked').inner_text()
    search.fill('')
    assert station.locator('option').count()>=814
    profile.locator('summary').filter(has_text='集合温度检验').click()
    models=profile.get_by_label('集合模式',exact=True)
    assert models.locator('option').count()>=22
    page.route('**/api/live/ensemble?*',lambda route: route.fulfill(json=[{'pressure':500,'members':[14,16]}]))
    calculate=profile.get_by_role('button',name='计算集合误差')
    calculate.click()
    row=profile.locator('[aria-label="集合温度统计"] tbody tr')
    row.wait_for()
    assert row.locator('td').all_inner_texts()==['2','15.00','1.00','0.00','0.50']
    models.select_option('ncep_gefs05')
    assert not row.count()
    page.unroute('**/api/live/ensemble?*')
    print('PASS station search and synthetic ensemble statistics, reset on switch')
    profile.get_by_role('button',name='三模式同层检验',exact=True).click()
    cached=profile.get_by_role('button',name='使用过期缓存复核')
    stats=profile.locator('[aria-label="三模式统计"] tbody tr')
    outcome=stats.nth(2).or_(cached).or_(profile.get_by_text('无法进行三模式',exact=False)).or_(profile.locator('[data-comparison="missing"]')).or_(profile.get_by_text('三模式与参考无共同气压层',exact=False))
    outcome.first.wait_for(timeout=25000)
    if cached.is_visible():
        assert stats.count()==0
        cached.click()
        profile.get_by_text('历史快照复核，非实时检验',exact=False).wait_for(timeout=2000)
        print('Snapshot review only: stale upstream cache')
    assert stats.count()==3,profile.inner_text()[-260:]
    matrix=profile.locator('[aria-label="三模式逐层误差"] tbody')
    assert matrix.locator('td').count()==3
    import math
    for metric in ['deltaT','deltaTd','deltaQ','deltaWindSpeed','vectorWindError']:
        profile.get_by_label('矩阵误差要素').select_option(metric)
        values=list(map(float,matrix.locator('td').all_inner_texts()))
        assert len(values)==3 and all(map(math.isfinite,values))
        if metric=='vectorWindError':assert min(values)>=0
    profile.get_by_role('button',name='单模式',exact=False).click()
    assert profile.locator('[aria-label="误差矩阵"] tbody tr').count()==1
    print('PASS archive, charts, section, single and three-model CSV verification')
    for route in ['interactive-map','compact-map']:
        page.goto(origin+'/operations/'+route,wait_until='domcontentloaded')
        page.locator('.wd-picker-btn').first.click()
        page.locator('.wd-meteo-tab').nth(4).click()
        profile.wait_for()
        page.get_by_label('剖面模式').select_option('OBS')
        profile.locator('svg').first.wait_for()
        print('PASS',route)
    assert not errors,errors
    browser.close()
