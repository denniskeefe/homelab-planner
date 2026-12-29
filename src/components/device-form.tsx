"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { searchCatalog } from "@/lib/catalog";
import { specLine } from "@/lib/format";
import { decodeSerial } from "@/lib/serial";
import { ARCHES, emptySpecs, KINDS, type Device, type LookupResponse, type Specs } from "@/lib/types";

type Draft = Omit<Device, "id">;
type Status = { type: "idle" | "busy" } | { type: "error" | "done"; text: string } | { type: "choose"; options: Specs[] };

const blank = (name: string, serial: string): Draft => ({
  ...emptySpecs(name), serial, working: true, specSource: "manual", sources: [],
});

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
  const pending = useRef<AbortController | null>(null);
  const info = decodeSerial(serial, model);

  function apply(specs: Specs, extra: Partial<Draft>, text: string) {
    setDraft({ ...blank("", ""), working: draft?.working ?? true, ...specs, ...extra });
    setStatus({ type: "done", text });
  }
  const applyCatalog = (specs: Specs) =>
    apply(specs, { specSource: "catalog" }, "Filled in from the built-in catalog. Memory and drives are often swapped, so check those.");

  async function searchWeb() {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setStatus({ type: "busy" });
    try {
      // The serial number stays in the browser. Only the maker and build year are sent.
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, maker: info.maker, years: info.years }),
        signal: controller.signal,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      const { specs, sources, note, confidence } = body as LookupResponse;
      const lead = confidence === "low" ? "Low confidence, so check every value. " : "";
      apply(specs, { specSource: "web", sources }, `${lead}${note}`);
    } catch (error) {
      if (controller.signal.aborted) return;
      const known = error instanceof Error && !(error instanceof TypeError) && !(error instanceof SyntaxError) && error.message;
      setStatus({ type: "error", text: known || "Couldn't reach the lookup service. Check your connection, or enter the specs by hand." });
    }
  }

  function lookUp(event: FormEvent) {
    event.preventDefault();
    const matches = searchCatalog(model, info.years);
    if (matches.length === 1) applyCatalog(matches[0]);
    else if (matches.length > 1) setStatus({ type: "choose", options: matches });
    else void searchWeb();
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    pending.current?.abort();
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
  const busy = status.type === "busy";

  return (
    <div className="rounded-lg border border-line bg-panel p-4 sm:p-5">
      <h3 className="mb-4 text-lg font-bold">{initial ? "Edit device" : "Add a device"}</h3>
      <form onSubmit={lookUp} className="grid gap-3">
        <Field label="Model">
          <input className="field" required minLength={2} maxLength={100} value={model} autoComplete="off"
            onChange={(e) => setModel(e.target.value)} placeholder="Dell OptiPlex 7050" />
        </Field>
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
          <button className="btn btn-primary" disabled={busy}>{busy ? "Searching the web…" : "Look up specs"}</button>
          {!draft && (
            <button type="button" className="btn" onClick={() => {
              pending.current?.abort();
              setStatus({ type: "idle" });
              setDraft(blank(model, ""));
            }}>Enter by hand</button>
          )}
          {onCancel && !draft && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        </div>
      </form>

      <div aria-live="polite" className="text-sm">
        {busy && <p className="mt-3 text-muted">This can take up to a minute.</p>}
        {status.type === "error" && <p className="mt-3 font-semibold text-danger">{status.text}</p>}
        {status.type === "done" && (
          <p className="mt-3">
            {status.text}{" "}
            {draft?.specSource === "catalog" && (
              <button type="button" className="btn-text" onClick={searchWeb}>Search the web instead</button>
            )}
          </p>
        )}
        {status.type === "choose" && (
          <div className="mt-4 grid gap-2">
            <p className="text-base font-semibold">Which one do you have?</p>
            {status.options.map((option) => (
              <button key={option.name} type="button" onClick={() => applyCatalog(option)}
                className="rounded-md border border-control bg-field p-3 text-left hover:border-ink">
                <span className="block text-base font-semibold">{option.name}</span>
                <span className="text-muted">{specLine(option)}</span>
              </button>
            ))}
            <button type="button" className="btn-text justify-self-start" onClick={searchWeb}>None of these, search the web</button>
          </div>
        )}
      </div>

      {draft && status.type !== "choose" && (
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
          {draft.sources.length > 0 && (
            <div className="text-sm">
              <p className="font-semibold">Pages searched</p>
              <ul className="mt-1 grid gap-1">
                {draft.sources.map((s) => (
                  <li key={s.url} className="truncate">
                    <a className="text-action underline underline-offset-2" href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={busy}>{initial ? "Save changes" : "Add device"}</button>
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
