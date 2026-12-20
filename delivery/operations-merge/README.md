# 综合业务合并验收

> 本文件记录前一轮合并基线。最新「业务板块 / 八语 / 完整74图层 / 基础云雷达」变更、验证与限制见 [base-weather-delivery.md](base-weather-delivery.md)，浏览器结果见 `base-weather-browser-results.json`。

合并输入：vision3、vision2、carbon、carbon last secend、carbon third、ds1（用户所称 ds）。原目录未修改。实现目录为 `src/modules/operations`，入口为 `/operations` 六个业务板块。

## 已验证

- 最终生产构建通过；新业务外壳、路由、权限守卫、手册定向 ESLint 通过。全项目及移植模块旧规则未声称全部通过。
- 20 个业务页面逐页浏览器冒烟通过，无 pageerror。旧 `/regional-monitor` 转向 `/operations/regions`；显示菜单无独立雷神入口；用户手册可见合并出处章节。
- 地图和单点分析共享地点，查询参数传递成功；收藏保存在本机浏览器。
- 关注地点创建/删除、接口密钥生成/删除、卫星任务创建/删除、预设创建/删除、下载脚本返回通过。
- 卫星目录 630 帧，单帧 ZIP 示例下载通过，内含 `DATA-TYPE.txt` 和 `.demo.json`，不冒充原生 NetCDF/GeoTIFF。
- 跨源写入 403；新业务 API 拒绝公网模式。原 DMZ 白名单没有扩大。
- 新增数据库表带 `ops_v3_` / `ops_satellite_` 前缀；只添加缺少的表/约束，原 MICAPS 表没有删除或改名。

## 边界与未验收项

- 这是功能代码的整合，不是上游所有地区、资料时次和接口可用性的全面验收。
- 内置卫星影像是生成示例；部分强天气概率、风险评分及损失金额为合成或启发式结果，不能当官方产品或经校准预报。
- 未验证新桌面 Electron 完整回归或实际公网 DMZ；未运行新 FPAI 预报、SWAN、作物产量模型。
- 合并出处在双语用户手册；地图服务依法要求的署名、资料时间与缺测提示继续保留。

浏览器检查：`python delivery/operations-merge/browser-smoke.py`。可用 `MICAPS_TEST_ORIGIN` 覆盖本机生产测试地址。
