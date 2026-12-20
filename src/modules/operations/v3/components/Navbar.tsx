"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Moon, Sun, X, Languages } from "lucide-react";
import { NAV_ITEMS } from "@/modules/operations/v3/lib/i18n";
import { useApp } from "./AppProvider";
import { cn } from "@/modules/operations/v3/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const { theme, toggleTheme, lang, toggleLang } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/85 backdrop-blur-xl no-print">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 group">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-500/25">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 7h16" />
              <path d="M6 11h12" />
              <path d="M9 15h7" />
              <path d="M11 19h3" />
            </svg>
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-sm font-bold tracking-tight whitespace-nowrap"><BusinessText text="StormPulse" /><span className="text-sky-400"><BusinessText text="风暴智算" /></span>
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)] whitespace-nowrap hidden sm:block"><BusinessText text="ANVILCAST · PANDITA · STORM AI" /></span>
          </span>
        </Link>

        <nav className="hidden lg:flex items-center gap-0.5 min-w-0">
          {NAV_ITEMS.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "px-2.5 py-1.5 rounded-md text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors",
                  active
                    ? "bg-sky-500/15 text-sky-400"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                )}
              >
                {lang === "zh" ? item.zh : item.en}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
            title="Switch Language / 切换语言"
          >
            <Languages className="h-3.5 w-3.5" />
            <BusinessText text={lang === "zh" ? "EN" : "中"} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            aria-label="Toggle menu"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                    active
                      ? "bg-sky-500/15 text-sky-400"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  )}
                >
                  {lang === "zh" ? item.zh : item.en}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
