"""History case gateway: HTTPS only, matching the hcdata query contract."""
import os
from urllib.parse import urlsplit
from datetime import datetime
from meteo_io import parser, run


def retrieve(a, path):
    import requests
    url = os.environ['MICAPS_HISTORY_URL']
    parts = urlsplit(url)
    if parts.scheme != 'https' or not parts.hostname or parts.username or parts.query or parts.fragment:
        raise ValueError('需要 HTTPS hcdata 网关')
    params = {key: getattr(a, key) for key in ('product', 'date', 'ele', 'level', 'step', 'time', 'area', 'format')}
    params.update(username=os.environ['MICAPS_HISTORY_USER'], password=os.environ['MICAPS_HISTORY_PASSWORD'])
    with requests.get(url, params=params, stream=True, timeout=(10, 90), allow_redirects=False) as res:
        if res.status_code != 200:
            raise ValueError('访问失败')
        with path.open('wb') as out:
            for chunk in res.iter_content(65536):
                out.write(chunk)
    with path.open('rb') as f:
        if f.read(6) != b'7z\xbc\xaf\x27\x1c':
            raise ValueError('非 7z 历史资料包')


if __name__ == '__main__':
    p = parser('历史个例数据 hcdata → 7z')
    for field in ('product', 'date', 'ele', 'level', 'step', 'time'):
        p.add_argument(field)
    p.add_argument('--area', default='WHOLE')
    p.add_argument('--format', choices=['nc', 'diamond', 'mdfs'], default='nc')
    run(p, retrieve, remote=True)
