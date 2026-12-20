import Link from 'next/link';
export const dynamic = 'force-dynamic';
export default function Legal() {
  return (
    <main className="micaps-notice">
      <h1>使用条款与个人信息保护说明</h1>
      <p>MICAPS System 4.0 · 项目唯一拥有者：Chengwen。第三方软件、数据和商标权利归各自权利人。</p>
      <h2>谁处理资料，如何联系</h2>
      <p>
        本实例运营者及权利请求联系方式：{process.env.MICAPS_PRIVACY_CONTACT || '本机预览，未配置线上运营者。'}
        。可申请查阅、复制、更正、删除、撤回同意或注销。运营者核实身份后处理，请勿发送密码或验证码。
      </p>
      <h2>账号与验证</h2>
      <p>
        普通用户只需账号、密码，可选填显示名、单位。管理员另需学校、工作地址及联系邮箱（不作为验证码收件人），用于权限核验和责任追溯。不要填写住宅地址。缺少必要信息无法创建相应账号。管理员
        ID、角色、账号索引、密码加盐哈希及加密资料保存在部署机
        PostgreSQL。仅限授权运维按需处理。账号资料在提供服务所需期间保留，注销后由部署方删除或匿名化，依法必须留存的除外。
      </p>
      <p>
        会话使用最长 8 小时的安全 Cookie。限流暂存网络地址和计数。勾选同意后，Cloudflare Turnstile 会处理
        IP、浏览器与设备信号以识别自动请求，可能涉及境外处理。详见{' '}
        <a href="https://www.cloudflare.com/privacypolicy/" rel="noreferrer" target="_blank">
          Cloudflare 隐私政策
        </a>
        。拒绝验证将无法在线登录或注册。管理员邮件服务处理指定邮箱、账号与验证码，验证码 5
        分钟有效。查询天气可能向相应数据提供方发送所选位置与时次。
      </p>
      <h2>使用边界与法律依据（要旨）</h2>
      <p>
        《中华人民共和国个人信息保护法》第6、17、19、44–47条：目的明确、最小必要、事先告知、限期保存并保障个人权利。《中华人民共和国数据安全法》第27条要求建立健全数据安全管理制度。不得绕过授权、批量抓取、干扰服务或披露他人资料。
      </p>
      <p>
        《中华人民共和国气象法》第22条规定公众气象预报和灾害性天气警报统一发布制度。本站模型、检验和草稿仅供分析，不是法定预警；防灾决策请以当地气象主管机构所属气象台站发布的信息为准。
      </p>
      <p>
        <a href="https://flk.npc.gov.cn/" target="_blank" rel="noreferrer">
          国家法律法规数据库（以现行原文为准）
        </a>
      </p>
      <Link href="/account">账号入口</Link> · <Link href="/">返回工作台</Link>
    </main>
  );
}
