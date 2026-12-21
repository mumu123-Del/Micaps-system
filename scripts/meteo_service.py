"""Private conversion worker. No caller-provided paths, shell commands or templates."""
import asyncio
import os
import re
import secrets
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask

ROOT = Path(__file__).resolve().parent
TOKEN = os.environ.get('MICAPS_METEO_TOKEN', '')
if len(TOKEN) < 32:
    raise RuntimeError('Set MICAPS_METEO_TOKEN (32+ characters)')
LIMIT = 32 * 1024**2
SLOTS = asyncio.Semaphore(2)
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.get('/health')
def health():
    return {'ready': True}


def command(kind, query, source, output):
    def number(key, default, maximum):
        value = query.get(key, default)
        if not re.fullmatch('[0-9]{1,10}', value) or int(value) > maximum:
            raise HTTPException(400, key)
        return value

    if kind == 'convert':
        args = ['meteo_bridge.py', 'convert', source, output]
        if 'group' in query:
            args.extend(['--group', number('group', '0', 9999)])
        for item in query.getlist('select'):
            if not re.fullmatch(r'[A-Za-z_]\w{0,63}=\d{1,8}', item):
                raise HTTPException(400, 'select')
            args.extend(['--select', item])
    elif kind == 'cmp':
        if not re.fullmatch(r'\d{10}', query.get('time', '')):
            raise HTTPException(400, 'time')
        source = source.rename(source.with_name(query['time'] + '.grd'))
        args = ['read_grads.py', source, '-o', output]
    elif kind in ('radar', 'volume'):
        args = ['read_radar.py' if kind == 'radar' else 'export_radar.py', source, '-o', output]
        if query.get('standard') == '1':
            args.append('--standard')
        if kind == 'radar':
            field = query.get('field', 'reflectivity')
            if not re.fullmatch('[A-Za-z][A-Za-z_0-9]{0,79}', field):
                raise HTTPException(400, 'field')
            args.extend(['--sweep', number('sweep', '0', 999), '--field', field])
    elif kind in ('awx', 'himawari'):
        args = ['read_satellite.py', source, '-o', output]
        if kind == 'himawari':
            resolution = query.get('resolution', '2')
            if resolution not in ('0.5', '1', '2'):
                raise HTTPException(400, 'resolution')
            args.extend(['--himawari', resolution])
    else:
        raise HTTPException(404)
    return [sys.executable, ROOT / args[0], *args[1:]]


@app.post('/v1/{kind}')
async def process(kind: str, request: Request):
    if not secrets.compare_digest(request.headers.get('authorization', '').encode(), ('Bearer ' + TOKEN).encode()):
        raise HTTPException(401)
    if SLOTS.locked():
        raise HTTPException(429)
    async with SLOTS:
        tmp = TemporaryDirectory(prefix='micaps-')
        try:
            folder = Path(tmp.name)
            source, output = folder / 'input', folder / 'result.nc'
            with source.open('wb') as file:
                async with asyncio.timeout(60):
                    async for chunk in request.stream():
                        if file.tell() + len(chunk) > LIMIT:
                            raise HTTPException(413)
                        file.write(chunk)
                if not file.tell():
                    raise HTTPException(400)
            argv = command(kind, request.query_params, source, output)
            env = {k: v for k, v in os.environ.items() if k.upper() in {
                'PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'LANG', 'LD_LIBRARY_PATH', 'PROJ_DATA'}}
            env.update(HOME=tmp.name, USERPROFILE=tmp.name, PYTHONUTF8='1', OPENBLAS_NUM_THREADS='1')
            proc = await asyncio.create_subprocess_exec(*argv, cwd=folder, env=env,
                stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL)
            try:
                await asyncio.wait_for(proc.wait(), 120)
            finally:
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
            if proc.returncode or not output.is_file() or output.stat().st_size == 0:
                raise HTTPException(422, 'Unsupported data or selection')
            if output.stat().st_size > 512 * 1024**2:
                raise HTTPException(413)
            return FileResponse(output, filename='result.nc', media_type='application/x-netcdf',
                                background=BackgroundTask(tmp.cleanup))
        except TimeoutError as exc:
            tmp.cleanup()
            raise HTTPException(504) from exc
        except BaseException:
            tmp.cleanup()
            raise


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(app, host='127.0.0.1', port=8765, access_log=False)
