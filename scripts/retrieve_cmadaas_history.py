from datetime import datetime
from meteo_io import parser, run


def retrieve(a, path):
    from nmc_met_io.retrieve_cmadaas import cmadaas_obs_by_time_range_and_id
    start, end = (datetime.strptime(x, '%Y%m%d%H%M%S') for x in (a.start, a.end))
    if start > end:
        raise ValueError('起止时间错误')
    df = cmadaas_obs_by_time_range_and_id(f'[{a.start},{a.end}]', data_code=a.code,
                                          elements=a.elements, sta_ids=a.stations)
    if df is None or df.empty:
        raise ValueError('没有观测')
    df.to_csv(path, index=False, encoding='utf-8-sig')


if __name__ == '__main__':
    p = parser('CMADaaS 地面站历史观测 → CSV，时间 YYYYMMDDHHMMSS')
    p.add_argument('stations', help='站号，多个用逗号分隔')
    p.add_argument('start')
    p.add_argument('end')
    p.add_argument('--code', default='SURF_CHN_MUL_HOR')
    p.add_argument('--elements', default='Station_Id_C,Datetime,TEM')
    run(p, retrieve, remote=True)
