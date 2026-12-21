from datetime import datetime
from meteo_io import netcdf, parser, run


ARCO = 'https://storage.googleapis.com/gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3'
FIELDS = {
    'air_temperature_at_2_metres': '2m_temperature',
    'dew_point_temperature_at_2_metres': '2m_dewpoint_temperature',
    'air_pressure_at_mean_sea_level': 'mean_sea_level_pressure',
    'eastward_wind_at_10_metres': '10m_u_component_of_wind',
    'northward_wind_at_10_metres': '10m_v_component_of_wind',
    'surface_air_pressure': 'surface_pressure',
    'sea_surface_temperature': 'sea_surface_temperature',
}


def retrieve(a, path):
    if getattr(a, 'source_name', 'aws') == 'arco':
        import xarray as xr
        with xr.open_zarr(ARCO, consolidated=True, zarr_format=2, chunks=None,
                          storage_options={'client_kwargs': {'trust_env': True}}) as ds:
            field = FIELDS.get(a.variable, a.variable)
            if field not in ds or ds[field].dims != ('time', 'latitude', 'longitude'):
                raise ValueError('Only hourly single-level fields are supported')
            selection = ds[field].sel(time=slice(a.start, a.end))
            if selection.sizes['time'] != (a.end-a.start).total_seconds() // 3600 + 1:
                raise ValueError('Incomplete time range')
            if selection.sizes['time'] > 24:
                raise ValueError('ARCO: select at most 24 hours per file')
            result = selection.load().rename(a.variable).to_dataset()
            result.attrs.update(source=ARCO, source_variable=field)
            result = result.drop_encoding()
            if result[a.variable].isnull().all(('latitude', 'longitude')).any().item():
                raise ValueError('Unavailable hour')
            netcdf(result, path)
        return
    from nmc_met_io.retrieve_aws_server import retrieve_era5
    ds = retrieve_era5(a.variable, a.start.year, a.start.month,
                       a.start.isoformat(), a.end.isoformat())
    netcdf(ds, path)


if __name__ == '__main__':
    p = parser('ERA5 单月内起止时间（UTC）→ NetCDF')
    p.add_argument('--source', dest='source_name', choices=['aws', 'arco'], default='arco',
                   help='默认公开 ARCO-ERA5，aws 仅用于仍有旧桶权限的环境')
    p.add_argument('variable')
    p.add_argument('start', type=datetime.fromisoformat)
    p.add_argument('end', type=datetime.fromisoformat)
    a = p.parse_args()
    if a.start.tzinfo or a.end.tzinfo or a.start > a.end or a.start.strftime('%Y%m') != a.end.strftime('%Y%m'):
        p.error('使用同月、顺序正确且不带时区的 UTC 时间')
    if a.source_name == 'arco' and any(t.minute or t.second or t.microsecond for t in (a.start, a.end)):
        p.error('ARCO 仅支持整点 UTC 时间')
    run(p, retrieve, remote=True)
