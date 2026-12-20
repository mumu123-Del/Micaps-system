import time
from concurrent.futures import ThreadPoolExecutor
import os, tempfile, subprocess, copy, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from scipy.io import netcdf_file
from playwright.sync_api import sync_playwright

home=Path(os.environ['MICAPS_IDV_HOME'])
with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(max_workers=1) as pool:
    root=Path(tmp)
    remote=os.getenv('MICAPS_TEST_GFS')=='1'
    if remote:
        import requests
        origin=os.environ['MICAPS_TEST_ORIGIN']
        run=requests.get(origin+'/api/idv/volume?catalog=runs',timeout=18).json()[0]
        stamp=run[:10].replace('-','')+'_'+run[11:13]+'00'
        query={'server':'ucar','path':f'grib/NCEP/GFS/Global_0p25deg/GFS_Global_0p25deg_{stamp}.grib2'}
        def dap(**kwargs):
            r=requests.post(origin+'/api/idv/dap',params={**query,**kwargs},headers={'Origin':origin},timeout=35);r.raise_for_status();return r.json()
        variables=dap();print('GFS',run,len(variables))
    for i in range(2):
        if remote:
            name=['Temperature_isobaric','Relative_humidity_isobaric'][i]
            var=next(v for v in variables if v['name']==name)
            assert var['axes'][1]['name']=='isobaric' and var['axes'][1]['unit']=='Pa'
            grids=[dap(field=name,indices=f'0,{k}') for k in [30,25]]
            for g in grids:assert g['valid'].replace('.000Z','Z')==run and g['unit']==var['unit']
            grid=grids[0];assert all((g['width'],g['height'],g['dx'],g['dy'],g['lon'],g['lat'])==(grid['width'],grid['height'],grid['dx'],grid['dy'],grid['lon'],grid['lat']) for g in grids)
            vals=np.array([g['values'] for g in grids],dtype='f').reshape(2,grid['height'],grid['width'])
            vals=vals[:,40:52,45:61];assert np.isfinite(vals).all()
            print(name,grid['unit'],float(vals.min()),float(vals.max()),[g['field'].split('isobaric=')[-1].split(' Pa')[0] for g in grids])
            with netcdf_file(root/f'sample{i}.nc','w') as f:
                f.Conventions='CF-1.6';f.source=query['path'];f.history='MICAPS DAP2 horizontal subsample; no surface pressure mask'
                for dim,unit,axis in [('time','hours since '+run,[0]),('level','Pa',[float(g['field'].split('isobaric=')[-1].split(' Pa')[0]) for g in grids]),('lat','degrees_north',grid['lat']+np.arange(40,52)*grid['dy']),('lon','degrees_east',grid['lon']+np.arange(45,61)*grid['dx'])]:
                    f.createDimension(dim,len(axis));v=f.createVariable(dim,'f',(dim,));v.units=unit;v[:]=axis
                v=f.createVariable(name,'f',('time','level','lat','lon'));v.units=grid['unit'];v[:]=vals[None]
            continue
        with netcdf_file(root/f'sample{i}.nc','w') as f:
            f.Conventions='CF-1.6'
            for name,unit,axis in [('time','hours since 2026-01-01 00:00:00',[0,6,18]),('level','hPa',[1000,850,700,500]),('lat','degrees_north',range(20,32)),('lon','degrees_east',range(100,116))]:
                f.createDimension(name,len(axis));v=f.createVariable(name,'f',(name,));v.units=unit;v[:]=list(axis)
            v=f.createVariable(f'field{i}','f',('time','level','lat','lon'));v.units='K';v[:]=np.indices((4,12,16)).sum(axis=0)[None,:,:,:]+230+10*i+np.array([0,1,-1])[:,None,None,None]
    subprocess.run(['javac','-encoding','UTF-8','-d',tmp,str(Path(__file__).with_name('WorkspaceProbe.java')),str(Path(__file__).resolve().parents[2]/'scripts/MicapsLive.java'),str(Path(__file__).resolve().parents[2]/'scripts/LiveProperties.java')],check=True)
    def native(mode):
        (root/mode).mkdir()
        cmd=[str(home/'jre/bin/java'),'-Xmx1536m','--add-exports','java.desktop/sun.awt=ALL-UNNAMED','--add-exports','java.desktop/sun.swing=ALL-UNNAMED','-Didv.enableStereo=false','-cp',tmp+os.pathsep+str(home/'*'),'WorkspaceProbe',tmp,mode,'gfs' if remote else 'fixture',os.environ['MICAPS_TEST_ORIGIN']]
        result=subprocess.run(cmd,cwd=home,timeout=85,check=True,stdout=subprocess.PIPE)
        lines=result.stdout.decode(errors='replace').splitlines()
        print('\n'.join(lines))
        return lines
    creating=pool.submit(native,'create')
    while not (root/'ready').exists():
        if creating.done():creating.result();raise RuntimeError('IDV did not initialize')
        time.sleep(.1)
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
        page.get_by_label('IDV 配对码').fill((root/'pair').read_text())
        page.get_by_text('连接本机 IDV').click()
        page.get_by_text('已连接 IDV').wait_for()
        for i in range(2):boxes.nth(i).click()
        rows=page.get_by_test_id('live-row');matrix=page.get_by_test_id('live-matrix')
        initial=matrix.inner_text()
        assert 'MICAPS1' in rows.first.inner_text()
        page.get_by_role('button',name='z+',exact=True).click()
        rows.first.get_by_text('下移').click()
        from playwright.sync_api import expect
        expect(rows.first).to_contain_text('MICAPS0')
        rows.last.get_by_text('暖色').click()
        expect(rows.last).to_contain_text('MICAPS-Warm')
        assert matrix.inner_text()!=initial
        (root/'observe').touch()
        with page.expect_download() as dl:page.get_by_text('导出含可见性的工作空间副本').click()
        dl.value.save_as(root/'edited.xidv')
        while not (root/'reverse').exists():
            if creating.done():raise RuntimeError('Native session ended early')
            page.wait_for_timeout(100)
        page.wait_for_timeout(1400)
        assert matrix.inner_text()==initial and 'NativeReverse' in rows.first.inner_text() and 'MICAPS0' in rows.last.inner_text()
        print('PASS live matrix, color and legend in both directions')
        assert [boxes.nth(i).is_checked() for i in range(2)]==list(map(visible,layers(original)))
        page.close()
        before_native=creating.result()
        live=[line.split(':')[-1] for line in before_native if line.startswith('live=')]
        assert len(live)==2
        failures=[]
        if live!=['true','false']:failures.append('live visibility not synchronized after 3 seconds: '+str(live))
        expected=copy.deepcopy(original)
        for item in layers(expected):
            before=visible(item);node=item.find('property[@name="DisplayVisibility"]/boolean')
            if node is None:node=ET.SubElement(ET.SubElement(item,'property',name='DisplayVisibility'),'boolean')
            node.text=str(not before).lower()
        a=ET.tostring(expected);b=ET.tostring(ET.parse(root/'edited.xidv').getroot())
        if a!=b:
            pos=next((i for i,(x,y) in enumerate(zip(a,b)) if x!=y),min(len(a),len(b)))
            print('diff',a[max(0,pos-60):pos+90],b[max(0,pos-60):pos+90]);raise ValueError('Unexpected XML changes; refusing native load')
        after_native=native('reopen')
        if not (root/'returned.xidv').is_file():raise RuntimeError('Native re-save failed')
        page,boxes=load('returned.xidv')
        assert list(map(visible,layers(original)))==[boxes.nth(i).is_checked() for i in range(2)]
        def rows(lines,key):return [line for line in lines if line.startswith(key+'=')]
        for key in ['matrix','legend','palette']:
            a,b=rows(before_native,key),rows(after_native,key)
            assert a==b and len(a)==(2 if key=='palette' else 1),(key,a,b)
        assert 'MICAPS1' in rows(before_native,'palette')[0] and 'MICAPS0' in rows(before_native,'palette')[1]
        assert rows(before_native,'legend')==(['legend=[Relative_humidity_isobaric, Temperature_isobaric]'] if remote else ['legend=[field1, field0]'])
        if not remote:
            axes=[rows(lines,'axis')[0].split(' frame=') for lines in [before_native,after_native]]
            assert axes[0][0]==axes[1][0]=='axis=[2026-01-01 00:00:00Z, 2026-01-01 06:00:00Z, 2026-01-01 18:00:00Z]'
            assert axes[0][1]=='1'
            if axes[1][1]!='1':failures.append('selected frame not restored: '+axes[1][1])
        else:
            assert rows(before_native,'axis')==rows(after_native,'axis')==['axis=['+run.replace('T',' ')+'] frame=0']
        browser.close();print('PASS visibility, matrix, legend and RGB persistence')
        if failures:raise SystemExit('FAIL: '+'; '.join(failures))
