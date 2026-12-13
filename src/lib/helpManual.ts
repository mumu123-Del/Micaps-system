export type ManualLanguage = 'zh' | 'en';
export const supportEmail = '3023327106@qq.com';
type Bilingual = Record<ManualLanguage, string>;
type Section = { id: string; title: Bilingual; items: Bilingual[] };

export const manualSections: Section[] = [
  {
    id: 'start', title: { zh: '01 · 快速入门', en: '01 · Quick start' }, items: [
      { zh: '进入主工作台，先选择「实时」或「演练」。实时模式读取已接入的数据源；演练模式使用内置合成场，只用于练习，不用于业务判断。', en: 'On the main workstation, choose Live or Training. Live uses connected sources. Training uses built-in synthetic fields for practice only, not for operational decisions.' },
      { zh: '选择模式和层次（地面、925、850、700、500 或 200 hPa），再用时间轴选择预报时效或播放。看图和导出前，核对图头上的有效时间、层次、模式和当前数据状态。', en: 'Select a model and level (surface, 925, 850, 700, 500 or 200 hPa), then use the timeline to choose a forecast lead or play the sequence. Before interpreting or exporting a chart, check its valid time, level, model and data status.' },
      { zh: '典型流程：先看地面与高空形势 → 双窗或四窗对比 → 打开诊断图核查 → 标绘或订正 → 保存分析方案 → 按用途导出图件或填写业务公报。', en: 'Typical workflow: inspect surface and upper-air charts → compare panes → check diagnostics → annotate or edit a grid → save an analysis → export the product or prepare a bulletin.' },
    ],
  },
  {
    id: 'maps', title: { zh: '02 · 地图、站点与诊断', en: '02 · Maps, stations and diagnostics' }, items: [
      { zh: '单窗用于集中分析；双窗可对照模式、层次或时效；四窗用于并排查看预置组合。平移和缩放可联动。用图层面板控制等值线、填色、风羽、流线、站点和雷达等叠加项。实时雷达叠加用于当前时效，不是预报回波。', en: 'Use one pane for focused analysis, two to compare models, levels or leads, and four for a preset overview. Map navigation can be linked. Use the layers panel to show contours, shading, wind barbs, streamlines, stations and radar. Live radar is for the current time, not forecast reflectivity.' },
      { zh: '全球监测：将主窗平移至目标地区，实时模式按地图中心加载附近格点。格点约 4°×6°，不是全球高分辨率观测；站点档案仍受已接入站点范围限制。', en: 'Global monitoring: pan the main pane to your area of interest. Live mode loads model samples near the map center on a roughly 4° × 6° grid. This is not high-resolution global observation, and the station inventory remains limited to connected records.' },
      { zh: '可按站名或区站号搜索；点选站点查看站点详情和时序。实时站点温、压、风等为模式在站点位置的取值，不是独立实测。多模式对比中 GFS 是参考模式，相对 GFS 的误差统计不是观测检验。', en: 'Search by station name or identifier. Select a station to inspect details and time series. Live station temperature, pressure and wind are model samples at station locations, not independent observations. GFS is a reference model in the comparison; scores against it are not observation-based verification.' },
      { zh: '模式探空（T-lnP）、风矢端迹图（Hodograph）与时间–高度图可检查层结、风随高度的变化和序列演变。垂直剖面用工具在地图上点选起终点，读取给定时次的沿线温、湿、风；它不是实测探空。', en: 'Use model soundings (T–log p), hodographs and time–height plots to inspect stratification, vertical wind changes and evolution. For a vertical cross section, select two map endpoints to inspect modeled temperature, humidity and wind along the line at the selected time. It is not an observed sounding.' },
      { zh: '站点填图速查：左上 TT 为气温（℃）；右上 PPP / HH 为简写海平面气压或位势高度（dagpm）；左下 Td / T−Td 为露点或露点差；右下 ±pp 为 3 小时气压变化（0.1 hPa）；中心圆表示云量。风羽短杠 5 kt、长杠 10 kt、三角旗 50 kt。', en: 'Station plot reference: upper-left TT = air temperature (°C); upper-right PPP / HH = abbreviated sea-level pressure or geopotential height (dagpm); lower-left Td / T−Td = dew point or dew-point depression; lower-right ±pp = 3-hour pressure change (0.1 hPa); center circle = cloud cover. A half barb, full barb and pennant denote 5, 10 and 50 kt.' },
    ],
  },
  {
    id: 'edit', title: { zh: '03 · 标绘、格点订正与归档', en: '03 · Annotation, grid editing and records' }, items: [
      { zh: '从工具栏选取锋面、槽线、急流轴、高低压中心、文字或区域等工具。按图上提示点绘；折线用 Enter 或双击结束。用撤销/重做修正标绘；用「保存」或「另存为」保存方案，避免误改原归档。', en: 'Choose a front, trough, jet axis, pressure center, text or region tool. Follow the map prompts; finish a polyline with Enter or double-click. Use Undo/Redo for annotations and Save or Save As to retain an analysis without unintentionally modifying an earlier record.' },
      { zh: '格点订正：先核对模式、层次、要素和有效时次，再设定画笔参数并编辑。检查修改格点数和改变量，必要时撤销或重置；保存为草稿或提交。实时订正绑定原有效时次，不应套用到下一时次。改变订正不会修改上游模式。', en: 'Grid correction: confirm model, level, variable and valid time before setting the brush and editing. Review the number of modified cells and the size of changes; undo or reset if needed. Save as a draft or submit. Live edits are tied to the original valid time and do not modify the upstream model.' },
      { zh: '预警和会商公报：填好区域、内容和适用时间，按权限及单位流程审核。系统内保存、签发或归档不代表对外发布，也不能代替官方预警渠道。分析、订正、预警、公报及收藏等持久化功能依赖 PostgreSQL。', en: 'Warnings and briefings: confirm the affected area, wording and applicable times, then follow your organization’s authorization and review process. Saving, issuing or archiving within the workstation is not external dissemination and does not replace official warning channels. Persistent records and favorites require PostgreSQL.' },
    ],
  },
  {
    id: 'exchange', title: { zh: '04 · 导入、插值与导出', en: '04 · Import, interpolation and export' }, items: [
      { zh: '通过「MICAPS 数据交换」选择本地文件或粘贴文本。支持 Diamond 1 / 3 / 4 / 14、CSV 和 GeoJSON 导入；导入后检查位置、字段、单位与时次。点数据可运行 Cressman 插值并查看分析场；插值结果不是新增观测。', en: 'In MICAPS data exchange, select a local file or paste text. Supported imports include Diamond 1 / 3 / 4 / 14, CSV and GeoJSON. Check coordinates, fields, units and times after import. Cressman interpolation can convert suitable point data to an analysis grid; it does not add observations.' },
      { zh: '按产品选用 Diamond 1（站点）、Diamond 4（格点，可走订正场导出）、Diamond 14 或 GeoJSON（标绘），也可导出带图头的 PNG。格点 CSV 是原始实时场，不含人工订正；站点 CSV 用 model / demo 标明模式值或演练值，均不是独立实测。', en: 'Export Diamond 1 for stations, Diamond 4 for grids (use the correction-panel export for edited grids), or Diamond 14 or GeoJSON for annotations. A chart can also be exported to PNG. Grid CSV contains the original live grid without manual edits. Station CSV marks model or demo data; neither is an independent observation.' },
    ],
  },
  {
    id: 'typhoon', title: { zh: '05 · 台风、风场与业务门户', en: '05 · Typhoon, winds and operations portal' }, items: [
      { zh: '从「台风业务」进入 FPAI-CFBT V8.2 路径档案，选择归档查看轨迹、逐时效强度、最大风速和最低气压。集合默认展示首成员。原平台上的个例、预报任务和误差评估由独立服务提供；浏览档案不会触发推理。', en: 'Open the FPAI-CFBT V8.2 archive from Typhoon Operations. Select a record to inspect the track, intensity by lead, peak wind and minimum pressure. Ensemble records show the first member by default. Cases, forecast jobs and verification remain in the separate FPAI service; opening an archive does not run a forecast.' },
      { zh: '「模式 10 米风与阵风」按模式和 UTC 时次显示约 4°×6° 的采样点。风速档界为 10.8、17.2、24.5、32.7、41.5、51.0 m/s；阵风沿用数值色阶，不标风级，空心点表示缺测。不用于绘制精细风圈、破坏力或灾损等级。', en: 'Model 10 m Wind and Gusts shows samples on a roughly 4° × 6° grid by model and UTC valid time. Wind-speed breaks are 10.8, 17.2, 24.5, 32.7, 41.5 and 51.0 m/s. Gusts use numerical color bands, not wind-force labels; hollow points are missing. Do not use this product to delineate detailed wind radii or damage levels.' },
      { zh: '业务门户汇总六个平台的接入状态。气象 SWAN 指 0–2 小时强对流短临业务，海浪 SWAN 指近岸波浪模拟；两者均未接入，不能从此系统生成相应产品。', en: 'The operations portal shows the integration status of six platforms. Meteorological SWAN denotes 0–2-hour severe-convection nowcasting, while wave SWAN denotes nearshore wave modeling. Neither is connected, so the workstation does not generate either product.' },
    ],
  },
  {
    id: 'live', title: { zh: '06 · 实时更新与故障排查', en: '06 · Live updates and troubleshooting' }, items: [
      { zh: '主工作台默认、风场和打开的诊断窗口每 5 分钟检查；台风路径档案和业务列表每 1 分钟检查。普通轮询遵守上游缓存（雷达 5 分钟、格点与站点 10 分钟、模式探空 15 分钟），不是模式出报频率。后台标签暂停，恢复可见时补查到期数据。', en: 'The default workstation schedule, wind page and active diagnostics check every 5 minutes; the typhoon archive and business lists check every minute. Standard polls respect cache lifetimes (radar 5 minutes, grids and stations 10, soundings 15); these are not model release intervals. Hidden tabs pause and check due data when visible again.' },
      { zh: '数据未更新：打开工作台同步菜单，检查上次拉取、雷达帧时间及业务列表状态。可手动强制刷新气象数据；如显示过期或来源不可用，请核查数据时间，不把缓存当最新产品。自动更新不会覆盖正在编辑的方案。', en: 'If data is not updating, open the sync menu and check the retrieval time, radar frame time and business-list status. You may force-refresh weather data. If a source is stale or unavailable, check the timestamp and do not treat cached data as current. Polling does not overwrite the analysis you are editing.' },
      { zh: '保存或列表失败：请部署管理员检查 PostgreSQL 可达性、初始化与应用连接配置。台风档案打不开：检查本机 FPAI 档案服务（127.0.0.1:8080）；部署与启动步骤见项目 README.md。不要将未配置身份校验的 FPAI 服务直接公开。', en: 'For save or list failures, ask your administrator to check PostgreSQL connectivity, initialization and application configuration. For archive failures, check the local FPAI service (127.0.0.1:8080). See the project README.md for deployment steps. Do not expose the FPAI service publicly without authentication.' },
    ],
  },
  {
    id: 'rights', title: { zh: '08 · 版权、数据来源与技术支持', en: '08 · Copyright, data sources and support' }, items: [
      { zh: '软件及说明文档的权属、许可与使用范围以权利人随部署提供的授权文件为准。本手册不授予复制、再分发、商用或机构署名权利；未配置公开许可时，请在对外提供前向部署单位确认，不应推定可自由再分发。', en: 'Ownership, licensing and permitted use of the software and documentation are governed by the rights holders’ terms supplied with the deployment. This manual grants no rights to copy, redistribute, use commercially or claim institutional affiliation. If no public license is provided, confirm permissions before distributing the software.' },
      { zh: '第三方来源：Open-Meteo 提供 GFS、ECMWF IFS 与 GRAPES 等模式产品的接口；RainViewer 提供雷达拼图；在线底图使用 CARTO / OpenStreetMap（按所选底图及服务条款）；FPAI 历史档案、模型及权重遵循各自授权。对外使用或再分发时，按实际产品保留所需署名并核对提供方条款。', en: 'Third-party sources: Open-Meteo provides access to model products including GFS, ECMWF IFS and GRAPES; RainViewer supplies radar mosaics; online basemaps use CARTO / OpenStreetMap where applicable. FPAI archives, models and weights are governed by their own terms. Retain required attribution and check the applicable provider terms before external use or redistribution.' },
      { zh: '技术支持单位：深圳天文联盟气象台。直属单位（按提供名称列示）：深圳市天文广东省深圳市大鹏新区南澳街道台。英文名称为便于阅读的译写，并非核定的官方译名。', en: 'Technical support: Shenzhen Astronomical Alliance Meteorological Station. Parent unit (name as supplied): 深圳市天文广东省深圳市大鹏新区南澳街道台 (Nanao Subdistrict, Dapeng New District, Shenzhen, Guangdong). English names are descriptive translations, not verified official names.' },
      { zh: '地点参考：深圳市气象局（台）——广东省深圳市福田区竹子林园博园东门气象路1号；天文台——广东省深圳市大鹏新区南澳街道西涌海滩。地址仅供参考，软件反馈请通过下方邮箱联系，不代表上述地点受理本系统工单。', en: 'Address reference: Shenzhen Meteorological Bureau (Observatory) — No. 1 Qixiang Road, East Gate of Garden Expo Park, Zhuzilin, Futian District, Shenzhen, Guangdong; astronomical observatory — Xichong Beach, Nanao Subdistrict, Dapeng New District, Shenzhen, Guangdong. Use the email below for software feedback; listing these locations does not mean they handle support tickets.' },
      { zh: '可复制下方模板，填写后通过邮件反馈。本窗口不会自动发送内容，也未指定工单系统或承诺响应时间。请勿提供密码、令牌、数据库连接串或未脱敏的业务数据和日志。', en: 'Copy and complete the template below, then send it by email. This window sends nothing automatically. No ticket system or response time is specified. Do not share passwords, tokens, database connection strings or unsanitized operational data and logs.' },
    ],
  },
];

