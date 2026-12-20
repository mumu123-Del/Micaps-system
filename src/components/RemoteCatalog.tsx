import { ProductImage } from '@/components/ProductImage';
import { useState } from 'react';
import type { DapVariable } from '@/lib/dapGrid';
import type { ArchiveGrid } from '@/lib/archiveGrid';
export function RemoteCatalog({
  loadFile,
  locked,
  onGrid,
}: {
  onGrid: (g: ArchiveGrid) => void;
  loadFile: (file: File) => void;
  locked: boolean;
}) {
  const [dap, setDap] = useState<{
    path: string;
    vars: DapVariable[];
    v: DapVariable;
    indices: number[];
  } | null>(null);
  async function openDap(path: string, read = false) {
    setBusy(true);
    setMessage('正在读取 DAP2…');
    try {
      const q = new URLSearchParams({ server, path });
      if (read && dap) {
        q.set('field', dap.v.name);
        q.set('indices', dap.indices.join(','));
      } else setDap(null);
      const r = await fetch('/api/idv/dap?' + q, { method: 'POST', signal: AbortSignal.timeout(32000) });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (read) onGrid(data);
      else setDap({ path, vars: data, v: data[0], indices: data[0].axes.slice(0, -2).map(() => 0) });
      setMessage(read ? '已加载至地图' : '请选择变量和维度索引');
    } catch {
      setMessage('DAP2 不可用或不是受支持的规则经纬网格。');
    } finally {
      setBusy(false);
    }
  }
  const [server, setServer] = useState('ucar'),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [items, setItems] = useState<{ name: string; path: string; dataset: string }[]>([]);
  async function browse(path = '/thredds/catalog/catalog.xml') {
    setBusy(true);
    setMessage('正在读取…');
    try {
      const r = await fetch('/api/idv/catalog?' + new URLSearchParams({ server, path }), {
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw Error();
      const { url, text } = await r.json();
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      if (doc.documentElement.localName !== 'catalog') throw Error();
      const entries = [];
      for (const el of doc.querySelectorAll('catalogRef,dataset[urlPath],access[urlPath]')) {
        const name =
          el.getAttribute('name') || el.getAttribute('xlink:title') || el.getAttribute('urlPath') || '';
        const dataset = el.getAttribute('urlPath') || '';
        if (dataset) entries.push({ name, path: '', dataset });
        else {
          const href = el.getAttribute('xlink:href');
          if (!href) continue;
          const next = new URL(href, url);
          if (
            next.origin === new URL(url).origin &&
            next.pathname.startsWith('/thredds/catalog/') &&
            !next.search
          )
            entries.push({ name, path: next.pathname, dataset: '' });
        }
      }
      setItems(entries.slice(0, 500));
      setMessage(`${path} · ${entries.length} 项${entries.length > 500 ? '（仅列前 500 项）' : ''}`);
    } catch {
      setMessage('目录不可用，保留原列表。');
    } finally {
      setBusy(false);
    }
  }
  const [image, setImage] = useState<{ time: string; png: string; min: number; max: number } | null>(null);
  return (
    <details>
      <summary>多服务器 THREDDS 目录 / ADDE</summary>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setImage(null);
          setMessage('正在获取 ADDE…');
          try {
            const r = await fetch('/api/idv/adde', { method: 'POST', signal: AbortSignal.timeout(40000) });
            if (!r.ok) throw Error();
            setImage(await r.json());
            setMessage('');
          } catch {
            setMessage('ADDE 读取失败，仅限配置 IDV 的本机。');
          } finally {
            setBusy(false);
          }
        }}
      >
        本机 ADDE · 获取 GE-IR 波段 4
      </button>
      {image && (
        <figure>
          <ProductImage
            src={'data:image/png;base64,' + image.png}
            alt="UCAR ADDE 红外亮度子区"
            width={256}
            height={256}
          />
          <figcaption>
            {image.time} · 256×256 子区 · BRIT {image.min}–{image.max}
          </figcaption>
        </figure>
      )}
      <select
        aria-label="目录服务器"
        disabled={busy}
        value={server}
        onChange={(e) => {
          setDap(null);
          setServer(e.target.value);
          setItems([]);
          setMessage('');
        }}
      >
        <option value="ucar">UCAR</option>
        <option value="met">MET Norway</option>
      </select>
      <button disabled={busy} onClick={() => void browse()}>
        读取根目录
      </button>
      <p>{message}</p>
      {dap && (
        <fieldset disabled={busy || locked}>
          <legend>{dap.path}</legend>
          <select
            aria-label="DAP 变量"
            value={dap.v.name}
            onChange={(e) => {
              const v = dap.vars[e.target.selectedIndex];
              setDap({ ...dap, v, indices: v.axes.slice(0, -2).map(() => 0) });
            }}
          >
            {dap.vars.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} · {v.unit}
              </option>
            ))}
          </select>
          {dap.indices.map((n, i) => (
            <label key={i}>
              {dap.v.axes[i].name}（{dap.v.axes[i].unit}，索引 0–{dap.v.axes[i].size - 1}）
              <input
                type="number"
                min={0}
                max={dap.v.axes[i].size - 1}
                value={n}
                onChange={(e) =>
                  setDap({
                    ...dap,
                    indices: dap.indices.map((x, j) => (j === i ? Number(e.target.value) : x)),
                  })
                }
              />
            </label>
          ))}
          <button onClick={() => void openDap(dap.path, true)}>读取 DAP 地图切片</button>
        </fieldset>
      )}
      <div className="max-h-56 overflow-auto break-all">
        {items.map((item, i) =>
          item.path ? (
            <button key={i} disabled={busy} onClick={() => void browse(item.path)}>
              {item.name} →
            </button>
          ) : (
            <p key={i}>
              {item.name} · {item.dataset}
              <button disabled={busy || locked} onClick={() => void openDap(item.dataset)}>
                解析 OPeNDAP
              </button>
              {/\.(nc4?|cdf|grib2?|grb2?)$/i.test(item.dataset) && (
                <button
                  disabled={busy || locked}
                  onClick={async () => {
                    setBusy(true);
                    setMessage('正在读取远程文件…');
                    try {
                      const r = await fetch(
                        '/api/idv/download?' + new URLSearchParams({ server, file: item.dataset }),
                        { method: 'POST', signal: AbortSignal.timeout(35000) },
                      );
                      if (!r.ok) {
                        setMessage(
                          r.status === 413 ? '文件超过 32 MiB' : '仅限本机，需服务器支持 fileServer 下载。',
                        );
                        return;
                      }
                      loadFile(new File([await r.blob()], item.dataset.split('/').at(-1)!));
                      setMessage('已下载，请在下方选择变量。');
                    } catch {
                      setMessage('文件下载失败');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  载入格点文件
                </button>
              )}
            </p>
          ),
        )}
      </div>
    </details>
  );
}
