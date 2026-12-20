from pathlib import Path
import re, shutil, json

import os
ROOT = Path(__file__).resolve().parents[1]
SOURCES = Path(os.environ['MICAPS_OPERATIONS_SOURCE']).resolve(strict=True)
DEST = ROOT / 'src/modules/operations'

def save(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8')

def rewrite(text, name):
    base = f'@/modules/operations/{name}'
    for directory in ['lib', 'components', 'db']:
        text = text.replace(f'@/{directory}', f'{base}/{directory}')
    if name == 'v3':
        text = text.replace('/api/', '/api/operations/v3/')
        for page in ['forecast', 'spot', 'geohazard', 'china', 'simulations', 'storm-center', 'developers']:
            text = re.sub(r'(["\'])/'+page+r'([?"\'])', r'\1/operations/'+page+r'\2', text)
    if name == 'satellite':
        text = text.replace('/api/', '/api/operations/satellite/')
    return text

# Copy the functional modules, not their standalone application shells.
for name, source in [('v3','vision3'), ('satellite','carbon'), ('interactive','carbon last secend'), ('cockpit','carbon third'), ('classic','vision2'), ('compact','ds1')]:
    src = SOURCES/source/'src'
    for directory in ['components', 'lib', 'db', 'data', 'utils', 'styles']:
        if not (src/directory).exists(): continue
        for p in (src/directory).rglob('*'):
            if p.is_file() and p.suffix in ['.ts', '.tsx', '.css']:
                text = rewrite(p.read_text(encoding='utf-8'), name)
                # Imported Vite image modules are replaced by shared, same-origin assets.
                text = re.sub(r"import (\w+) from ['\"][^'\"]*/assets/([^'\"]+)['\"];", r"const \1 = '/operations-assets/\2';", text)
                save(DEST/name/p.relative_to(src), text)
    if (src/'assets').exists():
        (ROOT/'public/operations-assets').mkdir(parents=True, exist_ok=True)
        for p in (src/'assets').iterdir():
            if p.is_file(): shutil.copy2(p, ROOT/'public/operations-assets'/p.name)
    if (src/'app/globals.css').exists():
        save(DEST/name/'styles/base.css', (src/'app/globals.css').read_text(encoding='utf-8'))
    if (src/'index.css').exists():
        save(DEST/name/'styles/base.css', (src/'index.css').read_text(encoding='utf-8'))

# Isolated Drizzle schemas: imported tables cannot overwrite existing MICAPS business tables.
for name in ['v3','satellite']:
    p = DEST/name/'db/schema.ts'
    text = p.read_text(encoding='utf-8')
    tables = re.findall(r'pgTable\(\s*["\']([a-z_]+)["\']', text)
    for table in tables:
        text = re.sub(r'(["\'])'+table+r'\1', lambda m: m.group(1)+f'ops_{name}_'+table+m.group(1), text)
    save(p, text)
    seed = DEST/name/'db/seed.ts'
    if name == 'satellite':
        text = seed.read_text(encoding='utf-8')
        for table in tables:
            text = re.sub(r'\b'+table+r'\b', f'ops_{name}_{table}', text)
        save(seed, text)
    else:
        # Do not migrate sample assets, alerts or public sample API keys into the operational database.
        seed.unlink()
    save(DEST/name/'db/index.ts', "export { db, pool } from '@/db';\n")

# API implementations reside in the module folder; thin guarded routes expose them.
for name, source in [('v3','vision3'), ('satellite','carbon')]:
    for p in (SOURCES/source/'src/app/api').rglob('route.ts'):
        rel = p.relative_to(SOURCES/source/'src/app/api')
        if str(rel).replace('\\','/') == 'health/route.ts': continue
        text = rewrite(p.read_text(encoding='utf-8'), name)
        save(DEST/name/'api'/rel, text)
        methods = re.findall(r'export async function (GET|POST|PATCH|PUT|DELETE|HEAD)\(', text)
        target = '@/modules/operations/'+name+'/api/'+rel.as_posix()[:-3]
        wrappers = ["import { NextRequest } from 'next/server';", "import { operationGuard } from '@/modules/operations/server/guard';", "export const dynamic = 'force-dynamic';"]
        for method in methods:
            args = 'request: NextRequest'
            forwarding = 'request'
            if re.search(r'function '+method+r'\([^\n]*ctx:', text):
                keys = re.findall(r'\[([^]]+)\]', str(rel))
                args += ', ctx: { params: Promise<{ '+ '; '.join(k+': string' for k in keys)+' }> }'
                forwarding += ', ctx'
            else:
                # no-argument handlers should not receive extra arguments
                match = re.search(r'function '+method+r'\(([^)]*)\)', text)
                if match and not match.group(1).strip(): forwarding = ''
            wrappers += [f'export async function {method}({args}) {{', '  const denied = operationGuard(request);', '  if (denied) return denied;', '  try {', f"    const api = await import('{target}');", f'    return await api.{method}({forwarding});', "  } catch { return Response.json({ error: '业务服务暂不可用，请检查数据库和资料配置。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }", '}']
        save(ROOT/'src/app/api/operations'/name/rel, '\n'.join(wrappers)+'\n')

for page in ['forecast','spot','china','geohazard','simulations','storm-center','developers']:
    p = SOURCES/'vision3/src/app'/page/'page.tsx'
    text = rewrite(p.read_text(encoding='utf-8'), 'v3')
    if page == 'developers':
        text = re.sub(r'const DEMO_KEY = .*?;', "const DEMO_KEY = '';", text)
    text = text.replace('<DeveloperCard />', '').replace('import { DeveloperCard } from "@/modules/operations/v3/components/DeveloperCard";', '')
    save(DEST/'v3/views'/f'{page}.tsx', text)

# Satellite server page retains the full viewer/matrix/jobs/export flow.
text = rewrite((SOURCES/'carbon/src/app/page.tsx').read_text(encoding='utf-8'), 'satellite')
save(DEST/'satellite/views/Satellite.tsx', text)
save(DEST/'migration.json', json.dumps({'inputs':['vision3','vision2','carbon','carbon last secend','carbon third','ds1'], 'namespace':'src/modules/operations', 'apiNamespace':'/api/operations', 'dsAlias':'ds1', 'standaloneShells':False}, ensure_ascii=False, indent=2)+'\n')
print('Copied operational modules:', len(list(DEST.rglob('*'))))
