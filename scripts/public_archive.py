"""Public-only collector. No inbound port or access to the file conversion service."""
import argparse
import datetime as dt
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import time
import psycopg
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parent
GFS = {'temp': '°C', 'dewpoint': '°C', 'humidity': '%', 'pressure': 'hPa',
       'surface_press': 'hPa', 'visibility': 'm', 'snow_depth': 'm',
       'cape': 'J/kg', 'cin': 'J/kg', 'thermals': 'm'}
PRODUCTS = {
    'gfs': ('NOAA GFS F000', GFS, 49, 65, .25, .25, 1),
    'power': ('NASA POWER MERRA2 daily UTC', {'temp': '°C'}, 13, 12, .5, .625, 3),
    'oisst': ('NOAA OISST v2.1 final daily', {'sst': '°C'}, 100, 140, .25, .25, 1),
}


def validate(kind, row):
    source, units, ny, nx, dy, dx, count = PRODUCTS[kind]
    field = row['field']
    if row['source'] != source or field not in units or row['unit'] != units[field] or row['method'] != 'native':
        raise ValueError('Unexpected field, source or units')
    for axis, size, step, limit in [(row['lats'], ny, dy, 90), (row['lons'], nx, dx, 180)]:
        if len(axis) != size or not all(-limit <= v <= limit for v in axis) or not all(
                math.isclose(b-a, step) for a, b in zip(axis, axis[1:])):
            raise ValueError('Invalid coordinates')
    fmt = '%Y-%m-%dT%H:00' if kind == 'gfs' else '%Y-%m-%d'
    dates = [dt.datetime.strptime(t, fmt) for t in row['times']]
    if len(dates) != count or len(row['values']) != count or any(
            b-a != dt.timedelta(days=1) for a, b in zip(dates, dates[1:])):
        raise ValueError('Invalid time axis')
    if not dt.datetime.fromisoformat(row['fetchedAt']).tzinfo:
        raise ValueError('Missing timezone')
    for frame in row['values']:
        valid = [x for x in frame if x is not None]
        if len(frame) != nx*ny or not valid or not all(type(x) in (float, int) and math.isfinite(x) for x in valid):
            raise ValueError('Invalid or missing grid')
        if field == 'humidity' and not 0 <= min(valid) <= max(valid) <= 100:
            raise ValueError('Invalid humidity')
    return f"review:{kind}:v1:{field}:{row['times'][0]}"


def store(db, kind, rows):
    if not rows:
        raise ValueError('No records')
    with db.transaction():
        for row in rows:
            key = validate(kind, row)
            db.execute('''INSERT INTO weather_cache(cache_key,source,payload,fetched_at,expires_at)
                          VALUES (%s,%s,%s,%s,%s) ON CONFLICT(cache_key) DO NOTHING''',
                       (key, row['source'], Jsonb(row), row['fetchedAt'], row['fetchedAt']))


def collect(db, kind, now):
    # Allow time for publication; these are explicit historical products, never live replacements.
    if kind == 'gfs':
        cycle = now - dt.timedelta(hours=6)
        stamp = cycle.replace(hour=cycle.hour//6*6).strftime('%Y%m%d%H')
        valid = dt.datetime.strptime(stamp, '%Y%m%d%H').strftime('%Y-%m-%dT%H:00')
    else:
        date = now.date() - dt.timedelta(days=30 if kind == 'oisst' else 14)
        if kind == 'power':
            date -= dt.timedelta(days=date.toordinal() % 3)
        stamp, valid = date.strftime('%Y%m%d'), date.isoformat()
    existing = {r[0] for r in db.execute('SELECT cache_key FROM weather_cache WHERE cache_key LIKE %s',
                                         (f'review:{kind}:v1:%:{valid}',))}
    required = set(PRODUCTS[kind][1]) - {'thermals'}  # HPBL units are not always available
    if all(f'review:{kind}:v1:{field}:{valid}' in existing for field in required):
        return
    proc = subprocess.run([sys.executable, ROOT / f'review_{kind}.py', stamp],
                          env={'PATH': os.environ.get('PATH', ''), 'PYTHONUTF8': '1', 'HOME': '/tmp'},
                          capture_output=True, timeout=480, check=True)
    rows = [json.loads(line) for line in proc.stdout.splitlines()]
    if any(r['times'][0] != valid for r in rows):
        raise ValueError('Wrong cycle')
    store(db, kind, rows)
    missing = required - {r['field'] for r in rows} - {k.split(':')[3] for k in existing}
    if missing:
        print(kind, valid, 'missing:', sorted(missing), flush=True)
        raise ValueError('Incomplete product')
    print(kind, valid, 'verified records', len(rows), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--once', action='store_true')
    args = parser.parse_args()
    if os.environ.get('MICAPS_LIVE_REFRESH') == '0':
        if args.once:
            return 0
        while True:
            time.sleep(3600)
    while True:
        failed = False
        with psycopg.connect(os.environ['DATABASE_URL'], autocommit=True, connect_timeout=10) as db:
            if db.execute('SELECT pg_try_advisory_lock(40712852)').fetchone()[0]:
                for kind in PRODUCTS:
                    try:
                        collect(db, kind, dt.datetime.now(dt.timezone.utc))
                    except Exception as exc:
                        failed = True
                        print(kind, 'not archived:', type(exc).__name__, flush=True)
        if args.once:
            return int(failed)
        time.sleep(21600)


if __name__ == '__main__':
    sys.exit(main())
