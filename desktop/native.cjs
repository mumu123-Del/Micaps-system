// Electron main process only. No renderer IPC, HTTP launch route or arbitrary command arguments.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const catalog = 'https://thredds.ucar.edu/thredds/catalog/catalog.xml';
const dap = 'https://thredds.ucar.edu/thredds/dodsC/grib/NCEP/GFS/Global_0p25deg/Best';
function invocation(mode, file) {
  const home = process.env.MICAPS_IDV_HOME || 'E:/Fibonacci-Physical-AI Fusion Method/IDV_7.1';
  if (!path.isAbsolute(home)) throw Error('MICAPS_IDV_HOME 必须是绝对路径');
  const java = path.join(home, 'jre/bin', process.platform === 'win32' ? 'java.exe' : 'java');
  for (const name of [
    java,
    ...['idv.jar', 'ncIdv.jar', 'visad.jar', 'j3dcore.jar'].map((j) => path.join(home, j)),
  ]) {
    if (!fs.existsSync(name)) throw Error(`缺少 IDV 组件：${path.basename(name)}，请检查 MICAPS_IDV_HOME`);
  }
  const modes = new Map([
    ['workspace', []],
    ['chooser', ['-chooser']],
    ['catalog', ['-catalog', catalog]],
    ['dap', ['-data', dap]],
    ['check', ['-help']],
  ]);
  if (mode === 'bundle' || mode === 'grid') {
    const allowed = mode === 'bundle' ? /\.(xidv|zidv)$/i : /\.(nc4?|grib2?|grb2?)$/i;
    if (!file || !path.isAbsolute(file) || !allowed.test(file) || !fs.statSync(file).isFile())
      throw Error('请选择受支持的本机文件');
    modes.set(mode, [mode === 'bundle' ? '-bundle' : '-data', file]);
  }
  if (!modes.has(mode)) throw Error('无效工作空间类型');
  return {
    java,
    home,
    args: [
      '-Xmx2048m',
      '--add-exports',
      'java.desktop/sun.awt=ALL-UNNAMED',
      '--add-exports',
      'java.desktop/sun.swing=ALL-UNNAMED',
      '-Dvisad.java3d.imageByRef=true',
      '-Dvisad.java3d.geometryByRef=true',
      '-jar',
      'idv.jar',
      '-nooneinstance',
      ...modes.get(mode),
    ],
  };
}
function nativeMenu({ dialog, shell }) {
  function item(label, mode) {
    return {
      label,
      click: async () => {
        try {
          if (mode === 'mcv') {
            const home = process.env.MICAPS_MCV_HOME || 'E:/McIDAS-V-System';
            if (process.platform !== 'win32' || !path.isAbsolute(home))
              throw Error('请配置 Windows MICAPS_MCV_HOME');
            const error = await shell.openPath(path.join(home, 'runMcV.bat'));
            if (error) throw Error(error);
            return;
          }
          let file;
          if (mode === 'bundle' || mode === 'grid') {
            const extensions =
              mode === 'bundle' ? ['xidv', 'zidv'] : ['nc', 'nc4', 'grib', 'grib2', 'grb', 'grb2'];
            const selected = await dialog.showOpenDialog({
              properties: ['openFile'],
              filters: [{ name: label, extensions }],
            });
            if (selected.canceled) return;
            file = selected.filePaths[0];
            if (
              mode === 'bundle' &&
              (
                await dialog.showMessageBox({
                  type: 'warning',
                  buttons: ['取消', '信任并打开'],
                  defaultId: 0,
                  cancelId: 0,
                  message: '工作空间可包含脚本和外部引用。仅打开自己制作或已核验的文件。',
                })
              ).response !== 1
            )
              return;
          }
          const { java, home, args } = invocation(mode, file);
          const env = { ...process.env };
          for (const name of Object.keys(env))
            if (/^MICAPS_|^DATABASE_URL$|^PGPASSWORD$/i.test(name)) delete env[name];
          const child = spawn(java, args, { cwd: home, env, stdio: 'ignore', windowsHide: true });
          child.once('error', (e) => dialog.showErrorBox(label, e.message));
          child.once('exit', (code) => {
            if (code) dialog.showErrorBox(label, `IDV 已退出 (${code})，请检查 Java 3D 与数据源。`);
          });
          child.unref();
        } catch (e) {
          dialog.showErrorBox(label, e.message);
        }
      },
    };
  }
  return {
    label: '原生工作空间',
    submenu: [
      item('IDV 7.1 · 新工作空间', 'workspace'),
      item('打开 IDV 工作空间…', 'bundle'),
      item('载入 GRIB / NetCDF…', 'grid'),
      item('THREDDS · UCAR 目录', 'catalog'),
      item('OPeNDAP · GFS 0.25° Best', 'dap'),
      item('IDV 数据选择器 · ADDE 等', 'chooser'),
      item('McIDAS-V · 独立桌面（Windows）', 'mcv'),
    ],
  };
}
module.exports = { nativeMenu, invocation };
