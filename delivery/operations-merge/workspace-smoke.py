import os, tempfile, subprocess, copy, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from scipy.io import netcdf_file
from playwright.sync_api import sync_playwright

home=Path(os.environ['MICAPS_IDV_HOME'])
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    for i in range(2):
        with netcdf_file(root/f'sample{i}.nc','w') as f:
            f.Conventions='CF-1.6'
            for name,unit,axis in [('level','hPa',[1000,850,700,500]),('lat','degrees_north',range(20,32)),('lon','degrees_east',range(100,116))]:
                f.createDimension(name,len(axis));v=f.createVariable(name,'f',(name,));v.units=unit;v[:]=list(axis)
            v=f.createVariable(f'field{i}','f',('level','lat','lon'));v.units='K';v[:]=np.indices((4,12,16)).sum(axis=0)+230+10*i
    subprocess.run(['javac','-d',tmp,str(Path(__file__).with_name('WorkspaceProbe.java'))],check=True)
    def native(mode):
        (root/mode).mkdir()
        cmd=[str(home/'jre/bin/java'),'-Xmx1536m','--add-exports','java.desktop/sun.awt=ALL-UNNAMED','--add-exports','java.desktop/sun.swing=ALL-UNNAMED','-Didv.enableStereo=false','-cp',tmp+os.pathsep+str(home/'*'),'WorkspaceProbe',tmp,mode]
        subprocess.run(cmd,cwd=home,timeout=65,check=True)
    native('create')
    def layers(doc):
        items=doc.findall('.//object[@class="ucar.unidata.idv.control.ThreeDSurfaceControl"]')
        assert len(items)==2
        return items
    def visible(item):
        return item.findtext('property[@name="DisplayVisibility"]/boolean','true')=='true'
    original=ET.parse(root/'original.xidv').getroot()
    assert sorted(map(visible,layers(original)))==[False,True]
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='msedge')
        def load(name):
            page=browser.new_page();page.set_default_timeout(10000)
            page.goto(os.environ['MICAPS_TEST_ORIGIN'],wait_until='domcontentloaded');page.wait_for_timeout(1500)
            page.locator('.grid-selector summary').filter(has_text='本机资料').click()
            page.get_by_text('XIDV 单等值面模板').click()
            page.get_by_label('读取 XIDV 模板').set_input_files(str(root/name))
            boxes=page.get_by_role('group',name='原生等值面可见性').get_by_role('checkbox')
            boxes.first.wait_for();assert boxes.count()==2
            assert [boxes.nth(i).is_checked() for i in range(2)]==list(map(visible,layers(ET.parse(root/name).getroot())))
            return page,boxes
        page,boxes=load('original.xidv')
        for i in range(2):boxes.nth(i).click()
        with page.expect_download() as dl:page.get_by_text('导出含可见性的工作空间副本').click()
        dl.value.save_as(root/'edited.xidv');page.close()
        expected=copy.deepcopy(original)
        for item in layers(expected):
            before=visible(item);node=item.find('property[@name="DisplayVisibility"]/boolean')
            if node is None:node=ET.SubElement(ET.SubElement(item,'property',name='DisplayVisibility'),'boolean')
            node.text=str(not before).lower()
        if ET.tostring(expected)!=ET.tostring(ET.parse(root/'edited.xidv').getroot()):raise ValueError('Unexpected XML changes; refusing native load')
        native('reopen')
        if not (root/'returned.xidv').is_file():raise RuntimeError('Native re-save failed')
        page,boxes=load('returned.xidv')
        assert list(map(visible,layers(original)))==[boxes.nth(i).is_checked() for i in range(2)]
        browser.close();print('PASS native workspace round trip')
