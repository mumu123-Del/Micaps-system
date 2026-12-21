from meteo_io import netcdf, parser, run


def convert(a, path):
    if a.source.suffix.lower() == '.ctl':
        from xgrads import open_CtlDataset
        ds = open_CtlDataset(str(a.source.resolve()), encoding=a.encoding)
        if 'undef' in ds.attrs:
            ds = ds.where(ds != float(ds.attrs['undef']))
    else:
        import xarray as xr
        from nmc_met_io.read_grads import read_cmp_pre_hour_grid
        values, times, lon, lat = read_cmp_pre_hour_grid(str(a.source))
        if values is None:
            raise ValueError('未找到 CMP 文件')
        ds = xr.Dataset({'precipitation': (('time', 'lat', 'lon'), values, {'units': 'mm'})},
                        coords={'time': times, 'lat': lat, 'lon': lon})
    netcdf(ds, path)


if __name__ == '__main__':
    p = parser('GrADS CTL 或 CMP 小时降水 GRD → NetCDF', True)
    p.add_argument('--encoding', default='utf-8')
    run(p, convert)
