import { z } from "zod";

export const KINDS = {
  desktop: "Desktop",
  laptop: "Laptop",
  "mini-pc": "Mini PC",
  server: "Server",
  sbc: "Single-board computer",
  nas: "NAS",
  router: "Router",
  switch: "Network switch",
  tablet: "Tablet",
  phone: "Phone",
  storage: "External drive",
  other: "Something else",
} as const;

export type Kind = keyof typeof KINDS;
const kindSchema = z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]);

export const ARCHES = {
  x86_64: "64-bit x86 (Intel/AMD)",
  x86: "32-bit x86",
  arm64: "64-bit ARM",
  armv7: "32-bit ARM",
  other: "Other",
} as const;
export type Arch = keyof typeof ARCHES;
const archSchema = z.enum(Object.keys(ARCHES) as [Arch, ...Arch[]]);

/** Every hardware field is nullable: null means "not known", never "none". */
export const specsSchema = z.object({
  kind: kindSchema,
  name: z.string().describe("Manufacturer and model, e.g. Dell OptiPlex 7050"),
  year: z.number().nullable().describe("Release year"),
  cpu: z.string().nullable().describe("Most common processor for this model"),
  cores: z.number().nullable().describe("Physical CPU cores"),
  arch: archSchema.nullable(),
  ramGb: z.number().nullable().describe("Typical installed memory in GB"),
  maxRamGb: z.number().nullable().describe("Maximum supported memory in GB"),
  ssdGb: z.number().nullable().describe("Typical solid-state or flash storage in GB, 0 if none"),
  hddGb: z.number().nullable().describe("Typical spinning disk storage in GB, 0 if none"),
  ethernetMbps: z.number().nullable().describe("Built-in wired Ethernet speed in Mbps, 0 if none"),
  ethernetPorts: z.number().nullable().describe("Number of built-in wired Ethernet ports"),
  virtualization: z.boolean().nullable().describe("CPU supports VT-x or AMD-V"),
  hwTranscode: z.boolean().nullable().describe("Has hardware H.264 video encoding, e.g. Quick Sync"),
  gpuVramGb: z.number().nullable().describe("Dedicated GPU memory in GB, 0 if none"),
  idleWatts: z.number().nullable().describe("Approximate idle power draw in watts"),
});
export type Specs = z.infer<typeof specsSchema>;

export const deviceSchema = specsSchema.extend({
  id: z.string(),
  serial: z.string(),
  working: z.boolean(),
  specSource: z.enum(["catalog", "web", "manual"]),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
});
export type Device = z.infer<typeof deviceSchema>;

export const lookupRequestSchema = z.object({
  model: z.string().trim().min(2).max(100),
  maker: z.string().max(40).nullable(),
  years: z.array(z.number().int().min(1990).max(2100)).max(4),
});

export type LookupResponse = {
  specs: Specs;
  confidence: "high" | "medium" | "low";
  note: string;
  sources: Device["sources"];
};

export function emptySpecs(name = "", kind: Kind = "desktop"): Specs {
  return {
    kind, name, year: null, cpu: null, cores: null, arch: null, ramGb: null, maxRamGb: null,
    ssdGb: null, hddGb: null, ethernetMbps: null, ethernetPorts: null, virtualization: null,
    hwTranscode: null, gpuVramGb: null, idleWatts: null,
  };
}
