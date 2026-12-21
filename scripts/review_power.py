"""Daily NASA POWER regional temperature for offline review (UTC, not hourly)."""
import datetime as dt
import json
from pathlib import Path
import argparse
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument('start', type=lambda v: dt.datetime.strptime(v, '%Y%m%d').date())
parser.add_argument('--file', type=Path)
args = parser.parse_args()
start = args.start
days = [(start + dt.timedelta(days=i)).strftime('%Y%m%d') for i in range(3)]
url = ('https://power.larc.nasa.gov/api/temporal/daily/regional?parameters=T2M&community=RE'
       '&longitude-min=108&longitude-max=115&latitude-min=30&latitude-max=36'
       f'&start={days[0]}&end={days[-1]}&format=JSON&time-standard=UTC')
with (args.file.open('rb') if args.file else urlopen(url, timeout=30)) as response:
    obj = json.load(response)
h = obj['header']
if (h['start'], h['end']) != (days[0], days[-1]):
    raise ValueError('Unexpected date range')
if h['time_standard'] != 'UTC' or obj['parameters']['T2M']['units'] != 'C' or h['sources'] != ['MERRA2']:
    raise ValueError('Unexpected product')
points = {tuple(f['geometry']['coordinates'][:2]): f['properties']['parameter']['T2M'] for f in obj['features']}
lons = sorted({p[0] for p in points})
lats = sorted({p[1] for p in points})
values = [[points.get((x, y), {}).get(day) for y in lats for x in lons] for day in days]
print(json.dumps(dict(field='temp', source='NASA POWER MERRA2 daily UTC', unit='°C', method='native',
    lats=lats, lons=lons, times=[dt.datetime.strptime(d, '%Y%m%d').date().isoformat() for d in days],
    values=[[None if v == h['fill_value'] else v for v in row] for row in values], origin=url,
    fetchedAt=(dt.datetime.fromtimestamp(args.file.stat().st_mtime, dt.timezone.utc) if args.file else dt.datetime.now(dt.timezone.utc)).isoformat()), allow_nan=False))
