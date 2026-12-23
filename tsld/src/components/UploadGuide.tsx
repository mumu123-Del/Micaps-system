import { GitBranch, FolderPlus, FilePlus2, Terminal, ShieldAlert, CheckCircle2, CloudUpload, Wrench } from "lucide-react";

const steps = [
  {
    icon: GitBranch,
    title: "获取 TSLD 分支",
    code: "git clone https://github.com/mumu123-Del/Micaps-system.git\ncd Micaps-system\ngit fetch origin feature/tsld-turbulence\ngit switch feature/tsld-turbulence",
    note: "TSLD 以独立分支 + Pull Request 的形式提交，合并前不影响 main 与现有部署。",
  },
  {
    icon: FolderPlus,
    title: "目录结构",
    code: "scripts/tsld/tsld.py     # Python 参考求解器\nscripts/tsld/README.md   # 理论、实测结果与接入说明\ntsld/                    # 本交互式实验室（React + Vite）",
    note: "Python 模块与 scripts/meteo_bridge.py 同级；网页实验室自成一体，根 tsconfig 与 eslint 已排除 tsld/，不影响现有 Next.js 工程。",
  },
  {
    icon: Terminal,
    title: "运行 Python 求解器",
    code: "pip install numpy matplotlib\npython scripts/tsld/tsld.py --steps 4000",
    note: "终端打印诊断量（含质量漂移与时间平均谱斜率），并保存涡量场图像。",
  },
  {
    icon: FilePlus2,
    title: "本地启动实验室",
    code: "cd tsld\nnpm install\nnpm run dev      # 开发预览\nnpm run build    # 生成 dist/（单文件 index.html）",
    note: "需要 Node.js 18+；dist/ 可交给任意静态服务器托管（如 npx vite preview）。",
  },
  {
    icon: CloudUpload,
    title: "审阅并合并",
    code: "# GitHub → Pull requests\n# feature/tsld-turbulence → main\n# 等待 Actions 回归通过后合并",
    note: "如需改动，直接在该分支上继续提交即可。",
  },
];

export default function UploadGuide() {
  return (
    <section id="deploy" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-3xl">
        <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">06 · DEPLOY TO MICAPS-SYSTEM</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
          把 TSLD 并入你的仓库
        </h2>
        <p className="mt-4 leading-relaxed text-slate-400">
          算法源码已备妥。以下五步即可将其作为独立模块
          <span className="font-mono text-cyan-300"> scripts/tsld/</span> 并入 Micaps-system，
          后续可与风场湍流参数化、阵风与晴空湍流图层打通。
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {steps.map((s, i) => (
          <article key={s.title} className="panel flex flex-col rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/50">
                <s.icon className="h-5 w-5 text-cyan-300" />
              </div>
              <div>
                <p className="font-mono text-[11px] tracking-widest text-cyan-400">STEP {i + 1}</p>
                <h3 className="font-semibold text-slate-100">{s.title}</h3>
              </div>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-800 bg-black/50 px-4 py-3 font-mono text-[13px] leading-6 text-teal-200">
              {s.code}
            </pre>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">{s.note}</p>
          </article>
        ))}

        <article className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6">
          <div className="flex items-center gap-2 text-amber-300">
            <ShieldAlert className="h-5 w-5" />
            <h3 className="font-semibold">安全提醒：令牌与密钥的正确用法</h3>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-amber-100/85">
            GitHub Personal Access Token 等同于账号密码：
            <span className="font-semibold text-amber-200">任何持有者都能以你的身份读写仓库</span>。
            切勿把令牌明文粘贴到聊天、Issue、代码或提交记录中；一旦暴露，请立即在 GitHub →
            Settings → Developer settings → Personal access tokens 中
            <span className="font-semibold text-amber-200">撤销（Revoke）</span>并重新生成，
            新令牌只授予目标仓库所需的最小权限，并设置到期时间。
          </p>
          <ul className="mt-4 space-y-2 text-sm text-amber-100/75">
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />推送前用 `git status` 确认未混入 .env 等敏感文件。</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />令牌只通过环境变量或 Git Credential Helper 注入，不写进脚本。</li>
            <li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-400" />若令牌曾被推送进历史，用 `git filter-repo` 清理并重新生成。</li>
          </ul>
        </article>

        <article className="panel rounded-2xl p-6">
          <div className="flex items-center gap-2 text-slate-100">
            <Wrench className="h-5 w-5 text-cyan-400" />
            <h3 className="font-semibold">后续集成方向</h3>
          </div>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-400">
            <li className="flex gap-2"><span className="text-cyan-400">▸</span><span><b className="text-slate-200">风场湍流参数化：</b>以格点 U/V 为初值，TSLD 子循环输出 u′ 与 ε，驱动阵风层。</span></li>
            <li className="flex gap-2"><span className="text-cyan-400">▸</span><span><b className="text-slate-200">晴空湍流图层：</b>用锁相指数 L 标定对流层高空湍流强度，补齐未接源清单中的该项。</span></li>
            <li className="flex gap-2"><span className="text-cyan-400">▸</span><span><b className="text-slate-200">台风边界层：</b>在 /typhoon 模块中接入强迫带调制，刻画近地层湍流脉动。</span></li>
            <li className="flex gap-2"><span className="text-cyan-400">▸</span><span><b className="text-slate-200">三维扩展：</b>将 D2Q9 推广为 D3Q19，并加入垂直方向的谱格耦合。</span></li>
          </ul>
        </article>
      </div>
    </section>
  );
}
