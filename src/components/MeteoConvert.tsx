"use client";

import { useState } from 'react';

export default function MeteoConvert() {
  const [kind, setKind] = useState('convert');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const radar = kind === 'radar' || kind === 'volume';
  return <details className="my-2 text-xs text-slate-200">
    <summary className="cursor-pointer text-sky-300">独立气象处理服务 · 转换并下载 NetCDF</summary>
    <fieldset disabled={busy} className="flex flex-wrap gap-2 py-2 items-center [&_input]:bg-slate-900 [&_select]:bg-slate-900">
      <select aria-label="转换类型" value={kind} onChange={e => setKind(e.target.value)}>
        <option value="convert">GRIB / Diamond 4、11 / NetCDF</option>
        <option value="cmp">GrADS CMP 小时降水</option><option value="awx">风云 AWX</option>
        <option value="himawari">葵花卫星分段</option><option value="radar">雷达单仰角</option>
        <option value="volume">雷达体扫 CF/Radial</option>
      </select>
      {kind === 'convert' && <><input name="group" size={6} placeholder="组索引"/><input name="select" placeholder="time=0,level=1"/></>}
      {kind === 'cmp' && <input name="time" placeholder="年月日时 YYYYMMDDHH"/>}
      {kind === 'himawari' && <select name="resolution" aria-label="分辨率"><option value="2">2 km</option><option value="1">1 km</option><option value="0.5">0.5 km</option></select>}
      {radar && <label><input type="checkbox" name="standard" value="1"/> 中国标准基数据</label>}
      {kind === 'radar' && <><input name="field" placeholder="reflectivity"/><input name="sweep" size={8} placeholder="仰角索引"/></>}
      <label className="cursor-pointer text-sky-300">选择文件并转换（≤32 MiB）
        <input type="file" hidden onChange={async e => {
          const input = e.currentTarget;
          const file = input.files?.[0];
          input.value = '';
          if (!file) return;
          if (!file.size || file.size > 33554432) return setStatus('请输入非空且不超过 32 MiB 的文件');
          const params = new URLSearchParams({ kind });
          input.closest('fieldset')?.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]').forEach(el => {
            if (el instanceof HTMLInputElement && el.type === 'checkbox' && !el.checked) return;
            for (const v of el.value.split(',')) if (v.trim()) params.append(el.name, v.trim());
          });
          setBusy(true);
          setStatus('正在转换…');
          try {
            const r = await fetch(`/api/meteo?${params}`, { method: 'POST', body: file });
            if (!r.ok) {
              const errors: Record<number, string> = { 401: '服务认证失败', 403: '仅限本机或授权内网', 413: '资料超出大小限制', 429: '服务忙，请稍后重试', 503: '请启动并配置气象处理服务', 504: '转换超时' };
              return setStatus(errors[r.status] || '请检查文件格式、资料组和切片索引');
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(await r.blob());
            link.download = `${file.name}.nc`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 60000);
            setStatus('转换完成，已发起下载');
          } catch { setStatus('处理服务连接失败'); } finally { setBusy(false); }
        }}/>
      </label>
    </fieldset>
    <span role="status">{status}</span>
  </details>;
}
