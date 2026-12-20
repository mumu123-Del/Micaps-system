import os, xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright

# Deliberately synthetic; tests the supported XML subset, not native IDV persistence.
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',args=['--enable-unsafe-swiftshader'])
    s=b.new_page();s.set_default_timeout(50000)
    origin=os.environ['MICAPS_TEST_ORIGIN']
    run=s.request.get(origin+'/api/idv/volume?catalog=runs').json()[0]
    stamp=run[:10].replace('-','')+'_'+run[11:13]+'00'
    xml=f'''<object class="java.util.Hashtable">
    <object class="ucar.unidata.data.grid.GeoGridDataSource"><property name="Sources"><string>https://thredds.ucar.edu/thredds/dodsC/grib/NCEP/GFS/Global_0p25deg/GFS_Global_0p25deg_{stamp}.grib2</string></property></object>
    <object class="ucar.unidata.idv.MapViewManager"><property name="DisplayMatrix"><parray class="double" length="16">1,0,0,0,0,0,1,0,0,-1,0,0,0,0,0,1</parray></property></object>
    <object class="ucar.unidata.idv.control.ThreeDSurfaceControl"><property name="ParamName"><string>Temperature_isobaric</string></property><property name="DisplayUnitName"><string>K</string></property><property name="SurfaceValue"><double>250</double></property></object></object>'''
    s.goto(origin,wait_until='domcontentloaded');s.wait_for_timeout(1800)
    s.locator('.grid-selector summary').filter(has_text='本机资料').click()
    s.get_by_text('XIDV 单等值面模板').click()
    s.get_by_label('读取 XIDV 模板').set_input_files(dict(name='test.xidv',mimeType='application/xml',buffer=xml.encode()))
    d=s.get_by_role('dialog',name='三维格点');d.wait_for();assert '全球' in d.inner_text()
    canvas=d.locator('canvas');before=canvas.screenshot()
    d.get_by_label('水平旋转').press('Home');s.wait_for_timeout(600);assert before!=canvas.screenshot()
    d.get_by_label('阈值').press('ArrowUp')
    with s.expect_download() as dl:d.get_by_text('导出可信模板副本').click()
    root=ET.fromstring(dl.value.path().read_bytes());assert float(root.findtext('.//double'))!=250
    assert float(root.findtext('.//parray').split(',')[0])<-.99
    print('PASS live globe rotation, synthetic template threshold and matrix update',run)
    d.get_by_label('球体缩放').press('End')
    d.get_by_text('统计仍按总览',exact=False).wait_for()
    print('PASS adaptive tile',d.get_by_label('球体缩放').locator('..').inner_text())
    d.get_by_text('关闭 ×').click()
    doc=ET.fromstring(xml);src,view,layer=list(doc);src.set('id','A')
    other=ET.fromstring(ET.tostring(src));other.set('id','B');doc.append(other)
    second=ET.fromstring(ET.tostring(layer));doc.append(second)
    for item,key in [(layer,'B'),(second,'A')]:
        item.append(ET.fromstring(f'<property name="DataChoices"><object class="java.util.ArrayList"><method name="add"><object class="ucar.unidata.data.DirectDataChoice"><property name="DataSource"><object idref="{key}"/></property></object></method></object></property>'))
    s.get_by_label('读取 XIDV 模板').set_input_files(dict(name='multi.xidv',mimeType='application/xml',buffer=ET.tostring(doc)))
    for i,key in enumerate(['B','A']):
        s.get_by_text(f'图层 {i+1} · {key} ·').click();d.wait_for();d.get_by_label('阈值').press('ArrowUp')
        with s.expect_download() as dl:d.get_by_text('导出可信模板副本').click()
        vals=[float(x.text) for x in ET.fromstring(dl.value.path().read_bytes()).iter('double')]
        assert vals[0]!=250 and (vals[1]!=250)==bool(i),vals
        d.get_by_text('关闭 ×').click()
    print('PASS synthetic reversed references and cumulative writes')
    b.close()
