"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { MODEL_NAMES, searchCatalog } from "@/lib/catalog";
import { specLine } from "@/lib/format";
import type { PastedSpecs } from "@/lib/paste";
import { decodeSerial } from "@/lib/serial";
import { ARCHES, emptySpecs, KINDS, type Device, type Specs } from "@/lib/types";
import { PastePanel } from "./paste-panel";

type Draft = Omit<Device, "id">;
type Status = { type: "idle" | "missing" } | { type: "done"; text: string } | { type: "choose"; options: Specs[] };

const blank = (name: string): Draft => ({ ...emptySpecs(name), serial: "", working: true, specSource: "manual" });

type NumericKey = { [K in keyof Specs]: Specs[K] extends number | null ? K : never }[keyof Specs];

export function DeviceForm({ initial, onSave, onCancel }: {
  initial: Device | null;
  onSave: (device: Device) => void;
  onCancel: (() => void) | null;
}) {
  const [model, setModel] = useState(initial?.name ?? "");
  const [serial, setSerial] = useState(initial?.serial ?? "");
  const [draft, setDraft] = useState<Draft | null>(initial);
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [paste, setPaste] = useState<"device" | "chat" | null>(null);
  const info = decodeSerial(serial, model);
  const hasModel = model.trim().length >= 2;

  function applyCatalog(specs: Specs) {
    setDraft({ ...blank(""), working: draft?.working ?? true, ...specs, specSource: "catalog" });
    setStatus({ type: "done", text: "Filled in with a common version of this model. Memory and drives are often swapped, so check those." });
    setPaste(null);
  }

  function applyPasted({ modelId, ...pasted }: PastedSpecs) {
    const specSource = paste === "device" ? "device" : "chat";
    // The catalog fills gaps the paste can't cover, such as maximum memory and idle power.
    const found = [modelId, pasted.name, model].filter((t) => t).map((t) => searchCatalog(t!)).find((r) => r.exact);
    const base = draft ?? { ...blank(model.trim()), ...found?.matches[0] };
    const name = base.name || pasted.name || "";
    setDraft({ ...base, ...pasted, name, specSource });
    if (!model.trim()) setModel(name);
    setStatus({
      type: "done",
      text: specSource === "device"
        ? "Filled in from the device itself."
        : "Filled in from the chatbot's reply. Chatbots make mistakes, so check each value.",
    });
    setPaste(null);
  }

  function lookUp(event: FormEvent) {
    event.preventDefault();
    const { matches, exact } = searchCatalog(model, info.years);
    if (exact) applyCatalog(matches[0]);
    else setStatus(matches.length ? { type: "choose", options: matches } : { type: "missing" });
  }

  function enterByHand() {
    setPaste(null);
    setStatus({ type: "idle" });
    setDraft(blank(model.trim()));
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    onSave({ ...draft, name: draft.name.trim(), serial: serial.trim(), id: initial?.id ?? crypto.randomUUID() });
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => d && { ...d, [key]: value });
  const number = (key: NumericKey, label: string, step = "1") => (
    <Field label={label}>
      <input
        className="field" type="number" min="0" step={step} inputMode="decimal" placeholder="Not sure"
        value={draft?.[key] ?? ""}
        onChange={(e) => set(key, e.target.value === "" ? null : Number(e.target.value))}
      />
    </Field>
  );
  const yesNo = (key: "virtualization" | "hwTranscode", label: string) => (
    <Field label={label}>
      <select
        className="field" value={String(draft?.[key] ?? "")}
        onChange={(e) => set(key, e.target.value === "" ? null : e.target.value === "true")}
      >
        <option value="">Not sure</option><option value="true">Yes</option><option value="false">No</option>
      </select>
    </Field>
  );

  return (
    <div className="rounded-lg border border-line bg-panel p-4 sm:p-5">
      <h3 className="mb-4 text-lg font-bold">{initial ? "Edit device" : "Add a device"}</h3>
      <form onSubmit={lookUp} className="grid gap-3">
        <Field label="Model">
          <input className="field" required minLength={2} maxLength={100} value={model} autoComplete="off" list="known-models"
            onChange={(e) => setModel(e.target.value)} placeholder="Dell OptiPlex 7050" />
        </Field>
        <datalist id="known-models">{MODEL_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
        <Field label="Serial number (optional)">
          <input className="field font-mono" maxLength={40} value={serial} autoComplete="off" spellCheck={false}
            onChange={(e) => setSerial(e.target.value)} aria-describedby="serial-help" />
        </Field>
        <p id="serial-help" className="text-sm text-muted">
          {info.message || "Used to work out the build year. It never leaves this browser."}
          {info.link && (
            <> <a className="font-semibold text-action underline underline-offset-2" href={info.link.url} target="_blank" rel="noreferrer">{info.link.label}</a></>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary">Look up specs</button>
          {onCancel && !draft && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        </div>
      </form>

      <div aria-live="polite" className="text-sm">
        {status.type === "done" && <p className="mt-3">{status.text}</p>}
        {status.type === "missing" && <p className="mt-3 font-semibold">That model isn&apos;t in the catalog. Pick another way to fill in its specs.</p>}
        {status.type === "choose" && (
          <div className="mt-4 grid gap-2">
            <p className="text-base font-semibold">{status.options.length > 1 ? "Which one do you have?" : "Is it this one?"}</p>
            {status.options.map((option) => (
              <button key={option.name} type="button" onClick={() => applyCatalog(option)}
                className="rounded-md border border-control bg-field p-3 text-left hover:border-ink">
                <span className="block text-base font-semibold">{option.name}</span>
                <span className="text-muted">{specLine(option)}</span>
              </button>
            ))}
            <button type="button" className="btn-text justify-self-start" onClick={() => setStatus({ type: "missing" })}>None of these</button>
          </div>
        )}
      </div>

      {!paste && status.type !== "choose" && (
        <div className="mt-3 grid justify-items-start text-sm">
          <button type="button" className="btn-text" onClick={() => setPaste("device")}>Read it from the device (most accurate)</button>
          <button type="button" className="btn-text disabled:opacity-55" disabled={!hasModel} onClick={() => setPaste("chat")}>Ask your own AI{hasModel ? "" : " (enter a model first)"}</button>
          {!draft && <button type="button" className="btn-text" onClick={enterByHand}>Enter specs by hand</button>}
        </div>
      )}
      {paste && (
        <PastePanel key={paste} mode={paste} model={model} maker={info.maker} years={info.years} onSpecs={applyPasted} onClose={() => setPaste(null)} />
      )}

      {draft && !paste && status.type !== "choose" && (
        <form onSubmit={save} className="mt-5 grid gap-3 border-t border-line pt-5">
          <Field label="Name">
            <input className="field" required maxLength={100} value={draft.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Type">
            <select className="field" value={draft.kind} onChange={(e) => set("kind", e.target.value as Draft["kind"])}>
              {Object.entries(KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <Field label="Processor">
            <input className="field" maxLength={100} placeholder="Not sure" value={draft.cpu ?? ""} onChange={(e) => set("cpu", e.target.value || null)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {number("ramGb", "Memory (GB)", "any")}
            {number("cores", "CPU cores")}
            {number("ssdGb", "SSD or flash (GB)", "any")}
            {number("hddGb", "Hard drive (GB)", "any")}
          </div>
          <details>
            <summary className="min-h-11 py-2.5 font-semibold text-action">More specs</summary>
            <div className="mt-1 grid gap-3">
              <Field label="Processor type">
                <select className="field" value={draft.arch ?? ""} onChange={(e) => set("arch", (e.target.value || null) as Draft["arch"])}>
                  <option value="">Not sure</option>
                  {Object.entries(ARCHES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </Field>
              <div className="grid grid-cols-2 items-end gap-3">
                {number("year", "Release year")}
                {number("maxRamGb", "Max memory (GB)", "any")}
                {number("ethernetMbps", "Ethernet (Mbps)", "any")}
                {number("ethernetPorts", "Ethernet ports")}
                {number("gpuVramGb", "GPU memory (GB)", "any")}
                {number("idleWatts", "Idle power (watts)", "any")}
                {yesNo("virtualization", "Virtualization")}
                {yesNo("hwTranscode", "Video encoding")}
              </div>
            </div>
          </details>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-action" checked={draft.working} onChange={(e) => set("working", e.target.checked)} />
            It powers on and works
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary">{initial ? "Save changes" : "Add device"}</button>
            {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
          </div>
        </form>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm font-semibold">{label}{children}</label>;
}
