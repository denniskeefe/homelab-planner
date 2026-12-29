import { ARCHES, emptySpecs, KINDS, type Arch, type Kind, type Specs } from "./types";

export type PastedSpecs = Partial<Specs> & { modelId?: string };

const RAM_SIZES = [0.25, 0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 18, 20, 24, 32, 36, 40, 48, 64, 96, 128, 192, 256, 384, 512, 768, 1024];
const NUMBERS = [
  "year", "cores", "ramGb", "maxRamGb", "ssdGb", "hddGb", "ethernetMbps", "ethernetPorts", "gpuVramGb", "idleWatts",
] as const satisfies (keyof Specs)[];
const BOOLEANS = ["virtualization", "hwTranscode"] as const satisfies (keyof Specs)[];

function toArch(value: unknown): Arch | null {
  const v = String(value ?? "").trim().toLowerCase();
  if (v in ARCHES) return v as Arch;
  if (v === "aarch64") return "arm64";
  if (/^(amd64|x64)$/.test(v)) return "x86_64";
  if (/^i[3-6]86$/.test(v)) return "x86";
  return /^armv[67]/.test(v) ? "armv7" : null;
}

/** SMBIOS chassis codes. */
function toKind(chassis: number): Kind | null {
  if ([8, 9, 10, 14, 31, 32].includes(chassis)) return "laptop";
  if ([17, 23, 28].includes(chassis)) return "server";
  if (chassis === 30) return "tablet";
  if (chassis === 35) return "mini-pc";
  return [3, 4, 5, 6, 7, 13, 15, 16, 24].includes(chassis) ? "desktop" : null;
}

const cleanText = (value: string) => value.replace(/\((R|TM)\)/gi, "").replace(/\s+/g, " ").trim().slice(0, 100);

/** Reads the key=value lines printed by the commands in device-commands.ts. */
function parseCommandOutput(text: string): PastedSpecs | null {
  const values = new Map<string, string>();
  const disks: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z]+)=(.*)$/.exec(line);
    // A pasted command echoes lines such as `echo "cores=$(...)"`, which never match or contain $.
    if (!match || match[2].includes("$(")) continue;
    if (match[1] === "disk") disks.push(match[2].trim());
    else values.set(match[1], match[2].trim());
  }
  if (!values.has("ramBytes") && !values.has("cores")) return null;

  const out: PastedSpecs = {};
  const name = cleanText(values.get("name") ?? "").replace(/^Dell Inc\.?/i, "Dell").replace(/^(Hewlett-Packard|HP) (HP )?/i, "HP ").replace(/^LENOVO/, "Lenovo");
  if (name && !/to be filled|system product name|default string/i.test(name)) out.name = name;
  if (values.get("modelId")) out.modelId = values.get("modelId");
  const cpu = cleanText(values.get("cpu") ?? "");
  if (cpu) out.cpu = cpu;
  const cores = Number(values.get("cores"));
  if (cores > 0) out.cores = cores;
  const arch = toArch(values.get("arch"));
  if (arch) out.arch = arch;
  // Firmware and graphics reserve some memory, so round up to the size that was installed.
  const ram = Number(values.get("ramBytes")) / 1024 ** 3;
  if (ram > 0) out.ramGb = RAM_SIZES.find((size) => size >= ram * 0.99) ?? Math.round(ram);
  if (values.get("virtualization") === "true") out.virtualization = true;
  if (/^\d+$/.test(values.get("ethernetPorts") ?? "")) {
    out.ethernetPorts = Number(values.get("ethernetPorts"));
    if (out.ethernetPorts === 0) out.ethernetMbps = 0;
  }
  const kind = /book/i.test(name) ? "laptop" : /mac ?mini/i.test(name) ? "mini-pc" : /raspberry|orange pi|odroid/i.test(name) ? "sbc" : toKind(Number(values.get("chassis")));
  if (kind) out.kind = kind;

  if (disks.length) {
    out.ssdGb = 0;
    out.hddGb = 0;
    for (const disk of disks) {
      const [type, bytes] = disk.split(/\s+/);
      const gb = Math.round(Number(bytes) / 1e9);
      if (!(gb > 0)) continue;
      if (/^SSD$/i.test(type)) out.ssdGb += gb;
      else out.hddGb += gb;
    }
  }
  return out;
}

/** Reads the JSON object from a chatbot reply, with or without surrounding text. */
function parseChatReply(text: string): PastedSpecs | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1).replace(/[\u201c\u201d]/g, '"').replace(/,\s*}/g, "}"));
  } catch {
    return null;
  }

  const out: PastedSpecs = {};
  for (const key of ["name", "cpu"] as const) {
    if (typeof raw[key] === "string" && raw[key].trim()) out[key] = cleanText(raw[key]);
  }
  for (const key of NUMBERS) {
    const value = typeof raw[key] === "string" ? Number.parseFloat(raw[key]) : raw[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value;
  }
  for (const key of BOOLEANS) {
    if (typeof raw[key] === "boolean") out[key] = raw[key];
  }
  if (typeof raw.kind === "string" && raw.kind in KINDS) out.kind = raw.kind as Kind;
  const arch = toArch(raw.arch);
  if (arch) out.arch = arch;
  return Object.keys(out).length ? out : null;
}

export const parseSpecs = (text: string): PastedSpecs | null => parseCommandOutput(text) ?? parseChatReply(text);

export function chatPrompt(model: string, maker: string | null, years: number[]): string {
  const template = Object.fromEntries(Object.keys(emptySpecs()).map((key) => [key, null]));
  return `Look up the hardware specs of this device: ${model.trim()}${maker ? ` (made by ${maker})` : ""}${years.length ? `, built around ${years.join(" or ")}` : ""}.
Search the web if you can. If it was sold in several versions, use one common version.

Reply with only this JSON object, filled in. Use null for anything you can't confirm. Don't guess.

${JSON.stringify(template, null, 2)}

What the fields mean:
- kind: one of ${Object.keys(KINDS).join(", ")}
- name: manufacturer and model
- year: release year
- cpu: processor name, and cores: number of physical cores
- arch: one of ${Object.keys(ARCHES).join(", ")}
- ramGb and maxRamGb: usual and maximum memory in GB
- ssdGb and hddGb: usual solid-state and hard drive storage in GB, 0 if none
- ethernetMbps and ethernetPorts: built-in wired network speed and port count, 0 if none
- virtualization: true or false, whether the processor supports VT-x or AMD-V
- hwTranscode: true or false, whether it has hardware H.264 video encoding
- gpuVramGb: dedicated graphics memory in GB, 0 if none
- idleWatts: approximate idle power use in watts`;
}
