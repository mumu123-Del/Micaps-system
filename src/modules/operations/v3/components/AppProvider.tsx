"use client";

import { afterCommit } from '@/lib/afterCommit';
import React, { createContext, useContext, useEffect, useState } from "react";
import type { Lang } from "@/modules/operations/v3/lib/i18n";
import { useBusinessLanguage, useBusinessLanguageChange } from '../../BusinessLanguage';

interface AppContextValue {
  theme: "dark" | "light";
  toggleTheme: () => void;
  lang: Lang;
  toggleLang: () => void;
  setLang: (l: Lang) => void;
}

const AppContext = createContext<AppContextValue>({
  theme: "dark",
  toggleTheme: () => {},
  lang: "zh",
  toggleLang: () => {},
  setLang: () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const businessLang = useBusinessLanguage();
  const lang = businessLang;
  const setLang = useBusinessLanguageChange();

  useEffect(() => afterCommit(() => {
    try {
      const savedTheme = localStorage.getItem("sp-theme") as "dark" | "light" | null;
      if (savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
    } catch {
      // ignore storage errors
    }
  }), []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    try {
      localStorage.setItem("sp-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("sp-lang", lang);
    } catch {
      // ignore
    }
  }, [lang]);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme: () => setTheme((t) => (t === "dark" ? "light" : "dark")),
        lang,
        toggleLang: () => setLang(lang==='zh'?'en':'zh'),
        setLang,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