export const manualShortcuts = [
  ['R', '刷新实时气象数据；演练时切回实时', 'Refresh live weather; switch from Training to Live'],
  ['Space', '播放 / 暂停时间轴', 'Play / pause the timeline'],
  ['Ctrl / ⌘ + K', '搜索站点', 'Search for a station'],
  ['Ctrl / ⌘ + S', '保存当前分析', 'Save the current analysis'],
  ['Ctrl / ⌘ + E', '导出 PNG', 'Export a PNG'],
  ['Ctrl / ⌘ + Z / Y', '撤销 / 重做标绘', 'Undo / redo annotations'],
  ['T / M', '打开探空 / 多模式对比', 'Open sounding / multi-model comparison'],
  ['G / X', '切换格点订正 / 垂直剖面工具', 'Toggle grid editing / cross section'],
  ['S / H', '切换单双窗 / 回到默认视野', 'Toggle one/two panes / reset map view'],
  ['Enter / 双击 · Double-click', '完成折线标绘', 'Finish drawing a polyline'],
  ['Esc', '取消标绘草稿或关闭帮助', 'Cancel a drawing draft or close Help'],
] as const;

export const feedbackTemplate: Bilingual = {
  zh: '版本：Micaps system4.0\n模块与菜单路径：\n发生时间（含时区）：\n浏览器及操作系统：\n数据模式、来源、层次与有效时次：\n复现步骤：\n预期结果：\n实际结果／错误提示：\n附加信息（已脱敏截图或日志）：',
  en: 'Version: Micaps system4.0\nModule and menu path:\nTime of issue (with time zone):\nBrowser and operating system:\nData mode, source, level and valid time:\nSteps to reproduce:\nExpected result:\nActual result / error message:\nAttachments (sanitized screenshots or logs):',
};
