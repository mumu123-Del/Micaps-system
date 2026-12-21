# 本地资料工具

在项目根目录用独立 Python 3.12 环境运行。各命令有 `--help`，不是公网 API。输出目录必须存在；成功时替换同名文件。只处理可信来源的 CTL（会引用外部文件）、资料和服务器。不要把业务数据和授权配置放入仓库。

```sh
python -m pip install xarray netCDF4 numpy requests nmc-met-io==0.1.17.1 xgrads arm_pyart s3fs zarr cassandra-driver
python scripts/read_grads.py sample.ctl -o grid.nc
python scripts/read_grads.py 2020010100.grd -o rain.nc
python scripts/read_radar.py volume.nc --field reflectivity --sweep 0 -o sweep.nc
python scripts/export_radar.py volume.bin --standard -o volume.nc
python scripts/read_satellite.py cloud.AWX -o cloud.nc
python scripts/read_satellite.py segment.dat --himawari 2 -o pixels.nc
python scripts/retrieve_ghcn.py CHM00054511 --start 2023-01-01 --end 2023-01-03 --element TMAX -o station.csv
python scripts/retrieve_cassandraDB.py DIRECTORY FILENAME -o field.nc
python scripts/retrieve_cmadaas_history.py 54511 20230101000000 20230101230000 -o obs.csv
python scripts/retrieve_history.py PRODUCT 20230101 ELEMENT 850 0 00 -o history.7z
python scripts/retrieve_aws_server.py air_temperature_at_2_metres 2010-01-01T00:00 2010-01-01T06:00 -o era.nc
```

- CTL 使用 xgrads；非 CTL 仅支持 700×440 双场 float32 CMP 小时降水，文件名须含十位时间。雷达默认 Py-ART 自动识别，`--standard` 调用 nmc_met_io 中国标准基数据适配器。单仰角为极坐标，非规则经纬格点；葵花分段输出未定标、未定位的原始计数。不能把这些 NetCDF 一概当成工作台可直接叠加的规则格点。
- NOAA 日值支持 `--local file.dly`，保留原单位和质量标志，剔除 -9999；TMAX 单位为 0.1°C。CMADaaS 地面站和 Cassandra 使用授权的 `~/.nmcdev/config.ini`。仅在可信网络使用。历史个例需要 `MICAPS_HISTORY_URL`（完整 HTTPS hcdata 地址）、`MICAPS_HISTORY_USER`、`MICAPS_HISTORY_PASSWORD`；协议采用查询参数，网关和代理必须禁记敏感查询串。只接受 7z 响应。
- AWS 指 Amazon S3，不是自动站。旧 era5-pds 桶拒绝匿名访问；默认使用公开 ARCO-ERA5，原桶路径用 `--source aws`。ARCO 仅支持同月 UTC 整点单层场，含首尾最多 24 个时次，输出保留源字段名和单位信息。可用 HTTPS_PROXY 配置网络代理。

## 图层复核

安装 Edge、Python playwright，执行 `npm run build` 和 `python scripts/capture_layers.py`。打开打印的临时目录，按 review.csv 逐张与 default.png 对照。每张是当前场景勾选相应图层后等待一秒的截图，并非单层隔离或数据加载完成证明。缺源、未加载、无样例、默认已勾选时需另行带资料复验。核对中文缺字/乱码/遮挡、图例单位、填色范围、等值线、风羽、站点、经纬度位置、缩放和多层叠加后再填写人工列。截图可能包含业务数据，仅本地保留。
