"""Offline adapter regressions. Run: python scripts/test_meteo_io.py"""
import struct
import tempfile
import unittest
from argparse import Namespace
from pathlib import Path

import numpy as np
import xarray as xr

import export_radar
import read_radar
from unittest.mock import Mock, patch
import sys
import pandas as pd
import retrieve_aws_server
import retrieve_cassandraDB
import retrieve_cmadaas_history
import retrieve_history
import read_satellite


class AdapterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_nexrad_volume_and_sweep(self):
        import pyart
        source = pyart.testing.NEXRAD_ARCHIVE_MSG31_FILE
        args = Namespace(source=source, standard=False, sweep=0, field='reflectivity')
        volume = self.root / 'volume.nc'
        export_radar.export(args, volume)
        args.source = volume
        sweep = self.root / 'sweep.nc'
        read_radar.extract(args, sweep)
        raw = pyart.io.read(source)
        saved = pyart.io.read_cfradial(str(volume))
        for key in raw.fields:
            original = raw.fields[key]['data']
            restored = saved.fields[key]['data']
            np.testing.assert_array_equal(np.ma.getmaskarray(original), np.ma.getmaskarray(restored))
            np.testing.assert_allclose(original.compressed(), restored.compressed())
        ds = xr.load_dataset(sweep)
        np.testing.assert_allclose(ds.reflectivity, raw.get_field(0, args.field).filled(np.nan))
        direct = self.root / 'direct.nc'
        args.source = source
        read_radar.extract(args, direct)
        original = xr.load_dataset(direct)
        for axis in ('lat', 'lon', 'altitude'):
            np.testing.assert_allclose(ds[axis], original[axis], rtol=0, atol=1e-6)
        # Independent double-precision 4/3-Earth beam-height reference.
        radius = 6371000.0 * 4 / 3
        ranges = raw.range['data'].astype('float64')
        angles = np.deg2rad(raw.elevation['data'][raw.get_slice(0)].astype('float64'))[:, None]
        height = np.sqrt(radius**2 + ranges**2 + 2*radius*ranges*np.sin(angles)) - radius
        np.testing.assert_allclose(ds.altitude, height + raw.altitude['data'][0], rtol=0, atol=0.001)

    def test_grads_missing(self):
        import read_grads
        ctl = self.root / 'sample.ctl'
        ctl.write_text('dset ^sample.dat\ntitle test\nundef -999\noptions little_endian\n'
                       'xdef 3 linear 110 1\nydef 2 linear 30 1\nzdef 1 linear 1000 1\n'
                       'tdef 2 linear 00z01jan2020 1hr\nvars 1\ntemp 0 99 temperature\nendvars\n')
        data = np.arange(12, dtype='<f4')
        data[5] = -999
        data.tofile(self.root / 'sample.dat')
        read_grads.convert(Namespace(source=ctl, encoding='utf-8'), self.root / 'grid.nc')
        data[5] = np.nan
        np.testing.assert_allclose(xr.load_dataset(self.root / 'grid.nc').temp.values.ravel(), data)

    def test_ghcn_leap_day(self):
        import retrieve_ghcn
        from datetime import date
        source = self.root / 'station.dly'
        missing = '-9999   '
        source.write_bytes(('CHM00054511202402TMAX' + missing*28 + '   17 QS' + missing*2 + '\n').encode())
        args = Namespace(local=source, station='CHM00054511', element=['TMAX'],
                         start=date(2024, 2, 1), end=date(2024, 3, 1))
        retrieve_ghcn.retrieve(args, self.root / 'obs.csv')
        df = pd.read_csv(self.root / 'obs.csv')
        self.assertEqual(df.date.tolist(), ['2024-02-29'])
        self.assertEqual(df.qflag.tolist(), ['Q'])
        self.assertEqual(df.raw_value.tolist(), [17])

    def test_grid_services(self):
        grid = xr.Dataset({'t': (('lat', 'lon'), [[2.5]])})
        cloud, db = Mock(), Mock()
        cloud.retrieve_era5.return_value = grid
        db.get_model_grid.return_value = grid
        with patch.dict(sys.modules, {'nmc_met_io.retrieve_aws_server': cloud,
                                      'nmc_met_io.retrieve_cassandraDB': db}):
            args = Namespace(variable='temperature', start=pd.Timestamp('2020-02-01'),
                             end=pd.Timestamp('2020-02-02'))
            retrieve_aws_server.retrieve(args, self.root / 'aws.nc')
            cloud.retrieve_era5.assert_called_once_with('temperature', 2020, 2,
                '2020-02-01T00:00:00', '2020-02-02T00:00:00')
            retrieve_cassandraDB.retrieve(Namespace(directory='model', filename='sample'), self.root / 'db.nc')
            db.get_model_grid.assert_called_once_with('model', filename='sample', cache=False)
        for name in ('aws.nc', 'db.nc'):
            xr.testing.assert_equal(xr.load_dataset(self.root / name), grid)

    def test_station_history(self):
        obs = Mock()
        obs.cmadaas_obs_by_time_range_and_id.return_value = pd.DataFrame({'站名': ['测试站'], 'TEM': [0.5]})
        args = Namespace(start='20240229000000', end='20240229010000', code='SURF_CHN_MUL_HOR',
                         stations='54511', elements='Station_Name,TEM')
        with patch.dict(sys.modules, {'nmc_met_io.retrieve_cmadaas': obs}):
            retrieve_cmadaas_history.retrieve(args, self.root / 'obs.csv')
        obs.cmadaas_obs_by_time_range_and_id.assert_called_once_with(
            '[20240229000000,20240229010000]', data_code=args.code, elements=args.elements, sta_ids='54511')
        self.assertEqual(pd.read_csv(self.root / 'obs.csv').iloc[0]['站名'], '测试站')

    def test_case_archive(self):
        args = Namespace(product='demo', date='20240229', ele='T', level='850', step='0',
                         time='00', area='WHOLE', format='nc')
        archive = self.root / 'case.7z'
        with patch.dict('os.environ', MICAPS_HISTORY_URL='https://example.invalid/hcdata',
                        MICAPS_HISTORY_USER='example', MICAPS_HISTORY_PASSWORD='example'), patch('requests.get') as get:
            response = get.return_value.__enter__.return_value
            response.status_code = 200
            response.iter_content.return_value = [b'<html>error</html>']
            with self.assertRaises(ValueError):
                retrieve_history.retrieve(args, archive)
            response.iter_content.return_value = [bytes.fromhex('377abcaf'), bytes.fromhex('271c')]
            retrieve_history.retrieve(args, archive)
            self.assertFalse(get.call_args.kwargs['allow_redirects'])
            self.assertEqual(archive.stat().st_size, 6)

    def test_awx_north_south_orientation(self):
        source = self.root / 'cloud.AWX'
        header = struct.pack('<12s9h8sh', b'cloud.AWX', 0, 40, 64, 0, 2, 52, 2, 1, 0, b'SAT2004', 1)
        image = struct.pack('<8s28h', b'FY2', 2024, 2, 29, 12, 30, 1, 4, 2, 2, 0, 0, 1,
                            3100, 3000, 11000, 11100, *([0] * 12))
        source.write_bytes(header + image + bytes([1, 2, 3, 4]))
        output = self.root / 'cloud.nc'
        args = Namespace(source=source, himawari=None, units='')
        read_satellite.convert(args, output)
        ds = xr.load_dataset(output)
        np.testing.assert_array_equal(ds.image.squeeze(), [[3, 4], [1, 2]])
        np.testing.assert_array_equal(ds.lat, [30, 31])
        np.testing.assert_array_equal(ds.lon, [110, 111])
        self.assertEqual(ds.time.values[0], np.datetime64('2024-02-29T12:30'))


if __name__ == '__main__':
    unittest.main()
