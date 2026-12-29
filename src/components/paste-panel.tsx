"use client";

import { useState } from "react";
import { COMMANDS, type System } from "@/lib/device-commands";
import { chatPrompt, parseSpecs, type PastedSpecs } from "@/lib/paste";
import { CopyButton } from "./copy-button";

type Props = {
  mode: "device" | "chat";
  model: string;
  maker: string | null;
  years: number[];
  onSpecs: (specs: PastedSpecs) => void;
  onClose: () => void;
};

export function PastePanel({ mode, model, maker, years, onSpecs, onClose }: Props) {
  const [system, setSystem] = useState<System>("windows");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const device = mode === "device";
  const command = COMMANDS[system];
  const content = device ? command.script : chatPrompt(model, maker, years);

  function use() {
    const specs = parseSpecs(text);
    if (specs) onSpecs(specs);
    else if (!text.trim()) setError(device ? "Paste the output first." : "Paste the reply first.");
    else setError(device
      ? "That doesn't look like the command's output. Copy everything it printed, starting at \u201cname=\u201d."
      : "Couldn't find the specs in that reply. Copy the whole reply, including the { and } around it.");
  }

  return (
    <section className="mt-5 grid gap-3 border-t border-line pt-5" aria-label={device ? "Read specs from the device" : "Ask your own AI"}>
      <h4 className="text-base font-bold">{device ? "Read it from the device" : "Ask your own AI"}</h4>
      {device ? (
        <>
          <p className="text-sm text-muted">Do this on the old computer itself. The commands only read specs. They change nothing and don&apos;t print your serial number.</p>
          <fieldset className="flex flex-wrap gap-x-5">
            <legend className="mb-1 text-sm font-semibold">What does it run?</legend>
            {(Object.keys(COMMANDS) as System[]).map((key) => (
              <label key={key} className="flex min-h-11 items-center gap-2">
                <input type="radio" name="system" className="size-5 accent-action" checked={system === key} onChange={() => setSystem(key)} />
                {COMMANDS[key].label}
              </label>
            ))}
          </fieldset>
          <p className="text-sm">{command.open} Then paste this in and press Enter.</p>
        </>
      ) : (
        <p className="text-sm">Copy this question into ChatGPT, Claude, Gemini or any other chatbot. Your serial number isn&apos;t in it.</p>
      )}
      <pre tabIndex={0} aria-label={device ? "Command" : "Question"} className="max-h-40 overflow-auto rounded-md border border-line bg-field p-3 font-mono text-xs whitespace-pre">{content}</pre>
      <div><CopyButton key={content} text={content} label={device ? "Copy command" : "Copy question"} /></div>
      <label className="grid gap-1 text-sm font-semibold">
        {device ? "Paste what it printed" : "Paste the reply"}
        <textarea className="field min-h-28 py-2 font-mono text-sm" value={text} spellCheck={false}
          onChange={(e) => { setText(e.target.value); setError(""); }} />
      </label>
      <p role="alert" className="text-sm font-semibold text-danger empty:hidden">{error}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={use}>Fill in specs</button>
        <button type="button" className="btn" onClick={onClose}>Close</button>
      </div>
    </section>
  );
}
