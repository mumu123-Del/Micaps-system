# MICAPS 面板部署（独立 HTTPS 服务）

正式管理服务：在单独的 DMZ 实例上，初始化进程与网页进程均显式设置 `MICAPS_WEB_ADMIN=1`。必须执行 `node deploy/accounts.cjs`，它在基础 SQL 后启用两种账号角色与角色列插入权限。不要复用纯查看服务的库、角色凭据或账号密钥。启动校验拒绝权限与模式不符的实例。管理员仅开放账号注册、登录和查看，不开放内网业务接口。

管理员入口 `/account/admin` 和 `/account/admin-register` 也在回环 HTTPS 服务（`npm run web:start`）开放。注册须在服务端注入 `MICAPS_ADMIN_EMAIL`（唯一指定邮箱，摘要校验）、`MICAPS_SMTP_HOST`、`MICAPS_SMTP_USER`、`MICAPS_SMTP_PASSWORD`（TLS 465）。联系邮箱不参与投递。验证码为单进程状态，5 分钟有效，最多 5 次尝试，60 秒发送间隔。不要手动设置内部监听器标记。

必须注入 `MICAPS_TURNSTILE_SITE_KEY`、`MICAPS_TURNSTILE_SECRET` 和 `MICAPS_PRIVACY_CONTACT`（运营主体和联系渠道），验证服务需能访问 `challenges.cloudflare.com:443`。默认纯查看模式禁止注入管理员邮箱与 SMTP 凭据。普通用户登录 `/account`、注册 `/account/register`、条款 `/legal`；纯查看实例关闭管理入口。

可选自动建库：先按下文创建受限应用角色；在独立初始化进程设置 `MICAPS_WEB_PUBLIC=1`、`MICAPS_PROVISION_URL`（回环 PostgreSQL 部署所有者连接串），执行 `node deploy/accounts.cjs` 代替手动建库和执行 SQL。清除初始化凭据后再启动服务。

适合能管理 Node 进程、独立网卡和 PostgreSQL 的 Linux/Windows 主机。不是静态站点或 PHP 插件。面板仅管理进程；此版本沿用固定域名 `micaps.szsza.cn`、直接 TLS 和专用回环数据库，不能直接套用 Nginx 默认 HTTP 反代、共享主机、任意域名或跨容器数据库。若 443 已被面板占用，需要独立绑定 IP。不要用 `next start` 对外监听。

## 安装与更新

1. 通过有审计日志的面板 Git 发布功能检出已核验的版本，或上传该版本的 ZIP 到**新目录**再解压。不要把目录映射为静态站点。保留上一版本用于回滚。不得复制开发机 `.env*`、证书、数据、`node_modules` 或 `.next`。
2. 安装 Node.js 24 LTS（含 npm）、PostgreSQL 16+、系统 CA；在包根运行 `npm ci --include=dev`，不要跳过平台可选依赖（Next SWC、Tailwind Oxide、Sharp）。锁文件固定 JS 依赖；联网安装而非离线包。只在构建进程设置 `DATABASE_URL=postgresql://build:unused@127.0.0.1:1/build`（占位，非业务账号），运行 `npm run build` 后运行 `npm run typecheck`。构建不需要业务数据库。构建后清除占位值。
3. 在独立 DMZ 实例由数据库管理员创建 `micaps_dmz`、无角色成员关系的普通登录角色 `micaps_dmz_web`（SCRAM，非所有者，无超级、建库、建角色、复制或绕过 RLS 权限）。用建库所有者连接该库执行 `desktop/dmz-postgres.sql`。只监听回环；不要对公网库执行 `db:push`。
4. 在面板的**服务环境**注入下列变量，不落入项目目录或构建日志。使用专用非 root 账号，授予绑定独立 IP 的 443 所需最小权限，确保证书可读且私钥仅服务账号可读。面板切换到项目根，运行 `npm run panel:check`；通过后常驻 `npm run panel:start` 或 `node deploy/panel.cjs`，单进程，故障退避重启。预检验证绑定地址配置、证书链、密钥配对、构建标记、数据库身份和表读取，不代替端口、写权限与登录实测。
5. 验收 `https://micaps.szsza.cn/account` 注册、登录、刷新、退出；未登录请求 `/api/idv/volume` 应拒绝，登录后应显示起报而非假数据；查看账号禁止 `/api/idv/import`。检查 HTTPS 证书续期后重启进程。失败时停掉新进程，切换回原版，保留数据库及原密钥。

## 面板变量

- `MICAPS_WEB_PUBLIC=1`、`MICAPS_WEB_DMZ=1`、`MICAPS_WEB_ORIGIN=https://micaps.szsza.cn`、`MICAPS_WEB_BIND_IPV4` 为本机已分配的非回环 IPv4。
- `MICAPS_WEB_TLS_CERT`、`MICAPS_WEB_TLS_KEY` 为项目外绝对路径；公信 CA 完整链、精确 SAN、非通配证书；TLS 1.3。
- `DATABASE_URL` 形如 `postgresql://micaps_dmz_web:<URL编码密码>@127.0.0.1:5432/micaps_dmz`，无查询参数。`MICAPS_ACCOUNT_KEY` 为独立安全随机生成的 64 位十六进制字符串，备份并保持稳定。
- UCAR 默认直连 `thredds.ucar.edu:443`；仅在有合规出口代理时配置 `MICAPS_THREDDS_PROXY`。IGRA 可另设 `MICAPS_OBS_HTTP_PROXY`；AIFS 依赖 `MICAPS_IDV_HTTP_PROXY`。Open-Meteo 有独立配额限制。按实际启用源配置出站访问。

## 功能边界

浏览器需 WebGL 2，无需 Java 插件。网页支持只读 UCAR GFS 区域体场（起报目录、五个变量、十档时效、0.25° 水平网格及等位势高度插值）和本地场景恢复，禁用本机原始文件上传、内网业务表及原生应用启动。`.volume.json` 含气象数值，保存后按资料权限管理。不要在公网进程挂载桌面资料。

独立工作站另装 Electron、JDK 17+、Unidata IDV 7.1（含配套 JRE、NetCDF-Java、VisAD、Java 3D）和可选 Windows McIDAS-V。设置 `MICAPS_IDV_HOME`、`MICAPS_MCV_HOME` 为绝对安装目录。原生菜单由 Electron 主进程运行，不是公网接口。第三方桌面软件、插件、驱动与站点授权不随包分发。
