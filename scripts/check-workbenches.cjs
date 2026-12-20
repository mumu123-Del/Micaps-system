// Verify external installations without executing or redistributing vendor software.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
function check(name, dir, files) {
  if (!dir || !path.isAbsolute(dir)) {
    console.error(`${name}: set absolute installation directory`);
    process.exitCode = 1;
    return;
  }
  const missing = files.filter(
    (file) => !fs.statSync(path.join(dir, file), { throwIfNoEntry: false })?.isFile(),
  );
  if (missing.length) {
    console.error(`${name}: missing ${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`${name}: ${files.length} files present`);
}
check('MICAPS', root, [
  'desktop/main.cjs',
  'desktop/native.cjs',
  'desktop/server.cjs',
  'scripts/MicapsAdde.java',
  'scripts/MicapsGrid.java',
  'scripts/MicapsLive.java',
  'scripts/LiveProperties.java',
  'scripts/start-idv-live.ps1',
  'src/app/idv/page.tsx',
]);
check('MICAPS_IDV_HOME', process.env.MICAPS_IDV_HOME, [
  'idv.jar',
  'ncIdv.jar',
  'visad.jar',
  'j3dcore.jar',
  process.platform === 'win32' ? 'jre/bin/java.exe' : 'jre/bin/java',
]);
if (process.env.MICAPS_MCV_HOME) check('MICAPS_MCV_HOME', process.env.MICAPS_MCV_HOME, ['runMcV.bat']);
else console.log('Optional McIDAS-V not configured');
