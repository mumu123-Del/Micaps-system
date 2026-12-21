"""Read a bounded regional subset of NOAA GFS analysis messages, no fallback."""
import argparse
import datetime as dt
import json
import sys
from urllib.request import Request, urlopen
import numpy as np
import eccodes as ec

p = argparse.ArgumentParser()
p.add_argument('cycle', type=lambda s: dt.datetime.strptime(s, '%Y%m%d%H'))
a = p.parse_args().cycle
if a.hour not in (0, 6, 12, 18):
    p.error('Use a UTC synoptic cycle')
url = a.strftime('https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.%Y%m%d/%H/atmos/gfs.t%Hz.pgrb2.0p25.f000')
fields = {
    ('TMP', '2 m above ground'): ('temp', 'K', '°C'),
    ('DPT', '2 m above ground'): ('dewpoint', 'K', '°C'),
    ('RH', '2 m above ground'): ('humidity', '%', '%'),
    ('PRMSL', 'mean sea level'): ('pressure', 'Pa', 'hPa'),
    ('PRES', 'surface'): ('surface_press', 'Pa', 'hPa'),
    ('VIS', 'surface'): ('visibility', 'm', 'm'),
    ('SNOD', 'surface'): ('snow_depth', 'm', 'm'),
    ('CAPE', 'surface'): ('cape', 'J kg**-1', 'J/kg'),
    ('CIN', 'surface'): ('cin', 'J kg**-1', 'J/kg'),
    ('HPBL', 'surface'): ('thermals', 'm', 'm'),
}
with urlopen(url + '.idx', timeout=25) as r:
    lines = [s.split(':') for s in r.read(2_000_000).decode().splitlines()]
for row, nxt in zip(lines, lines[1:]):
    spec = fields.get(tuple(row[3:5]))
    if not spec or row[5] != 'anl' or row[2] != a.strftime('d=%Y%m%d%H'):
        continue
    field, raw, unit = spec
    start, end = int(row[1]), int(nxt[1])-1
    if not 0 < end-start < 10_000_000:
        raise ValueError('Bad range')
    with urlopen(Request(url, headers={'Range': f'bytes={start}-{end}'}), timeout=35) as r:
        if r.status != 206 or not r.headers['Content-Range'].startswith(f'bytes {start}-{end}/'):
            raise ValueError('Server did not honor GRIB byte range')
        msg = r.read(end-start+1)
    if len(msg) != end-start+1 or not msg.endswith(b'7777'):
        raise ValueError('Truncated message')
    g = ec.codes_new_from_message(msg)
    try:
        def get(key):
            return ec.codes_get(g, key)
        if (get('Ni'),get('Nj'),get('latitudeOfFirstGridPointInDegrees'),get('longitudeOfFirstGridPointInDegrees'),get('scanningMode'),get('iDirectionIncrementInDegrees'),get('jDirectionIncrementInDegrees')) != (1440,721,90,0,0,.25,.25):
            raise ValueError('Unexpected grid')
        if get('validityDate') != int(a.strftime('%Y%m%d')) or get('validityTime') != a.hour*100:
            raise ValueError('Wrong valid time')
        if get('units') != raw:
            print(field, 'unexpected units', get('units'), file=sys.stderr)
            continue
        data = ec.codes_get_values(g).reshape(721,1440)[200:249,416:481][::-1].copy()
        data[data == get('missingValue')] = np.nan
        if raw == 'K':
            data -= 273.15
        if raw == 'Pa':
            data /= 100
        if np.isfinite(data).any():
            print(json.dumps(dict(field=field, unit=unit, source='NOAA GFS F000', origin=url, method='native',
                lats=np.arange(28,40.25,.25).tolist(), lons=np.arange(104,120.25,.25).tolist(),
                times=[a.strftime('%Y-%m-%dT%H:00')], fetchedAt=dt.datetime.now(dt.timezone.utc).isoformat(),
                values=[[round(float(x),3) if np.isfinite(x) else None for x in data.flat]])), flush=True)
    finally:
        ec.codes_release(g)
