"""Offline bridge. Only the operator runs this tool; no service credentials enter the UI."""
import argparse
import os
from pathlib import Path
import subprocess
import sys


def load(args):
    if args.command == 'cmadaas':
        from nmc_met_io.retrieve_cmadaas import cmadaas_model_grid
        return cmadaas_model_grid(args.code, args.run, args.hour, args.element,
                                  args.level, args.level_type, cache=False)
    if args.command == 'micaps':
        from nmc_met_io.retrieve_micaps_server import get_model_grid
        return get_model_grid(args.directory, filename=args.filename)
    source = args.source
    with source.open('rb') as stream:
        head = stream.read(96).lstrip()
    if head.startswith(b'GRIB'):
        import cfgrib
        groups = cfgrib.open_datasets(str(source), backend_kwargs={'indexpath': ''})
        if args.group is None and len(groups) != 1:
            for i, dataset in enumerate(groups):
                print(i, list(dataset.data_vars))
            raise ValueError('Choose --group INDEX')
        return groups[args.group or 0]
    if head.lower().startswith(b'diamond'):
        from nmc_met_io import read_micaps
        readers = {b'4': read_micaps.read_micaps_4, b'11': read_micaps.read_micaps_11}
        return readers[head.split()[1]](str(source))
    if head.startswith((b'CDF', b'\x89HDF')):
        import xarray as xr
        return xr.open_dataset(source, engine='netcdf4')
    raise ValueError('Expected Diamond 4/11, GRIB or NetCDF')


# Run legacy compatibility hooks only inside the plotting subprocess.
PLOT_DRIVER = '''
import inspect
import math
import numpy as np
import matplotlib.cbook as cbook
import matplotlib.pyplot as plt
from matplotlib.colorbar import Colorbar

if not hasattr(cbook, 'deprecated'):
    from matplotlib._api import deprecated
    cbook.deprecated = deprecated
if not hasattr(np, 'math'):
    np.math = math
if 'filled' not in inspect.signature(Colorbar).parameters:
    colorbar = plt.colorbar
    def compatible_colorbar(*args, filled=None, **kwargs):
        return colorbar(*args, **kwargs)
    plt.colorbar = compatible_colorbar

from Main import main
main(False)
'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='command', required=True)
    local = commands.add_parser('convert')
    local.add_argument('source', type=Path)
    local.add_argument('--group', type=int)
    cloud = commands.add_parser('cmadaas')
    for name in ('code', 'run', 'hour', 'element', 'level', 'level_type'):
        cloud.add_argument(name, type=int if name in ('hour', 'level', 'level_type') else str)
    server = commands.add_parser('micaps')
    server.add_argument('directory')
    server.add_argument('filename')
    for cmd in (local, cloud, server):
        cmd.add_argument('output', type=Path)
        cmd.add_argument('--select', action='append', default=[], metavar='DIM=INDEX')
    plot = commands.add_parser('plot')
    plot.add_argument('home', type=Path)
    plot.add_argument('template', type=Path, nargs='+')
    args = parser.parse_args()
    if args.command == 'plot':
        # Upstream Main.py defaults to debug mode; main(False) honors the XML argument.
        for template in args.template:
            subprocess.run([sys.executable, '-c', PLOT_DRIVER,
                            str(template.resolve(strict=True))], cwd=args.home.resolve(strict=True),
                           env={**os.environ, 'MPLBACKEND': 'Agg'}, check=True)
        return
    if args.output.exists():
        raise FileExistsError('Choose a new output file')
    data = load(args)
    if data is None:
        raise ValueError('No matching records')
    with data:
        print(data)
        # Keep axes for time and height, even when only one coordinate is selected.
        for selection in args.select:
            dim, index = selection.split('=', 1)
            data = data.isel({dim: [int(index)]})
        data.to_netcdf(args.output, engine='netcdf4')


if __name__ == '__main__':
    main()
