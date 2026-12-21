# MICAPS System 4.0

**Chengwen（Chengjingzhi） 是此项目唯一拥有者。** 此声明仅适用于项目自有成果，不改变第三方代码、商标、资料、模型及其许可证的权属（注意：本项目为基于公开气象标准独立开发的开源气象分析工作台，与 CMA 官方 MICAPS 系统无关联）。
MICAPS System 4.0 是面向天气监测、诊断分析、格点订正与预报检验的气象工作台。

## 新机器快速启动（本地工作台）

需要 Git、Node.js 24 和 Docker Compose v2（Linux 容器，建议至少 8 GB 可用内存，构建时需访问 npm、PyPI 和镜像源）。

```sh
git clone https://github.com/mumu123-Del/Micaps-system.git
cd Micaps-system
node deploy/init-compose.cjs
docker compose up -d --build --wait
docker compose ps
```

访问 http://127.0.0.1:3000 。这是单机可信工作台，不是公网账号部署；不要把端口转发到公网。首次启动自动创建 PostgreSQL 16 数据卷、完整初始表结构和独立应用角色。生成器只创建新 `.env`，不会覆盖已有文件；已有部署请手动补齐 `MICAPS_DB_ADMIN`、`MICAPS_DB_PASSWORD`、`MICAPS_METEO_TOKEN`（各用独立随机 64 位十六进制值）。不要提交 `.env`，备份数据卷时一并安全备份它。初始化 SQL 只在空卷执行；旧库升级须另行核对迁移、先备份。`docker compose down` 保留数据，**不要加 `-v`**。更新代码后执行 `docker compose up -d --build --wait`。

**后台更新默认开启**：Next.js 常驻进程启动后即使无人打开网页也每 5 分钟检查 OBS 站点、东亚地面格点及 RainViewer 雷达目录。沿用 10/10/5 分钟缓存期限，未过期不强制重取。只保存每个键的最近快照，不是历史档案。上游限流或中断可能返回旧值或失败。`docker compose logs --tail=60 web` 查看 `[live]` 状态；核实入库时间：

```sh
docker compose exec db psql -U postgres -d micaps -c "SELECT cache_key,fetched_at,expires_at FROM weather_cache ORDER BY fetched_at DESC LIMIT 10;"
```

`MICAPS_LIVE_REFRESH=0` 关闭后台调度（网页按需读取独立运行）。需要 PostgreSQL 直连或会话级连接池以使用 advisory lock。面板公网部署仍按下文独立 DMZ 流程执行，不开放转换接口。

**独立转换服务**：气象资料中心 → 独立气象处理服务 → 选择格式、索引和文件，下载 NetCDF。支持 GRIB、Diamond 4/11、NetCDF、CMP、雷达单仰角/体扫、AWX 和葵花分段；上传 ≤32 MiB，输出 ≤512 MiB，转换限时 120 秒，默认最多两个并行任务。仅处理可信资料。服务与数据库均不发布宿主机端口，令牌仅在服务器端使用。若不用 Compose，在独立 Python 3.12 环境执行 `python -m pip install -r scripts/requirements.txt`，给 Python 和 Next.js 进程设置相同的 `MICAPS_METEO_TOKEN` 后运行 `python scripts/meteo_service.py`、`npm run build` 和 `npm start -- -H 127.0.0.1`；原生运行另需配置 PostgreSQL `DATABASE_URL` 并初始化表。

Compose 覆盖 Web、数据库和 Python 文件转换。多文件 CTL、授权取数和 PyMICAPS 模板仅通过[本地工具](scripts/METEO_IO.md)或下文命令使用，不允许上传服务器路径或执行模板。桌面 Electron、IDV、McIDAS-V、JDK 和外部数据库账号不随镜像分发；IDV 原生切片/三维功能需要另行安装配置。部署回归见 [GitHub Actions](../../actions/workflows/workstation.yml)。

## 部署验收、授权与已知限制

