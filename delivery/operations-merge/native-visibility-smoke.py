import os, subprocess, tempfile, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright

home = Path(os.environ['MICAPS_IDV_HOME'])
with tempfile.TemporaryDirectory() as tmp:
    subprocess.run(['javac','-d',tmp,str(Path(__file__).with_name('NativeProbe.java'))],check=True)
    native = subprocess.check_output([str(home/'jre/bin/java'),'-Djava.awt.headless=true','-cp',tmp+os.pathsep+str(home/'*'),'NativeProbe'],timeout=30)
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge');s=b.new_page();s.set_default_timeout(12000)
    s.goto(os.environ['MICAPS_TEST_ORIGIN'],wait_until='domcontentloaded');s.wait_for_timeout(1500)
    s.locator('.grid-selector summary').filter(has_text='本机资料').click()
    s.get_by_text('XIDV 单等值面模板').click()
    def load(xml):
        s.get_by_label('读取 XIDV 模板').set_input_files(dict(name='native.xidv',mimeType='application/xml',buffer=xml))
    load(native)
    checks=s.get_by_role('group',name='原生等值面可见性').get_by_role('checkbox')
    assert not checks.nth(0).is_checked() and checks.nth(1).is_checked()
    checks.nth(0).check();checks.nth(1).uncheck()
    with s.expect_download() as dl:s.get_by_text('导出含可见性的工作空间副本').click()
    xml=dl.value.path().read_bytes()
    assert [x.text for x in ET.fromstring(xml).findall('.//property[@name="DisplayVisibility"]/boolean')]==['true','false']
    load(native);s.wait_for_timeout(300);assert not checks.nth(0).is_checked()
    load(xml);s.wait_for_timeout(300);assert checks.nth(0).is_checked() and not checks.nth(1).is_checked()
    print('PASS native IDV control pair -> browser visibility edit -> XML -> browser reload')
    b.close()
