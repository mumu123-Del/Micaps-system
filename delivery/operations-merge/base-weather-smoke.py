"""Deterministic UI integration smoke: no live weather values are claimed by mocked fixtures."""
import json, os, pathlib
from playwright.sync_api import sync_playwright
ORIGIN=os.getenv('MICAPS_TEST_ORIGIN','http://127.0.0.1:3504')
modules=['map','point','outlooks','regions','space','labs','interactive-map','compact-map','classic-forecast','classic-storm','hazard-console','assistant','forecast','spot','china','geohazard','simulations','storm-center','developers','satellite']
results=[]
with sync_playwright() as p:
 browser=p.chromium.launch(channel='msedge',headless=True)
 page=browser.new_page(viewport={'width':1360,'height':850})
 errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 # Test only time alignment and drawing via an explicit TEST fixture; do not submit/save it.
 def fixture(route):
  route.fulfill(json={'model':'TEST-FIXTURE-NOT-OBSERVED','method':'nearest','fetchedAt':'2026-12-20T00:00:00Z','expiresAt':'2026-12-20T01:00:00Z','cached':False,'lats':[33,34,35],'lons':[111,112,113],'times':[f'2026-12-20T{hour:02d}:00' for hour in range(24)],'fields':{key:[[50]*9 for _ in range(24)] for key in ['cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high']}})
 page.route('**/api/live/cloud?*',fixture)
 page.goto(ORIGIN+'/?base=cloud',wait_until='domcontentloaded');page.wait_for_timeout(5000)
 assert page.get_by_label('工作台基础要素').locator('option').count()==75
 assert page.locator('aside input[type=checkbox]').count()>=74
 assert page.get_by_text('业务板块',exact=True).count()>0
 page.get_by_label('工作台分辨率').select_option('0.10')
 page.get_by_label('工作台云量').select_option('low_clouds');page.wait_for_timeout(400)
 assert page.locator('aside').get_by_role('button',name='低云',exact=True).count()>0
 page.locator('aside').get_by_role('button',name='低云',exact=True).click()
 assert not errors,errors
 results.append({'test':'workstation74-controls-toggle','result':'passed; synthetic fixture only'})
 page.unroute('**/api/live/cloud?*')
 page.goto(ORIGIN+'/operations/compact-map',wait_until='domcontentloaded');page.wait_for_timeout(1500)
 page.locator('.wd-layer-btn').filter(has_text='74').click();assert page.locator('.wd-ld-card').count()==74
 for lang in ['zh','en','ja','ko','fr','de','es','ru']:
  page.get_by_label('业务语言').select_option(lang);page.wait_for_timeout(100)
  assert page.locator('[lang="'+lang+'"]').count()>0
  results.append({'test':'full-map-language','language':lang,'cards':page.locator('.wd-ld-card').count()})
 for index,module in enumerate(modules):
  page.goto(ORIGIN+'/operations/'+module,wait_until='domcontentloaded');page.wait_for_timeout(700)
  select=page.get_by_label('业务语言');assert select.locator('option').count()==8
  lang=['zh','en','ja','ko','fr','de','es','ru'][index%8];select.select_option(lang)
  assert page.locator('[lang="'+lang+'"]').count()>0
  results.append({'test':'module-smoke','module':module,'language':lang})
 page.goto(ORIGIN+'/operations',wait_until='domcontentloaded');page.wait_for_timeout(500)
 page.mouse.move(1320,700);page.mouse.wheel(0,1500);page.wait_for_timeout(300);assert page.evaluate('scrollY')>0
 page.mouse.wheel(0,-3000);page.wait_for_timeout(300);assert page.evaluate('scrollY')==0
 page.goto(ORIGIN+'/cloud-radar',wait_until='domcontentloaded');page.wait_for_timeout(500);assert '/?base=cloud' in page.url
 assert not errors,errors
 results.append({'test':'scroll-and-legacy-redirect','result':'passed'})
 browser.close()
path=pathlib.Path(__file__).with_name('base-weather-browser-results.json');path.write_text(json.dumps({'origin':ORIGIN,'results':results,'pageerrors':errors,'limits':'UI tests; not all upstream products, algorithms or native Electron'},indent=2)+'\n',encoding='utf-8');print('PASS',len(results),'checks')
