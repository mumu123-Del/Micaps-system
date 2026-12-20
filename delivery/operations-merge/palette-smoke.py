import json, os, zipfile, tempfile, pathlib
from playwright.sync_api import sync_playwright

home = pathlib.Path(os.environ['MICAPS_IDV_HOME'])
with zipfile.ZipFile(home / 'idv.jar') as jar:
    xml = jar.read('ucar/unidata/idv/resources/colortables/extra.xml')
scene = dict(version=1, data=dict(field='test', unit='K', valid='', projection='test', width=4, height=4,
             levels=[1000, 500], levelUnit='hPa', values=list(range(32))),
             view=dict(yaw=32, tilt=26, cut=.5, density=7, surface=False))
with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page()
    page.set_default_timeout(12000)
    page.goto(os.environ['MICAPS_TEST_ORIGIN'], wait_until='domcontentloaded')
    page.wait_for_timeout(1800)
    page.locator('.grid-selector summary').filter(has_text='本机资料').click()
    page.get_by_label('恢复三维场景').set_input_files(dict(name='test.json', mimeType='application/json', buffer=json.dumps(scene).encode()))
    page.get_by_text('色表 · MICAPS').click()
    page.get_by_label('导入 IDV 色表').set_input_files(dict(name='table.xml', mimeType='application/xml', buffer=xml))
    page.get_by_role('button', name='PressureMSL').click()
    canvas = page.locator('dialog canvas')
    before = canvas.screenshot()
    page.get_by_text('反转色表').click()
    assert canvas.screenshot() != before
    with page.expect_download() as dl:
        page.get_by_text('导出 IDV 色表').click()
    import xml.etree.ElementTree as ET
    table = ET.fromstring(dl.value.path().read_bytes())
    assert table.findtext('.//property[@name="Name"]/string') == 'PressureMSL'
    original = next(o for o in ET.fromstring(xml).iter('object') if o.findtext('property[@name="Name"]/string') == 'PressureMSL')
    def channels(node):
        return [list(map(float, a.text.split(','))) for a in node.findall('.//property[@name="Table"]/array/parray')]
    assert len(channels(table)) == 4 and channels(table) == [c[::-1] for c in channels(original)]
    print('PASS IDV PressureMSL import, visible inversion, exact RGBA XML export')
    browser.close()
