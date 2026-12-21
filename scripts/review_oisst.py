"""NOAA OISST v2.1 final daily analysis, western Pacific subset."""
import argparse
import datetime as dt
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import numpy as np
import xarray as xr

parser = argparse.ArgumentParser()
parser.add_argument('day', type=lambda v: dt.datetime.strptime(v, '%Y%m%d').date())
parser.add_argument('--file', type=Path, help='Previously downloaded NCEI NetCDF')
a = parser.parse_args()
url = ('https://www.ncei.noaa.gov/data/sea-surface-temperature-optimum-interpolation/'
       f'v2.1/access/avhrr/{a.day:%Y%m}/oisst-avhrr-v02r01.{a.day:%Y%m%d}.nc')
with TemporaryDirectory() as tmp:
    path = a.file or Path(tmp) / 'oisst.nc'
    if not a.file:
        with urlopen(url, timeout=45) as r:
            path.write_bytes(r.read(16_000_000))
    with xr.open_dataset(path) as ds:
        if ('OISST' not in ds.title or 'Version 2.1 - Final' not in ds.title or
                ds.sst.units != 'Celsius' or ds.sizes['time'] != 1 or ds.sizes['zlev'] != 1 or
                str(ds.time.values[0])[:10] != a.day.isoformat()):
            raise ValueError('Unexpected SST product, units or date')
        grid = ds.sst.isel(time=0, zlev=0).sel(lat=slice(15, 40), lon=slice(110, 145)).transpose('lat', 'lon')
        if grid.shape != (100, 140) or not all(np.allclose(np.diff(c), .25) for c in (grid.lat, grid.lon)):
            raise ValueError('Unexpected grid')
        row = [round(float(v), 2) if np.isfinite(v) else None for v in grid.values.flat]
        print(json.dumps(dict(field='sst', source='NOAA OISST v2.1 final daily', unit='°C',
            method='native', origin=url, times=[a.day.isoformat()], values=[row],
            lats=grid.lat.values.tolist(), lons=grid.lon.values.tolist(),
            fetchedAt=dt.datetime.fromtimestamp(path.stat().st_mtime, dt.timezone.utc).isoformat())))
