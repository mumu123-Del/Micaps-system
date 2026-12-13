'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';

export default function AccountPage() {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true); setMessage(''); setError(false);
    try {
      const response = await fetch(`/api/account?action=${register ? 'register' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      if (!response.ok) throw new Error((await response.json()).error || '操作失败。');
      if (!register) { window.location.replace('/'); return; }
      form.reset(); setRegister(false); setMessage('注册成功。请使用新账号登录。');
    } catch (err) { setError(true); setMessage(err instanceof Error ? err.message : '操作失败。'); }
    finally { setBusy(false); }
  }
  async function logout() {
    try {
      const r = await fetch('/api/account?action=logout', { method: 'POST' });
      if (!r.ok) throw new Error();
      setError(false); setMessage('已退出登录。');
    } catch { setError(true); setMessage('退出失败，请重试。'); }
  }
  const field = 'block w-full rounded border border-slate-600 bg-slate-950 px-3 py-2';
  return <main className="mx-auto max-w-md space-y-5 p-6 text-slate-100">
    <h1 className="text-2xl font-semibold">Micaps system4.0 · {register ? '注册' : '登录'}</h1>
    <form key={String(register)} method="post" action="/api/account" onSubmit={submit} className="space-y-4">
      <label className="block">账号 <input className={field} name="username" autoComplete="username" pattern="[A-Za-z0-9_.\-]{3,40}" required /></label>
      <p className="text-sm text-slate-400">3–40 位字母、数字、点、下划线或连字符。不要使用身份证号。</p>
      <label className="block">密码 <input className={field} name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 12 : 1} maxLength={128} required /></label>
      {register && <>
        <p className="text-sm text-slate-400">密码至少 12 位。下面的资料均可不填；建议不要填写家庭住址或其他敏感信息。</p>
        <label className="block">显示名（选填）<input name="displayName" className={field} maxLength={80} autoComplete="nickname" /></label>
        <label className="block">单位（选填）<input name="organization" className={field} maxLength={160} autoComplete="organization" /></label>
        <label className="block">地址（选填）<input name="address" className={field} maxLength={250} autoComplete="off" /></label>
      </>}
      <button disabled={busy} className="rounded bg-sky-700 px-4 py-2">{busy ? '请稍候…' : register ? '注册' : '登录'}</button>
    </form>
    {message && <p role={error ? 'alert' : 'status'} className={error ? 'text-rose-300' : 'text-emerald-300'}>{message}</p>}
    <div className="flex flex-wrap gap-4 text-sm text-sky-300">
      <button type="button" disabled={busy} onClick={() => { setRegister(v => !v); setMessage(''); }}>{register ? '返回登录' : '注册新账号'}</button>
      <button type="button" onClick={() => void logout()}>退出当前会话</button>
      <Link href="/">返回工作台</Link>
    </div>
    <p className="text-sm text-slate-400">个人资料仅用于账号管理，不对其他用户公开。密码不会明文保存。新账号可查看天气产品，不可修改预警、方案等业务记录。</p>
  </main>;
}
