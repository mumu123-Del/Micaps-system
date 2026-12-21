from datetime import datetime
from meteo_io import netcdf, parser, run


def retrieve(a, path):
    from nmc_met_io.retrieve_aws_server import retrieve_era5
    ds = retrieve_era5(a.variable, a.start.year, a.start.month,
                       a.start.isoformat(), a.end.isoformat())
    netcdf(ds, path)


if __name__ == '__main__':
    p = parser('Amazon S3 ERA5 单月内起止时间（UTC）→ NetCDF')
    p.add_argument('variable')
    p.add_argument('start', type=datetime.fromisoformat)
    p.add_argument('end', type=datetime.fromisoformat)
    a = p.parse_args()
    if a.start.tzinfo or a.end.tzinfo or a.start > a.end or a.start.strftime('%Y%m') != a.end.strftime('%Y%m'):
        p.error('使用同月、顺序正确且不带时区的 UTC 时间')
    run(p, retrieve, remote=True)
