"use client";

import { useMemo, useRef, useState, type RefObject } from "react";
import { searchCatalog } from "@/lib/catalog";
import { specLine } from "@/lib/format";
import { buildPlans, type Plan } from "@/lib/planner";
import { setDevices, useDevices, useHydrated } from "@/lib/store";
import { emptySpecs, KINDS, type Device, type Specs } from "@/lib/types";
import { DeviceForm } from "./device-form";
import { PlanView } from "./plan-view";

const DEFAULT_CENTS = 17;

const STATUS: Record<Plan["status"], string> = {
  ready: "Ready to build",
  close: "Almost there",
  missing: "Needs more devices",
};

function exampleDevices(): Device[] {
  const specs: Specs[] = [
    ...["OptiPlex 7050", "ThinkPad T430", "Raspberry Pi 4", "Netgear R7000"].map((m) => searchCatalog(m)[0]),
    { ...emptySpecs("Old iPad", "tablet"), idleWatts: 3 },
  ];
  return specs.map((s) => ({ ...s, id: crypto.randomUUID(), serial: "", working: true, specSource: "catalog", sources: [] }));
}

/** Brings a panel into view after it updates, if it starts outside the window. */
function reveal(panel: RefObject<HTMLElement | null>) {
  requestAnimationFrame(() => {
    const top = panel.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.75) panel.current?.scrollIntoView({ block: "start" });
  });
}

export function PlannerApp() {
  const formPanel = useRef<HTMLDivElement>(null);
  const planPanel = useRef<HTMLDivElement>(null);
  const devices = useDevices();
  const hydrated = useHydrated();
  const [editing, setEditing] = useState<Device | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [cents, setCents] = useState(DEFAULT_CENTS);
  /** The list as it was before the last removal, so it can be undone. */
  const [undo, setUndo] = useState<{ message: string; devices: Device[] } | null>(null);

  const plans = useMemo(() => buildPlans(devices), [devices]);
  const plan = plans.find((p) => p.scenario.id === selected) ?? plans[0];
  const ready = plans.filter((p) => p.status === "ready").length;

  function closeForm() {
    setEditing(null);
    setFormKey((k) => k + 1);
  }

  function save(device: Device) {
    setDevices((all) => (all.some((d) => d.id === device.id) ? all.map((d) => (d.id === device.id ? device : d)) : [...all, device]));
    setUndo(null);
    closeForm();
  }

  function remove(device: Device) {
    setUndo({ message: `Removed ${device.name}.`, devices });
    setDevices((all) => all.filter((d) => d.id !== device.id));
    if (editing?.id === device.id) closeForm();
  }

  function startOver() {
    setUndo({ message: "Cleared your devices.", devices });
    setDevices(() => []);
    setSelected(null);
    setCents(DEFAULT_CENTS);
    closeForm();
  }

  function restore() {
    if (undo) setDevices(() => undo.devices);
    setUndo(null);
  }

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-6 lg:py-12">
      <header className="mb-8 lg:mb-10">
        <h1 className="max-w-[22ch] text-3xl font-extrabold sm:text-5xl">Your old computers could be a homelab.</h1>
        <p className="mt-3 max-w-[62ch] text-lg text-muted">
          List what&apos;s sitting in the closet. You&apos;ll see what you can build with it, which device does which job, and what it costs to run.
        </p>
      </header>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <section aria-labelledby="devices-heading" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <h2 id="devices-heading" className="text-xl font-bold">
              Your devices{devices.length > 0 && <span className="font-normal text-muted"> ({devices.length})</span>}
            </h2>
            {devices.length > 0 && <button type="button" className="btn-text text-sm" onClick={startOver}>Start over</button>}
          </div>

          {devices.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line bg-panel">
              {devices.map((d) => (
                <li key={d.id} className="px-4 py-3">
                  <p className="font-bold">{d.name}</p>
                  <p className="text-sm text-muted">{specLine(d) || KINDS[d.kind]}</p>
                  {!d.working && <p className="text-sm font-semibold text-danger">Not working, so left out of plans</p>}
                  <div className="mt-1 flex gap-5 text-sm">
                    <button type="button" className="btn-text" aria-label={`Edit ${d.name}`} onClick={() => { setEditing(d); setFormKey((k) => k + 1); reveal(formPanel); }}>Edit</button>
                    <button type="button" className="btn-text" aria-label={`Remove ${d.name}`} onClick={() => remove(d)}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div role="status">
            {undo && (
              <p className="text-sm">
                {undo.message}{" "}
                <button type="button" className="btn-text" onClick={restore}>Undo</button>
              </p>
            )}
          </div>

          <div ref={formPanel} className="scroll-mt-4">
            <DeviceForm key={formKey} initial={editing} onSave={save} onCancel={editing ? closeForm : null} />
          </div>
          <p className="text-sm text-muted">Your list is saved in this browser only.</p>
        </section>

        <section aria-labelledby="plans-heading">
          <h2 id="plans-heading" className="text-xl font-bold">What you can build</h2>
          {!hydrated ? null : devices.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-control p-6 sm:p-10">
              <p className="text-lg font-semibold">Add your first device to see your options.</p>
              <p className="mt-1 max-w-[52ch] text-muted">Laptops, desktops, routers, tablets, phones and external drives all count. Or start with a sample closet of five devices.</p>
              <button type="button" className="btn mt-4" onClick={() => { setDevices(exampleDevices); setUndo(null); }}>Try the sample closet</button>
            </div>
          ) : (
            <>
              <p className="mt-1 text-muted" aria-live="polite">{ready} of {plans.length} ready to build with what you have.</p>
              <ul className="my-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {plans.map((p) => (
                  <li key={p.scenario.id}>
                    <button type="button" aria-pressed={p === plan} onClick={() => { setSelected(p.scenario.id); reveal(planPanel); }}
                      className="h-full w-full rounded-md border border-line bg-panel p-3 text-left hover:border-ink aria-pressed:border-action aria-pressed:outline-2 aria-pressed:outline-action">
                      <span className="block font-bold">{p.scenario.title}</span>
                      <span className="text-sm text-muted">
                        <span className={p.status === "ready" ? "font-semibold text-(--network)" : ""}>{STATUS[p.status]}</span>, {p.scenario.difficulty.toLowerCase()}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div ref={planPanel} className="scroll-mt-4"><PlanView plan={plan} cents={cents} onCents={setCents} /></div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
