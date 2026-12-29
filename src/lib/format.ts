import type { Specs } from "./types";

export const formatGb = (gb: number) =>
  gb >= 1000 ? `${Number((gb / 1000).toFixed(1))} TB` : gb < 1 ? `${Math.round(gb * 1024)} MB` : `${gb} GB`;

export function specLine(s: Specs): string {
  return [
    s.cpu,
    s.cores && `${s.cores} core${s.cores === 1 ? "" : "s"}`,
    s.ramGb && `${formatGb(s.ramGb)} memory`,
    s.ssdGb && `${formatGb(s.ssdGb)} SSD`,
    s.hddGb && `${formatGb(s.hddGb)} hard drive`,
  ].filter(Boolean).join(", ");
}
