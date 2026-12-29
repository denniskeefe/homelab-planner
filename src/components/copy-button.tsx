"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState("");
  return (
    <button type="button" className="btn" aria-live="polite" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setResult("Copied");
      } catch {
        setResult("Couldn't copy");
      }
      setTimeout(() => setResult(""), 2000);
    }}>{result || label}</button>
  );
}
