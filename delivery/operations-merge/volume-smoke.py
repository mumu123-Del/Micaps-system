"""Synthetic CF Lambert grid; no model data. Requires scipy, numpy, Playwright Edge, IDV and javac."""
import os, tempfile, pathlib, io
import numpy as np
from scipy.io import netcdf_file
from playwright.sync_api import sync_playwright
from PIL import Image

origin=os.environ.get('MICAPS_TEST_ORIGIN','http://127.0.0.1:3520')
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    path=pathlib.Path(tmp)/'lambert.nc'
    with netcdf_file(path,'w') as f:
        f.Conventions='CF-1.6'
        for axis,name,unit,values in [('z','air_pressure','hPa',[1000,900,800,700,600]),('y','projection_y_coordinate','km',np.arange(-5,6)*20),('x','projection_x_coordinate','km',np.arange(-6,7)*20)]:
            f.createDimension(axis,len(values));v=f.createVariable(axis,'f',(axis,));v.standard_name=name;v.units=unit;v[:]=values
        proj=f.createVariable('lambert','i',());proj.grid_mapping_name='lambert_conformal_conic';proj.standard_parallel=np.array([30.,60.]);proj.latitude_of_projection_origin=35.;proj.longitude_of_central_meridian=110.;proj.earth_radius=6371000.
        v=f.createVariable('temperature','f',('z','y','x'));v.grid_mapping='lambert';v.units='K'
        z,y,x=np.indices((5,11,13));v[:]=300-(x-6)**2-(y-5)**2-4*(z-2)**2
    b=p.chromium.launch(channel='msedge',args=['--enable-unsafe-swiftshader']);page=b.new_page();page.set_default_timeout(45000)
    resp=page.request.post(origin+'/api/idv/import?field=temperature&time=0&level=2',headers={'Origin':origin},data=path.read_bytes())
    assert resp.ok,resp.text();plane=resp.json();assert len(plane['values'])==143 and plane['values'][71]==300,plane
    print('PASS Lambert inverse geographic grid, center 300 K')
    page.goto(origin,wait_until='domcontentloaded');page.wait_for_timeout(2500)
    page.locator('.grid-selector summary').filter(has_text='本机资料').click()
    page.get_by_label('导入格点文件').set_input_files(path)
    page.get_by_role('button',name='三维体渲染 / 等值面').click()
    modal=page.get_by_role('dialog',name='三维格点');modal.wait_for()
    assert '13 × 11 × 5' in modal.inner_text(),modal.inner_text()
    def image():
        page.wait_for_timeout(700);assert not modal.get_by_role('alert').inner_text(),modal.inner_text()
        data=np.asarray(Image.open(io.BytesIO(modal.locator('canvas').screenshot())))[:,:,:3]
        assert (data.max(axis=2)>60).sum()>500
        return data
    first=image();modal.get_by_text('切换等值面').click();second=image();assert (first!=second).sum()>500
    with page.expect_download() as dl: modal.get_by_text('保存场景（含数据）').click()
    scene=path.with_suffix('.json');dl.value.save_as(scene);modal.get_by_text('关闭 ×').click()
    page.get_by_label('恢复三维场景').set_input_files(scene);modal.get_by_text('切换体渲染').wait_for();image()
    print('PASS WebGL volume, isosurface, visible pixels and local scene restore');b.close()
