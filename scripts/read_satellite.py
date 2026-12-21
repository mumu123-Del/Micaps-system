from meteo_io import netcdf, parser, run


def convert(a, path):
    from nmc_met_io.read_satellite import read_fy_awx, read_himawari
    if a.himawari is not None:
        import xarray as xr
        import numpy as np
        pixels = np.asarray(read_himawari(str(a.source), a.himawari))
        ds = xr.Dataset({'counts': (('line', 'pixel'), pixels)},
                        attrs={'resolution_km': a.himawari})
    else:
        ds = read_fy_awx(str(a.source), units=a.units)
        if ds is not None:
            ds.attrs.pop('Origin', None)
            for var in ds.variables.values():
                for key, value in list(var.attrs.items()):
                    if isinstance(value, bytes):
                        var.attrs[key] = value.rstrip(b'\0').decode('gb18030', errors='replace')
    netcdf(ds, path)


if __name__ == '__main__':
    p = parser('风云 AWX 或葵花分段原始像元 → NetCDF', True)
    p.add_argument('--himawari', type=float, choices=[0.5, 1, 2], help='分辨率 km')
    p.add_argument('--units', default='', help='AWX 物理单位')
    run(p, convert)
