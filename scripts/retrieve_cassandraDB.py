from meteo_io import netcdf, parser, run


def retrieve(a, path):
    from nmc_met_io.retrieve_cassandraDB import get_model_grid
    netcdf(get_model_grid(a.directory, filename=a.filename, cache=False), path)


if __name__ == '__main__':
    p = parser('MICAPS Cassandra 模式格点 → NetCDF')
    p.add_argument('directory')
    p.add_argument('filename')
    run(p, retrieve, remote=True)
