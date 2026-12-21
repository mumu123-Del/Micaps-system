'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Turnstile } from '@marsidev/react-turnstile';
import { Eye, EyeOff, CloudSun } from 'lucide-react';

export default function AccountForm({
  admin,
  allowAdmin,
  register,
  siteKey,
}: {
  admin: boolean;
  allowAdmin: boolean;
  register: boolean;
  siteKey?: string;
}) {
  const [busy, setBusy] = useState(false),
    [show, setShow] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(false),
    [sent, setSent] = useState(false),
    [accepted, accept] = useState(false),
    [attempt, retry] = useState(0);
  const login = admin ? '/account/admin' : '/account',
    signup = admin ? '/account/admin-register' : '/account/register';
  const sending = admin && register && !sent;
  const action = sending ? 'admin_code' : `${admin ? 'admin_' : ''}${register ? 'register' : 'login'}`;
  const role = admin ? '管理员' : '普通用户';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (register && !sending && data.password !== data.confirmPassword) {
      setError(true);
      setMessage('两次输入的密码不一致。');
      return;
    }
    delete data.confirmPassword;
    setBusy(true);
    setMessage('');
    setError(false);
    try {
      const res = await fetch(`/api/account?action=${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(30000),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.ok)
        throw Error(result.error || (res.status === 429 ? '请求频繁，请稍后重试。' : '账号服务不可用。'));
      if (sending) {
        setSent(true);
        setMessage('验证码已发至指定邮箱，5 分钟内有效。请再次完成人机验证。');
        return;
      }
      if (!register) {
        window.location.replace(admin ? '/' : '/viewer');
        return;
      }
      form.reset();
      accept(false);
      setShow(false);
      setSent(false);
      setMessage(`注册成功。${admin ? '管理员 ID：' + result.id + '。' : ''}请转到登录页。`);
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : '提交失败，请重试。');
    } finally {
      setBusy(false);
      retry((x) => x + 1);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      const res = await fetch('/api/account?action=logout', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw Error();
      setMessage('已退出当前会话。');
      setError(false);
    } catch {
      setMessage('退出失败，请重试。');
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="account-shell">
      <aside className="account-brand">
        <CloudSun size={44} />
        <h1>MICAPS System</h1>
        <p>天气监测 · 垂直剖面 · 集合检验</p>
        <p>Chengwen · 项目唯一拥有者</p>
        <Link href="/">返回工作台</Link>
      </aside>
      <section className="account-panel">
        <nav className="account-tabs">
          <Link href="/account" aria-current={!admin ? 'page' : undefined}>
            普通用户
          </Link>
          {allowAdmin && (
            <Link href="/account/admin" aria-current={admin ? 'page' : undefined}>
              管理员
            </Link>
          )}
          {allowAdmin && <Link href="/account/admin-register">管理员注册</Link>}
        </nav>
        {!allowAdmin && !siteKey && <details><summary>管理员注册 · 未启用</summary>当前为 HTTP 预览。配置本机 HTTPS、Turnstile、隐私联系人、审核邮箱和 SMTP 后，用 npm run web:start 启动，访问管理站点的 /account/admin-register。</details>}
        <h2>
          {role}
          {register ? '注册' : '登录'}
        </h2>
        <p>
          {admin
            ? '仅限授权人员。公网服务仅提供查看权限，禁止共享账号。'
            : '只读天气资料和检验结果，不提供内部档案、业务写入或管理员权限。'}
        </p>
        <Link className="account-switch" href={register ? login : signup}>
          {register ? '已有账号，前往登录' : `注册${role}账号 →`}
        </Link>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <label>
              账号
              <input
                className="account-input"
                name="username"
                readOnly={sent}
                autoComplete="username"
                required
                minLength={3}
                maxLength={40}
                pattern="[A-Za-z0-9_.\-]{3,40}"
              />
            </label>
            <small>3–40 位字母、数字、点、下划线或连字符。</small>
            {admin && register && (
              <label>
                联系邮箱（验证码仅发往指定审核邮箱）
                <input
                  type="email"
                  name="email"
                  className="account-input"
                  maxLength={254}
                  readOnly={sent}
                  required
                />
              </label>
            )}
            {!sending && (
              <>
                <label>
                  密码
                  <div className="account-password">
                    <input
                      className="account-input"
                      name="password"
                      type={show ? 'text' : 'password'}
                      autoComplete={register ? 'new-password' : 'current-password'}
                      required
                      minLength={register ? 12 : 1}
                      maxLength={128}
                    />
                    <button
                      type="button"
                      aria-label={show ? '隐藏密码' : '显示密码'}
                      onClick={() => setShow(!show)}
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </label>
                {register && (
                  <>
                    <label>
                      确认密码（至少 12 位）
                      <input
                        className="account-input"
                        name="confirmPassword"
                        type={show ? 'text' : 'password'}
                        required
                        minLength={12}
                        maxLength={128}
                        autoComplete="new-password"
                      />
                    </label>
                    {admin ? (
                      <>
                        <label>
                          学校
                          <input className="account-input" required name="school" maxLength={160} />
                        </label>
                        <label>
                          工作地址（不填家庭住址）
                          <input className="account-input" required name="address" maxLength={250} />
                        </label>
                        <label>
                          邮箱验证码
                          <input
                            className="account-input"
                            autoComplete="one-time-code"
                            inputMode="numeric"
                            required
                            name="code"
                            pattern="[0-9]{8}"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setSent(false);
                            setMessage('');
                            retry((x) => x + 1);
                          }}
                        >
                          重新申请验证码
                        </button>
                      </>
                    ) : (
                      <details>
                        <summary>选填资料</summary>
                        <label>
                          显示名
                          <input className="account-input" name="displayName" maxLength={80} />
                        </label>
                        <label>
                          单位
                          <input className="account-input" name="organization" maxLength={160} />
                        </label>
                      </details>
                    )}
                  </>
                )}
              </>
            )}
            {sending && <small>下一步需填学校、工作地址和验证码。请勿填写家庭住址。</small>}
            <label>
              <input
                type="checkbox"
                name="consent"
                value="accepted"
                checked={accepted}
                onChange={(e) => accept(e.target.checked)}
                required
              />{' '}
              我已阅读并同意{' '}
              <Link href="/legal" target="_blank">
                使用条款与隐私说明
              </Link>
              ，同意加载 Cloudflare 人机验证。
            </label>
            {siteKey && accepted && (
              <Turnstile
                key={`${action}-${attempt}`}
                siteKey={siteKey}
                options={{ action, responseFieldName: 'challenge', size: 'compact' }}
              />
            )}
            {!siteKey && <small>预览模式：未启用 HTTPS 账号服务，不能实际注册或登录。</small>}
            <button className="account-submit" type="submit">
              {busy ? '处理中…' : sending ? '发送验证码' : register ? '创建账号' : '登录工作台'}
            </button>
          </fieldset>
        </form>
        {message && (
          <p className={error ? 'account-error' : 'account-success'} role={error ? 'alert' : 'status'}>
            {message}
          </p>
        )}
        <button type="button" disabled={busy} onClick={logout}>
          退出当前会话
        </button>
        <p className="account-footer">
          《个人信息保护法》第6、17条：目的明确、最小必要并事先告知。账号问题请联系部署方。
        </p>
      </section>
    </main>
  );
}
