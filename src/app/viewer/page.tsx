import Link from 'next/link';
export default function Viewer() {
  return (
    <main className="micaps-notice">
      <h1>普通用户 · 天气查看中心</h1>
      <p>已开放气象资料浏览与剖面检验。内部档案、业务保存、管理员操作不对查看账号开放。</p>
      <h2>
        <Link href="/">地图与探空检验 →</Link>
      </h2>
      <p>在地图选点，打开垂直剖面，按时间和等压层比对预报与观测。</p>
      <h2>
        <Link href="/cloud-radar">云量与雷达监测 →</Link>
      </h2>
      <p>对照有效时次和资料来源；图层缺测不表示没有天气现象。</p>
      <h2>
        <Link href="/idv">三维资料浏览 →</Link>
      </h2>
      <p>仅开放允许的远程目录与数据。原生应用和本地文件服务独立部署。</p>
      <p>依据《气象法》第22条，分析结果不代替官方预报预警。</p>
      <Link href="/legal">法律条款与隐私</Link> · <Link href="/account">账号与退出</Link>
    </main>
  );
}
