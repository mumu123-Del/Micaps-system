from meteo_io import radar, radar_parser, run


def export(a, path):
    import pyart
    volume = radar(a)
    if not volume.fields:
        raise ValueError('体扫没有可导出要素')
    pyart.io.write_cfradial(str(path), volume)
    check = pyart.io.read_cfradial(str(path))
    if (check.nsweeps, check.nrays, check.ngates, set(check.fields)) != (
            volume.nsweeps, volume.nrays, volume.ngates, set(volume.fields)):
        raise ValueError('导出后体扫结构不一致')


if __name__ == '__main__':
    run(radar_parser('雷达完整体扫 → CF/Radial NetCDF'), export)
