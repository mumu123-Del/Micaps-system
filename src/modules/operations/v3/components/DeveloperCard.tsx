"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";

export function DeveloperCard() {
  const [copied, setCopied] = useState<string | null>(null);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <></>
  );
}
