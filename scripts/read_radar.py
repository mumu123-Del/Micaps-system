from meteo_io import netcdf, radar, radar_parser, run


def extract(a, path):
    import xarray as xr
    r = radar(a)
    if not 0 <= a.sweep < r.nsweeps or a.field not in r.fields:
        raise ValueError(f'仰角索引 0..{r.nsweeps-1}，可用要素：{list(r.fields)}')
    s = r.get_slice(a.sweep)
    # Avoid float32 cancellation in beam height (subtracting Earth's radius).
    for axis in (r.range, r.azimuth, r.elevation):
        axis['data'] = axis['data'].astype('float64', copy=False)
    r.init_gate_x_y_z()
    r.init_gate_longitude_latitude()
    r.init_gate_altitude()
    lat, lon, alt = r.get_gate_lat_lon_alt(a.sweep)
    dims = ('ray', 'range')
    ds = xr.Dataset({a.field: (dims, r.get_field(a.sweep, a.field),
                               {'units': r.fields[a.field].get('units', '')})}, coords={
        'lat': (dims, lat, {'units': 'degrees_north'}),
        'lon': (dims, lon, {'units': 'degrees_east'}),
        'altitude': (dims, alt, {'units': 'm'}),
        'range': ('range', r.range['data'], {'units': 'm'}),
        'time': ('ray', r.time['data'][s], {'units': r.time['units']}),
        'azimuth': ('ray', r.azimuth['data'][s], {'units': 'degrees'}),
        'elevation': ('ray', r.elevation['data'][s], {'units': 'degrees'})})
    netcdf(ds, path)


if __name__ == '__main__':
    p = radar_parser('提取单仰角雷达极坐标场及门点经纬度 → NetCDF')
    p.add_argument('--field', default='reflectivity')
    p.add_argument('--sweep', type=int, default=0)
    run(p, extract)
