"""NOAA GHCN-Daily: preserve the archive's integer units and all quality flags."""
import calendar
import csv
from datetime import date
import re
from urllib.request import urlopen
from meteo_io import parser, run


def retrieve(a, path):
    if not re.fullmatch('[A-Z0-9]{11}', a.station) or a.start > a.end:
        raise ValueError('站号或起止日期错误')
    url = f'https://www.ncei.noaa.gov/pub/data/ghcn/daily/all/{a.station}.dly'
    source = a.local.open('rb') if a.local else urlopen(url, timeout=45)
    count = 0
    with source, path.open('w', newline='', encoding='utf-8-sig') as out:
        writer = csv.writer(out)
        writer.writerow(['station', 'date', 'element', 'raw_value', 'mflag', 'qflag', 'sflag'])
        for line in source:
            line = line.decode('ascii').rstrip('\r\n')
            if len(line) != 269 or line[:11] != a.station:
                raise ValueError('无效 GHCN 记录')
            year, month, element = int(line[11:15]), int(line[15:17]), line[17:21]
            if a.element and element not in a.element:
                continue
            for day in range(1, calendar.monthrange(year, month)[1] + 1):
                when = date(year, month, day)
                offset = 21 + 8 * (day - 1)
                value = int(line[offset:offset + 5])
                if value != -9999 and a.start <= when <= a.end:
                    flags = [c.strip() for c in line[offset + 5:offset + 8]]
                    writer.writerow([a.station, when, element, value, *flags])
                    count += 1
    if not count:
        raise ValueError('未匹配到有效记录')


if __name__ == '__main__':
    from pathlib import Path
    p = parser('NOAA GHCN 日值 → CSV，保留原始整数单位和质量标志')
    p.add_argument('station')
    p.add_argument('--start', type=date.fromisoformat, default=date.min)
    p.add_argument('--end', type=date.fromisoformat, default=date.max)
    p.add_argument('--element', action='append')
    p.add_argument('--local', type=Path, help='读取本地 .dly 而非下载')
    run(p, retrieve)
