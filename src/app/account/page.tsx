'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, ShieldCheck, CloudSun } from 'lucide-react';

export default function AccountPage() {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [caps, setCaps] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (register && data.password !== data.confirmPassword) {
      setError(true);
      setMessage('两次输入的密码不一致。');
      return;
    }
    delete data.confirmPassword;
    setBusy(true);
    setMessage('');
    setError(false);
    try {
      const response = await fetch(`/api/account?action=${register ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(
          payload.error || (response.status === 429 ? '尝试过于频繁，请稍后重试。' : '账号服务暂不可用。'),
        );
      }
      if (!register) {
        window.location.replace('/');
        return;
      }
      const name = String(data.username);
      form.reset();
      setRegister(false);
      setShow(false);
      setMessage(`注册成功：${name}。请使用新账号登录。`);
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error && err.name !== 'TimeoutError' ? err.message : '请求超时，请检查连接并重试。',
      );
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/account?action=logout', {
        method: 'POST',
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw Error('退出失败，请重试。');
      setError(false);
      setMessage('已退出当前会话。');
    } catch {
      setError(true);
      setMessage('退出失败，请检查服务连接并重试。');
    } finally {
      setBusy(false);
    }
  }
  const field = 'account-input';
  return (
    <main className="account-shell">
      <aside className="account-brand">
        <CloudSun size={48} />
        <h1>MICAPS System</h1>
        <p>气象分析与业务工作台</p>
        <p className="account-subtitle">统一地图 · 模式剖面 · 参考资料检验</p>
        <div className="account-note">
          <ShieldCheck />
          <span>
            个人资料不对其他用户公开。密码通过加盐哈希存储；会话使用安全 Cookie。新注册账号只有天气查看权限。
          </span>
        </div>
        <Link href="/">返回工作台</Link>
      </aside>
      <section className="account-panel" aria-label={register ? '账号注册' : '账号登录'}>
        <div className="account-tabs">
          <button
            type="button"
            aria-pressed={!register}
            disabled={busy}
            onClick={() => {
              setRegister(false);
              setMessage('');
              setShow(false);
            }}
          >
            登录
          </button>
          <button
            type="button"
            aria-pressed={register}
            disabled={busy}
            onClick={() => {
              setRegister(true);
              setMessage('');
              setShow(false);
            }}
          >
            注册
          </button>
        </div>
        <h2>{register ? '创建查看账号' : '欢迎使用工作台'}</h2>
        <p>{register ? '资料按需填写，不收集身份证或联系方式。' : '使用已授权账号登录 HTTPS 网页端。'}</p>
        <form key={String(register)} onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy}>
            <label>
              账号
              <input
                className={field}
                name="username"
                autoComplete="username"
                pattern="[A-Za-z0-9_.\-]{3,40}"
                minLength={3}
                maxLength={40}
                required
                aria-describedby="username-hint"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <small id="username-hint">3–40 位字母、数字、点、下划线或连字符。</small>
            <label>
              密码
              <div className="account-password">
                <input
                  className={field}
                  name="password"
                  type={show ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={register ? 12 : 1}
                  maxLength={128}
                  required
                  onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
                  aria-describedby="password-hint"
                />
                <button
                  type="button"
                  aria-label={show ? '隐藏密码' : '显示密码'}
                  onClick={() => setShow((v) => !v)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            <small id="password-hint">
              {register ? '至少 12 位，建议使用独特的长密码。' : '请勿在共享设备上保存密码。'}
              {caps && ' · 大写锁定已开启'}
            </small>
            {register && (
              <>
                <label>
                  确认密码
                  <input
                    className={field}
                    name="confirmPassword"
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    required
                  />
                </label>
                <details>
                  <summary>选填资料</summary>
                  <label>
                    显示名
                    <input name="displayName" className={field} maxLength={80} autoComplete="nickname" />
                  </label>
                  <label>
                    单位
                    <input
                      name="organization"
                      className={field}
                      maxLength={160}
                      autoComplete="organization"
                    />
                  </label>
                  <p>请勿填写家庭住址或其他敏感资料。</p>
                </details>
              </>
            )}
            <button type="submit" className="account-submit">
              {busy ? '正在处理…' : register ? '创建账号' : '登录工作台'}
            </button>
          </fieldset>
        </form>
        {message && (
          <p role={error ? 'alert' : 'status'} className={error ? 'account-error' : 'account-success'}>
            {message}
          </p>
        )}
        <button type="button" disabled={busy} onClick={() => void logout()}>
          退出当前会话
        </button>
        <p className="account-footer">
          账号功能需要已配置的 HTTPS
          网页服务。本机桌面模式不启用账号注册。忘记密码请联系部署管理员；不提供未经核验的自助重置。
        </p>
      </section>
    </main>
  );
}
