"""Common output contract for the standalone data adapters."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
import sys


def parser(description, source=False):
    p = ArgumentParser(description=description)
    if source:
        p.add_argument('source', type=Path)
    p.add_argument('-o', '--output', required=True, type=Path)
    return p


def run(p, action, remote=False):
    a = p.parse_args()
    dest = a.output.resolve()
    if hasattr(a, 'source') and a.source.resolve() == dest:
        p.error('输入输出不能是同一文件')
    try:
        with TemporaryDirectory(dir=dest.parent) as tmp:
            path = Path(tmp) / dest.name
            action(a, path)
            if not path.is_file() or not path.stat().st_size:
                raise ValueError('无数据')
            path.replace(dest)
    except ImportError as exc:
        p.error('缺少依赖或版本不兼容: ' + str(exc.name))
    except Exception as exc:
        # Network exceptions may include query credentials.
        detail = '检查授权、配置、查询条件和网络' if remote else str(exc)
        p.error(f'{type(exc).__name__}: {detail}')
    print(dest)


def netcdf(ds, path):
    import xarray as xr
    if isinstance(ds, xr.DataArray):
        ds = ds.to_dataset(name=ds.name or 'data')
    if not isinstance(ds, xr.Dataset) or not ds.data_vars or not all(ds.sizes.values()):
        raise ValueError('没有有效格点')
    with ds:
        ds.to_netcdf(path, engine='netcdf4')


def radar(a):
    import pyart
    if a.standard:
        from nmc_met_io.read_radar import StandardData
        from nmc_met_io.export_radar import standard_data_to_pyart
        return standard_data_to_pyart(StandardData(str(a.source)), radius=a.radius)
    return pyart.io.read(str(a.source))


def radar_parser(description):
    p = parser(description, True)
    p.add_argument('--standard', action='store_true', help='中国标准基数据，默认 Py-ART 自动识别')
    p.add_argument('--radius', type=int, default=460, help='标准基数据半径 km')
    return p
