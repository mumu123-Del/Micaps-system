import { useEffect, useMemo, useState } from "react";
import { Copy, Check, Download, FileCode2, FileText, Loader2 } from "lucide-react";

type FileKey = "tsld.py" | "README.md";

const FILES: { key: FileKey; label: string; url: string; lang: "py" | "md" }[] = [
  { key: "tsld.py", label: "tsld.py — 求解器实现", url: "/algorithm/tsld.py", lang: "py" },
  { key: "README.md", label: "README.md — 理论与接入", url: "/algorithm/README.md", lang: "md" },
];

function highlightPy(line: string): React.ReactNode[] {
  // lightweight tokenizer: comment / string / keyword / number / decorator / name
  const tokens: React.ReactNode[] = [];
  const re = /(\s+)|(#.*$)|("""[\s\S]*?""")|('[^']*'|"[^"]*")|(@\w+)|(\b(?:import|from|def|class|return|if|elif|else|for|while|in|not|and|or|None|True|False|with|as|try|except|finally|raise|pass|break|continue|lambda|yield|assert|global|nonlocal|del|is)\b)|(\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|((?:def|class)\s+(\w+))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) tokens.push(<span key={key++}>{line.slice(last, m.index)}</span>);
    const cls =
      m[3] !== undefined ? "text-slate-500 italic" :
      m[2] !== undefined ? "text-slate-500 italic" :
      m[4] !== undefined ? "text-amber-300" :
      m[5] !== undefined ? "text-teal-300" :
      m[6] !== undefined ? "text-cyan-300" :
      m[7] !== undefined ? "text-fuchsia-300" :
      "text-slate-200";
    if (m[8] !== undefined) {
      // def/class name: colour keyword + name separately
      tokens.push(<span key={key++} className="text-cyan-300">{m[8].split(/\s+/)[0]}</span>);
      tokens.push(<span key={key++} className="text-amber-200"> {m[8].split(/\s+/)[1]}</span>);
    } else {
      tokens.push(<span key={key++} className={cls}>{m[0]}</span>);
    }
    last = m.index + m[0].length;
  }
  if (last < line.length) tokens.push(<span key={key++}>{line.slice(last)}</span>);
  return tokens;
}

function highlightMd(line: string): React.ReactNode[] {
  if (line.startsWith("# ")) return [<span key="h" className="font-bold text-slate-50">{line}</span>];
  if (line.startsWith("## ")) return [<span key="h" className="font-semibold text-cyan-200">{line}</span>];
  if (line.startsWith("### ")) return [<span key="h" className="font-semibold text-cyan-300">{line}</span>];
  if (line.startsWith("```")) return [<span key="f" className="text-slate-500">{line}</span>];
  if (/^[-*] /.test(line)) return [<span key="b" className="text-slate-300">{line}</span>];
  return [<span key="t" className="text-slate-400">{line}</span>];
}

export default function CodeShowcase() {
  const [active, setActive] = useState<FileKey>("tsld.py");
  const [contents, setContents] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      FILES.map(async (f) => {
        try {
          const r = await fetch(f.url);
          return [f.key, await r.text()] as const;
        } catch {
          return [f.key, `# 无法加载 ${f.url}（请确认已构建并通过静态服务器访问）`] as const;
        }
      })
    ).then((entries) => {
      if (!cancelled) setContents(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const meta = FILES.find((f) => f.key === active)!;
  const code = contents[active];

  const lines = useMemo(() => (code ? code.split("\n") : []), [code]);

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <section id="code" className="border-y border-slate-800 bg-[#070c12]">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mb-10 max-w-3xl">
          <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">05 · IMPLEMENTATION</p>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
            算法源码：拿走就能跑
          </h2>
          <p className="mt-4 leading-relaxed text-slate-400">
            完整的 Python 参考实现已随本站发布在 <span className="font-mono text-cyan-300">public/algorithm/</span>。
            复制或下载后，配合下方的部署指南即可上传至 Micaps-system 仓库。
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/60 px-4 py-3">
            <div className="flex gap-2">
              {FILES.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setActive(f.key)}
                  className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition ${
                    active === f.key
                      ? "bg-cyan-500 font-medium text-slate-950"
                      : "border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                  }`}
                >
                  {f.lang === "py" ? <FileCode2 className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                onClick={copy}
                disabled={!code}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-200 transition hover:border-cyan-500 hover:text-cyan-300 disabled:opacity-50"
              >
                {copied ? <Check className="h-4 w-4 text-teal-400" /> : <Copy className="h-4 w-4" />}
                {copied ? "已复制" : "复制"}
              </button>
              <a
                href={meta.url}
                download={meta.key}
                className="inline-flex items-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-sm font-medium text-slate-950 transition hover:bg-cyan-400"
              >
                <Download className="h-4 w-4" /> 下载 {meta.key}
              </a>
            </div>
          </div>

          <div className="code-scroll max-h-[640px] overflow-auto bg-[#05080c] p-0">
            {!code ? (
              <div className="flex items-center gap-3 px-6 py-10 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-400" /> 正在加载源码…
              </div>
            ) : (
              <pre className="py-4 font-mono text-[13px] leading-6">
                {lines.map((line, i) => (
                  <div key={i} className="flex hover:bg-slate-900/50">
                    <span className="sticky left-0 w-14 shrink-0 select-none pr-4 text-right text-slate-600">
                      {i + 1}
                    </span>
                    <code className="whitespace-pre pr-6">
                      {meta.lang === "py" ? highlightPy(line) : highlightMd(line)}
                    </code>
                  </div>
                ))}
              </pre>
            )}
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-500">
          <span className="text-slate-300">运行方式：</span>
          <span className="font-mono text-slate-400">pip install numpy matplotlib</span> 后执行
          <span className="font-mono text-slate-400"> python tsld.py --steps 2000 --re 500</span>，
          将在终端打印诊断量并保存涡量场图像。
        </p>
      </div>
    </section>
  );
}