- **全新环境验收**：[GitHub Actions #50747558983](https://github.com/mumu123-Del/Micaps-system/actions/runs/50747558983) 在 `a4e724f` 的干净 Ubuntu 运行器通过：检出、生成配置、Compose 构建及健康检查、PostgreSQL 缓存表查询、Python 回归、合成 CMP 经 Web 转换并验证 NetCDF。该任务没有验证外部数据库授权、桌面软件、长期更新或地图视觉效果。新提交请单独检查对应的 Actions 结果。
- **授权数据**：CMADaaS、MICAPS Cassandra 和历史资料库须由部署单位提供合法账号、访问权限和可达网络。配置仅保存在运行环境中，见[资料工具说明](scripts/METEO_IO.md)。
- **桌面组件**：按各自许可从 [Unidata IDV](https://www.unidata.ucar.edu/software/idv/) 和 [SSEC McIDAS-V](https://www.ssec.wisc.edu/mcidas/software/v/) 获取并单独安装。Windows 下将 `MICAPS_IDV_HOME`、`MICAPS_MCV_HOME` 分别指向安装根目录，重新启动工作台并执行 `npm run workbench:check`。文件检查通过不等于 GUI 启动或资料加载成功。Compose 不会安装这些程序，也不会自动访问宿主机安装目录。
- **图层**：已对 99 项进行自动勾选和截图，尚未完成逐项人工目视验收。需复核中文缺字、遮挡、色标单位、定位、风羽、等值线、缩放及叠加。复核命令及记录格式见[图层复核](scripts/METEO_IO.md#图层复核)。目前 16 项未接源：5 日最大阵风、降水相态、5 日累积降雪、雷暴指数、5 日/3 日/24 小时/12 小时累积降水、气温递减率、航空结冰、晴空湍流、垂直风切变、云顶高度、大雾风险、森林火险指数、干旱强度。

### ERA5 公开取数

旧 AWS `era5-pds` 匿名访问返回 403。`retrieve_aws_server.py` 默认改用 [Google Cloud ARCO-ERA5](https://github.com/google-research/arco-era5) 的 0.25° 逐小时单层资料，不代表原桶权限恢复。输出记录源地址、原始变量名和单位；不自动换算累计量。使用 Python 3.12 和 `scripts/requirements.txt`，同月、整点 UTC、含首尾，单次最多 24 个时次。若确认拥有旧桶访问条件，可显式添加 `--source aws` 使用旧适配器。

```sh
python scripts/retrieve_aws_server.py air_temperature_at_2_metres 2010-01-01T00:00 2010-01-01T01:00 -o era5.nc
```

## 公开资料流水线与离线回放

Compose 默认启动独立 Python `archive` 采集进程。它不发布端口，与仅限内网的 `meteo` 文件处理服务分离。每 6 小时检查一次固定公开产品：NOAA GFS F000（GRIB2，滞后约 6 小时）、NOAA OISST v2.1 Final（NetCDF，滞后 30 天）、NASA POWER MERRA-2（JSON，滞后至少 14 天的三日块）。覆盖范围为各脚本指定区域，不是全球全量下载。HDF5 仅支持现有 NetCDF4 兼容文件，不自动归档任意 HDF 产品。

`public_archive.py` 校验来源、单位、坐标、有效时间、有限数值和缺测，再按产品/字段/时次事务写入 PostgreSQL `weather_cache` 的 `review:` 命名空间，重复键不覆盖；不自动清理历史，需监控容量和备份。`docker compose logs archive` 查看采集状态。`MICAPS_LIVE_REFRESH=0` 关闭定时更新。离线核验实例另设 `MICAPS_CACHE_ONLY=1` 和 `MICAPS_LIVE_REFRESH=0`，用 `/review` 分页回放已有数值格点；仅供本地工作台使用，HTTP 预览不可公网发布。回放使用单帧色标，不将历史分析替代实时预报。实时工作台保留原有提供方、取数和制图接口，数值图层按来源、网格、模式、请求层和时间窗口合并近同时请求并缓存。

### 本机 HTTPS 账号配置

参照 `.env.example` 将缺少的变量补入私有 `.env.local`，不要覆盖已有配置或提交密钥。配置 `DATABASE_URL`、64 位十六进制 `MICAPS_ACCOUNT_KEY` 及 `MICAPS_WEB_TLS_KEY`、`MICAPS_WEB_TLS_CERT` 路径。为准确的 HTTPS 主机名创建 Cloudflare Turnstile 站点，填写 `MICAPS_TURNSTILE_SITE_KEY` 和仅服务器可读的 `MICAPS_TURNSTILE_SECRET`。`MICAPS_PRIVACY_CONTACT` 必须为运营者批准公开的主体及联系渠道，显示于 `/legal`。管理员注册还需审核邮箱与 SMTP。执行 `npm run build`、`npm run web:start`，在 HTTPS 站点验证 `/account/admin-register`。普通 Compose HTTP 预览不会启用管理员注册。公网部署仅使用下文隔离环境变量方式。

## 功能导航

- `/`：单窗、双窗和四窗地图，支持站点、预报场、云图与雷达叠加、格点订正和 MICAPS Diamond 文件交换。
- `/operations`：综合地图、单点分析、多时效展望、灾害和空间天气监测、报告与卫星产品。产品目录不代表所有上游实时可用。
- 垂直剖面：探空、风矢端迹、时间–气压图与跨站剖面。参见[站点与产品目录](src/modules/profile/catalog/index.md)。观测时效以数据源为准。
- `/idv`：三维资料浏览、区域体场与场景恢复。插值后的网格间距不代表模式原生分辨率。
- `/typhoon`：台风路径和强度分析。归档与推理服务需独立授权和部署，历史资料不代表新预报。

仓库提供 [IDV 工作台](src/app/idv/page.tsx)、[原生菜单适配](desktop/native.cjs)和[依赖检查工具](scripts/check-workbenches.cjs)。IDV、McIDAS-V 等第三方程序须按各自许可获取。运行 `npm run workbench:check` 可检查配套文件，不代替功能验收。

## 账号与权限

- 普通用户：在 `/account/register` 注册，使用 `/account` 登录，进入 `/viewer` 查看授权产品。普通账号不能写入业务资料或自行提权。
- 管理员：仅在启用管理功能的 HTTPS 服务提供 `/account/admin-register` 和 `/account/admin`。HTTP 预览和纯查看服务关闭管理入口。公网登录不授予内部业务接口、文件或缓存控制权限。
- 管理员注册须填写学校、工作地址与联系邮箱。验证码仅发送至服务端固定的审核邮箱，填写的联系邮箱不改变收件人。验证通过并成功注册后生成 UUID，授权运维人员可在账号库查询。
- 登录、注册和申请验证码须同意条款并通过人机验证。密码使用带盐 scrypt 哈希；个人资料采用 AES-256-GCM 加密。请勿填写家庭住址或共享账号。

## 气象资料中心

在工作台选择「气象资料中心」，拖入单个不超过 32 MiB 的文件。按内容识别文件，不依赖扩展名。文本在浏览器内解析，支持 UTF-8 和 GB18030。Diamond 1/3 为站点资料，4 为标量格点，11 为顺序排列的 U、V 格点（按 m/s 绘制风羽和风速填色），14 为分析图形，17 为站点位置与海拔（每站一行，整数坐标按度分，十进制度需带小数点）。4/11 限 100 万格点。

GRIB 与 NetCDF 使用原有 NetCDF-Java 读取服务。授权工作台须安装 JDK 17+，设置 `MICAPS_IDV_HOME` 指向 IDV 7.1 安装目录。公网禁止上传二进制资料。选择要素、时次和高度层，点「读取切片」核对范围，再点「叠加到地图」。等值距设为正值可叠加等值线，0 关闭；为保证交互速度，等值线按网格抽样并限制级数。一个导入格点场可与站点、分析图形和业务图层叠加；新格点会替换旧格点。

### 可选 Python 转换、取数和批量制图

[命令行工具](scripts/meteo_bridge.py) 与网页服务分离，只供授权人员运行。使用独立环境，输出到仓库外的新文件，再从资料中心导入。基础转换无需在线账号。

```bash
conda create -n meteo-io -c conda-forge python=3.11 xarray netcdf4 eccodes cfgrib pip
conda activate meteo-io
python -m pip install nmc-met-io
python scripts/meteo_bridge.py convert input.grib2 output.nc
python scripts/meteo_bridge.py convert input.nc slice.nc --select time=0
python scripts/meteo_bridge.py convert input.024 diamond.nc
```

转换支持 Diamond 4/11、GRIB 和 NetCDF。多组 GRIB 按提示加 `--group 0` 等选择，`--select 维名=索引` 可重复。在线取数时才按 [nmc_met_io 上游说明](https://github.com/nmcdev/nmc_met_io)配置运行用户的 `~/.nmcdev/config.ini`，仅填写已授权服务的段落，限制为该用户可读。不要提交配置、缓存、内网地址或账号。以下参数都是占位符：

```text
python scripts/meteo_bridge.py cmadaas 数据代码 YYYYMMDDHH 预报小时 要素 层值 层类型 output.nc
python scripts/meteo_bridge.py micaps 服务器资料目录 文件名 output.nc
```

制图另设环境，按 [PyMICAPS](https://github.com/flashlxy/PyMICAPS) 的版本要求安装 Matplotlib、Basemap 及配套资源。复制上游示例 XML 到私有工作目录，配置可信的输入文件、投影、裁剪范围、图例和输出位置。使用该环境的 Python 执行：

```text
python scripts/meteo_bridge.py plot PyMICAPS源码目录 产品一.xml 产品二.xml
```

还需解压上游 `lib/nclcmaps-master.zip`，将包含 `nclcmaps` 包的目录加入制图进程的 `PYTHONPATH`。每份 XML 的 `PicFile` 应包含已创建的可写目录和不同的 PNG 文件名，例如 `render/field.png`，否则上游可能回退到同一个默认输出。适配器仅在制图子进程中兼容新版 NumPy 和 Matplotlib。

每份模板单独调用上游 `Main.main(False)`，相对资源路径以 PyMICAPS 源码目录为基准。不要运行不可信源码或模板。PyMICAPS（GitHub 标识 GPL-2.0）与 nmc_met_io（GPL-3.0）是独立第三方项目，不随本仓库分发；使用和再分发以各自版本的许可证为准。

## 构建与部署

### 1. 准备独立的 HTTPS 服务

安装 Node.js 24 LTS、npm 和 PostgreSQL 16+。在隔离的部署环境中检出项目，在仓库根目录执行 `npm ci`，保留构建所需的开发依赖。数据库只监听回环接口，不对外开放。使用专用非 root 服务账号，授予绑定 HTTPS 端口所需的最小权限。

将已授权的域名解析到部署服务，准备公信 CA 签发的完整证书链和私钥。证书 SAN 必须精确匹配域名，不使用通配符。**当前启动器固定校验正式来源**，见 [desktop/web.cjs](desktop/web.cjs)。更换域名时须先审核并更新该来源限制，不能仅修改环境变量。

### 2. 初始化独立账号库

在独立 PostgreSQL 实例中由数据库管理员创建 `micaps_dmz_web` 登录角色，使用 SCRAM 密码，不授予角色成员关系、超级用户、建库、建角色、复制或绕过 RLS 权限。该角色不能是库所有者。

在一次性初始化进程中注入以下变量。所有 `<…>` 均为占位符，不要将真实配置写入仓库、命令历史或构建日志。

```dotenv
MICAPS_WEB_PUBLIC=1
MICAPS_WEB_ADMIN=1
MICAPS_PROVISION_URL=postgresql://<建库角色>:<编码后的密码>@<回环主机>:<数据库端口>/postgres
```

执行 `node deploy/accounts.cjs`，按需创建 `micaps_dmz`、账号表、会话表和缓存表，并按模式授权。完成后销毁初始化进程，勿将建库凭据传给网页服务。此脚本不安装 PostgreSQL。

如只部署查看服务，初始化与运行时均将 `MICAPS_WEB_ADMIN` 设为 `0`，不配置邮件服务。两种服务须使用独立实例和密钥；切换环境变量不会撤销已授予的数据库权限。

### 3. 配置网页服务

通过面板的服务环境或密钥管理器注入下列变量。不要在发布目录存放 `.env` 文件。数据库密码按 URL 编码；账号密钥使用安全随机生成的 32 字节值，独立备份并保持稳定。

```dotenv
MICAPS_WEB_PUBLIC=1
MICAPS_WEB_DMZ=1
MICAPS_WEB_ADMIN=1
MICAPS_WEB_ORIGIN=https://<已授权域名>
MICAPS_WEB_BIND_IPV4=<已分配的非回环IPv4>
MICAPS_WEB_TLS_CERT=<项目外证书链绝对路径>
MICAPS_WEB_TLS_KEY=<项目外私钥绝对路径>
DATABASE_URL=postgresql://micaps_dmz_web:<编码后的密码>@<回环主机>:<数据库端口>/micaps_dmz
MICAPS_ACCOUNT_KEY=<64位十六进制字符串>
MICAPS_TURNSTILE_SITE_KEY=<站点公钥>
MICAPS_TURNSTILE_SECRET=<验证密钥>
MICAPS_PRIVACY_CONTACT=<运营主体及公开联系渠道>
```

来源不带末尾斜杠。在 Cloudflare Turnstile 中授权同一主机名，并允许服务访问验证接口。启用管理员注册时还需配置以下变量，允许 SMTP TLS 465 出站：

```dotenv
MICAPS_ADMIN_EMAIL=<唯一指定审核邮箱>
MICAPS_SMTP_HOST=<邮件服务器>
MICAPS_SMTP_USER=<发件账号>
MICAPS_SMTP_PASSWORD=<邮件授权密钥>
```

审核邮箱须通过服务端摘要校验，表单中的联系邮箱不会改变收件人。验证码保存在单进程内，当前应使用单实例运行。

### 4. 构建、预检并启动

在配置好运行环境后依次执行，任一步失败均停止发布：

```bash
npm run lint -- --max-warnings 0
npm run typecheck
npm run build
npm run panel:check
npm run panel:start
```

`panel:check` 检查证书、监听地址、构建产物及数据库角色与权限。将 `npm run panel:start` 设置为面板启动命令，勿使用 HTTP 开发或预览命令对外提供服务。

### 5. 上线验收

- 确认 HTTPS 证书有效、`/legal` 联系方式正确，普通用户能注册、登录并进入 `/viewer`。
- 管理模式下访问 `/account/admin-register`，核实验证码仅投递到指定审核邮箱，注册后核对 UUID，再通过 `/account/admin` 登录。纯查看模式下两个管理页面均应返回 404。
- 确认公网不开放内部业务接口、数据库和文件目录。设置证书到期提醒，分别保管数据库备份与密钥。更多网络与数据源要求见[部署指南](deploy/PANEL.md)。

## 法律与隐私

使用前请阅读[法律与隐私说明](src/app/legal/page.tsx)（服务入口 `/legal`）。依《个人信息保护法》第 6、17、19、44–47 条和《数据安全法》第 27 条落实最小收集、事先告知、限期保留及权利响应。运营者应评估第三方验证、跨境处理及数据源许可。

《气象法》第 22 条涉及公众气象预报和灾害性天气警报的统一发布。本工具用于分析，不替代官方预警。禁止未经授权采集、转发个人资料或干扰服务。参见[国家法律法规数据库](https://flk.npc.gov.cn/)。
