import { useSyncExternalStore } from "react";
import { z } from "zod";
import { deviceSchema, type Device } from "./types";

const KEY = "homelab-planner:devices";
const EMPTY: Device[] = [];
const listeners = new Set<() => void>();
let current: Device[] | null = null;

function read(): Device[] {
  if (current) return current;
  try {
    const parsed = z.array(deviceSchema).safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    current = parsed.success ? parsed.data : [];
  } catch {
    current = [];
  }
  return current;
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) {
      current = null;
      listener();
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function setDevices(update: (devices: Device[]) => Device[]) {
  current = update(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked. The list still works until the tab closes.
  }
  listeners.forEach((notify) => notify());
}

/** Device list saved in this browser only. */
export const useDevices = () => useSyncExternalStore(subscribe, read, () => EMPTY);

const noop = () => () => {};
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);
