import type { ManualLanguage } from './helpManual';

export const idvGuide: Record<ManualLanguage, { title: string; text: string }[]> = {
  zh: [
    { title: '打开与读图', text: '从「台风业务 → IDV 7.1 产品与说明书」进入。选 NOAA GFS（PRMSL）或 ECMWF AIFS（MSL），再选 +0、+6、+12、+18、+24 小时中可用的帧，或选择 GIF 动画。时效是相对起报时间的偏移，并非 UTC 有效时次。当前接入的是海平面气压图，不是卫星云图。' },
    { title: '更新和资料时效', text: '网页可见时每分钟检查产品文件，不运行 Java、不下载模式数据，也不自动生成新一轮预报。文件修改时间只说明文件何时写入，不代替模式起报时间。接入目录中已有成果对应历史个例；若无经核验的起报信息，请勿把预览用于实时业务，也不要把两套模式的同一预报时效视为同一有效时间。' },
    { title: '通过代理获取模式资料', text: '在产品页「代理数据源」核对起报时间，下载 ECMWF AIFS +0 小时海平面气压 GRIB2，然后在桌面 IDV 的 Data Choosers → Files 中打开。MICAPS 通过本机 HTTP 代理查询 ECMWF；代理关闭或资料暂缺时显示提示，不会用历史图件代替本次模式资料。' },
    { title: '使用桌面 IDV 7.1', text: '在 Windows 中打开本机 IDV_7.1 文件夹，从该目录运行 runIDV.bat。进入 Dashboard → Data Choosers → Files，选择有权访问的 GRIB2 或 NetCDF 格点文件并添加数据源。在 Field Selector 选所需变量（例如海平面气压），选择等值线显示并创建图层。查看时间轴和坐标范围后，可用 IDV 自带的图像捕获功能导出。MICAPS 网页不会启动本机程序或把图像当作可编辑格点。' },
    { title: '部署与排查', text: '后端默认只读 FPAI-CFBT_V82/data/realtime 下的 idv_frames 和 idv_animation。管理员可用 MICAPS_IDV_PRODUCTS_DIR 指到同结构目录，配置后重启 MICAPS。缺图时检查目录、权限、文件名和图像类型；上游应先写临时文件再原子替换。桌面 IDV 若能打开本地文件但无法连接远程数据，请检查本机启动脚本中的代理设置。' },
    { title: '版权和技术支持', text: '桌面 IDV 为 Unidata Integrated Data Viewer；授权以 IDV 安装目录中的 NOTICE 和 licenses 为准。本接入不复制桌面程序，也不改变 GFS、ECMWF AIFS 或产品成果的授权。MICAPS 侧问题见「帮助与反馈」的技术支持；桌面软件操作请参考 Unidata 官方手册。' },
  ],
  en: [
    { title: 'Open and interpret products', text: 'Choose Typhoon Operations → IDV 7.1 Products & Guide. Select NOAA GFS (PRMSL) or ECMWF AIFS (MSL), then select an available +0, +6, +12, +18 or +24-hour frame or the animated GIF. Lead time is relative to initialization, not a UTC valid time. This integration displays sea-level pressure charts, not satellite imagery.' },
    { title: 'Updates and data age', text: 'The visible page checks for new files every minute. It does not start Java, download model data or generate a new run. File modification time is not model initialization time. Existing products in the source directory are historical. Without verified run metadata, do not use the preview as current guidance or assume the same lead is valid at the same time across models.' },
    { title: 'Get model data through the proxy', text: 'Check the run time under Proxied data source, download the ECMWF AIFS +0-hour sea-level pressure GRIB2, and open the file in IDV via Data Choosers → Files. MICAPS queries ECMWF through the local HTTP proxy. If the proxy or source is unavailable, the page shows a notice and does not substitute archive charts for the current run.' },
    { title: 'Use IDV 7.1 on the desktop', text: 'On Windows, open the local IDV_7.1 directory and run runIDV.bat from there. In Dashboard → Data Choosers → Files, select an authorized GRIB2 or NetCDF grid file and add the data source. In Field Selector, select a variable such as sea-level pressure and create a contour display. Check the timeline and map extent before exporting with IDV’s image capture tools. The web page does not launch desktop applications or convert images into editable grids.' },
    { title: 'Deployment and troubleshooting', text: 'The server reads only from idv_frames and idv_animation under FPAI-CFBT_V82/data/realtime by default. To use another directory with the same layout, set MICAPS_IDV_PRODUCTS_DIR and restart MICAPS. For missing images, check directory permissions, names and file types. Publish complete files by atomic replacement. If desktop IDV opens local files but fails to reach a remote source, check the launcher’s proxy settings.' },
    { title: 'Licensing and support', text: 'The desktop program is the Unidata Integrated Data Viewer. See NOTICE and licenses in the IDV installation for its terms. This integration does not redistribute IDV or change rights for GFS, ECMWF AIFS or derived products. For MICAPS issues use Help & Feedback; for desktop operation see the official Unidata guide.' },
  ],
};
