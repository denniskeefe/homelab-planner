"use client";

import { useState, type CSSProperties } from "react";
import { idleWatts, planToMarkdown, yearlyCost, type Family, type Plan } from "@/lib/planner";

const port = (family: Family) => ({ "--port": `var(--${family})` }) as CSSProperties;
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function PlanView({ plan, cents, onCents }: { plan: Plan; cents: number; onCents: (cents: number) => void }) {
  const { scenario, assignments, gaps } = plan;
  const needed = gaps.filter((g) => g.role.required);
  const optional = gaps.filter((g) => !g.role.required);

  return (
    <article className="rounded-lg border border-line bg-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-2xl font-bold">{scenario.title}</h3>
          <p className="mt-1 max-w-[60ch] text-muted">{scenario.pitch}</p>
        </div>
        <CopyButton key={scenario.id} text={planToMarkdown(plan)} />
      </div>

      {needed.length > 0 && (
        <section className="mt-6">
          <h4 className="font-bold">What&apos;s missing</h4>
          <ul className="mt-2 grid gap-2">
            {needed.map(({ role, closest }) => (
              <li key={role.id} className="rounded-md border border-dashed border-control p-3">
                <p className="font-semibold">{role.title}</p>
                {closest ? (
                  <>
                    <p className="text-sm text-muted">Closest match: {closest.device.name}</p>
                    <ul className="mt-1 text-sm">{closest.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
                  </>
                ) : (
                  <p className="text-sm text-muted">None of your available devices can do this job.</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {assignments.length > 0 && (
        <section className="mt-6">
          <h4 className="font-bold">Who does what</h4>
          <ul className="mt-2 grid gap-1 rounded-md border-x-8 border-control bg-case p-1">
            {assignments.map(({ role, device, cautions }) => (
              <li key={device.id} style={port(role.family)}
                className="grid gap-x-5 gap-y-1 rounded-sm border-l-8 border-(--port) bg-panel p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <div>
                  <p className="font-bold">{device.name}</p>
                  <p className="text-sm font-semibold text-(--port)">{role.title}</p>
                </div>
                <div className="text-sm">
                  <p>{role.does}</p>
                  {role.software !== "None" && <p className="text-muted">Software: {role.software}</p>}
                  {cautions.length > 0 && (
                    <details className="mt-1">
                      <summary className="min-h-8 py-1 font-semibold">Before you start ({cautions.length})</summary>
                      <ul className="list-disc pl-5">{cautions.map((c) => <li key={c}>{c}</li>)}</ul>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {assignments.length > 0 && (
        <section className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-3 border-y border-line py-4">
          <div>
            <p className="text-sm text-muted">Estimated idle power</p>
            <p className="text-xl font-bold tabular-nums">{Math.round(plan.watts)} W</p>
          </div>
          <div>
            <p className="text-sm text-muted">Running all year</p>
            <p className="text-xl font-bold tabular-nums">{money.format(yearlyCost(plan.watts, cents))}</p>
          </div>
          <label className="grid gap-1 text-sm text-muted">
            Your rate (¢ per kWh)
            <input className="field max-w-32" type="number" min="0" max="200" step="any" value={cents || ""} onChange={(e) => onCents(Math.max(0, Number(e.target.value)))} />
          </label>
          {assignments.some((a) => idleWatts(a.device) >= 80) && (
            <p className="basis-full text-sm">
              Most of this comes from {assignments.reduce((a, b) => (idleWatts(b.device) > idleWatts(a.device) ? b : a)).device.name}. Consider running it only when you need it.
            </p>
          )}
        </section>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-[3fr_2fr]">
        <section>
          <h4 className="font-bold">How to build it</h4>
          <ol className="mt-2 grid list-decimal gap-2 pl-5">{scenario.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </section>
        <div className="grid content-start gap-6">
          <section>
            <h4 className="font-bold">You may also need</h4>
            <ul className="mt-2 grid list-disc gap-1 pl-5">{scenario.extras.map((e) => <li key={e}>{e}</li>)}</ul>
          </section>
          {optional.length > 0 && (
            <section>
              <h4 className="font-bold">Optional jobs still open</h4>
              <ul className="mt-2 grid list-disc gap-1 pl-5">{optional.map((g) => <li key={g.role.id}>{g.role.title}</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </article>
  );
}

function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy plan");
  return (
    <button type="button" className="btn" aria-live="polite" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setLabel("Copied");
      } catch {
        setLabel("Couldn't copy");
      }
      setTimeout(() => setLabel("Copy plan"), 2000);
    }}>{label}</button>
  );
}
