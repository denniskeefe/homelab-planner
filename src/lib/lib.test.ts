import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { CATALOG, searchCatalog } from "./catalog";
import { COMMANDS } from "./device-commands";
import { parseSpecs } from "./paste";
import { buildPlan, buildPlans, SCENARIOS, yearlyCost } from "./planner";
import { decodeSerial } from "./serial";
import { emptySpecs, specsSchema, type Device, type Specs } from "./types";

let n = 0;
const device = (specs: Partial<Specs>, working = true): Device => ({
  ...emptySpecs("Test"), id: String(n++), serial: "", working, specSource: "manual", ...specs,
});
const fromCatalog = (model: string) => device(searchCatalog(model).matches[0]);
const plan = (id: string, devices: Device[]) => buildPlan(SCENARIOS.find((s) => s.id === id)!, devices);

const names = (model: string, years?: number[]) => searchCatalog(model, years).matches.map((s) => s.name);

describe("catalog", () => {
  it("matches whole words only", () => {
    expect(names("Lenovo ThinkPad T480")).toEqual(["Lenovo ThinkPad T480"]);
    expect(names("ThinkPad T480x")).toEqual([]);
    expect(searchCatalog("t480").exact).toBe(true);
  });
  it("returns every candidate for an ambiguous model and narrows by build year", () => {
    expect(names("Mac mini").length).toBeGreaterThan(2);
    expect(searchCatalog("Mac mini", [2013]).matches.map((s) => s.year)).toEqual([2012]);
  });
  it("rejects a different year, size or chip", () => {
    expect(names("MacBook Pro 2005")).toEqual([]);
    expect(names("Mac mini M2")).toEqual([]);
    expect(names("Mac mini M1")).toHaveLength(1);
    expect(names("MacBook Pro 15 2015")).toEqual(["Apple MacBook Pro 15-inch (Mid 2015)"]);
  });
  it("suggests entries when only part of a name is typed", () => {
    const result = searchCatalog("EliteDesk");
    expect(result.exact).toBe(false);
    expect(result.matches.length).toBeGreaterThan(1);
    expect(names("ds920")).toEqual(["Synology DS920+"]);
    expect(names("NUC").length).toBeGreaterThan(1);
  });
  it("asks for confirmation when an unknown variant code is left over", () => {
    expect(searchCatalog("OptiPlex 7050 xk92b").exact).toBe(false);
    expect(searchCatalog("OptiPlex 7050 i5 16GB").exact).toBe(true);
  });
  it("matches plus-sign model names", () => {
    expect(names("Synology DS218+")).toEqual(["Synology DS218+"]);
  });
  it("finds every entry by its own name", () => {
    for (const { specs } of CATALOG) expect(names(specs.name), specs.name).toContain(specs.name);
  });
  it("holds plausible values", () => {
    for (const { specs } of CATALOG) {
      expect(specsSchema.safeParse(specs).success, specs.name).toBe(true);
      expect(specs.maxRamGb ?? Infinity, `${specs.name} memory`).toBeGreaterThanOrEqual(specs.ramGb ?? 0);
      expect(specs.year ?? 2010, `${specs.name} year`).toBeGreaterThan(2000);
      expect(specs.cores ?? 1, `${specs.name} cores`).toBeLessThanOrEqual(64);
    }
  });
});

describe("pasted specs", () => {
  it("reads command output, even with the command and prompts around it", () => {
    const specs = parseSpecs(`echo "cores=$(sysctl -n hw.physicalcpu)"\nPS C:\\> x\r\nname=Dell Inc. OptiPlex 7050\r\ncpu=Intel(R) Core(TM) i5-7500 CPU @ 3.40GHz\r\ncores=4\r\narch=x86_64\r\nramBytes=17042485248\r\nchassis=3\r\nethernetPorts=1\r\ndisk=SSD 256060514304\r\ndisk=HDD 1000204886016`);
    expect(specs).toEqual({
      name: "Dell OptiPlex 7050", cpu: "Intel Core i5-7500 CPU @ 3.40GHz", cores: 4, arch: "x86_64", ramGb: 16,
      ethernetPorts: 1, kind: "desktop", ssdGb: 256, hddGb: 1000,
    });
  });
  it("treats no Ethernet port as zero speed", () => {
    expect(parseSpecs("cores=2\nethernetPorts=0")).toMatchObject({ ethernetPorts: 0, ethernetMbps: 0 });
  });
  it("reads a chatbot reply and drops invalid values", () => {
    const reply = 'Here you go:\n```json\n{"kind":"laptop","name":"Acer X","ramGb":"8 GB","cores":4,"arch":"x64","year":null,"ssdGb":-5,"virtualization":true,}\n```\nLet me know!';
    expect(parseSpecs(reply)).toEqual({ kind: "laptop", name: "Acer X", ramGb: 8, cores: 4, arch: "x86_64", virtualization: true });
  });
  it("rejects unrelated text", () => {
    expect(parseSpecs("hello")).toBeNull();
    expect(parseSpecs("{ nope }")).toBeNull();
    expect(parseSpecs("[1]")).toBeNull();
  });
  it("runs the real command on this machine", () => {
    const { windows, mac, linux } = COMMANDS;
    const output = process.platform === "win32"
      ? execFileSync("powershell", ["-NoProfile", "-EncodedCommand", Buffer.from(windows.script, "utf16le").toString("base64")])
      : execFileSync("bash", ["-c", process.platform === "darwin" ? mac.script : linux.script]);
    const specs = parseSpecs(output.toString());
    console.log(output.toString(), specs);
    expect(specs?.cores).toBeGreaterThan(0);
    expect(specs?.ramGb).toBeGreaterThan(0);
    expect(specs?.cpu).toBeTruthy();
    expect(specs?.arch).toBeTruthy();
    expect((specs?.ssdGb ?? 0) + (specs?.hddGb ?? 0)).toBeGreaterThan(0);
  }, 60_000);
});

describe("serial numbers", () => {
  it("decodes 12-character Apple serials", () => {
    expect(decodeSerial("C02JX0AADV7N", "MacBook Pro").years).toEqual([2012]);
    expect(decodeSerial("C02CX0AADV7N", "MacBook Pro").years).toEqual([2010, 2020]);
    expect(decodeSerial("C02ZX0AADV7N", "MacBook Pro").years).toEqual([2019]);
  });
  it("links Dell service tags and decodes HP build weeks", () => {
    expect(decodeSerial("abc 1234", "OptiPlex 7050").link?.url).toContain("/ABC1234/");
    expect(decodeSerial("2UA7123ABC", "HP EliteDesk 800", 2026).years).toEqual([2007, 2017]);
  });
  it("handles empty and unknown input", () => {
    expect(decodeSerial("", "x").message).toBe("");
    expect(decodeSerial("123", "Mystery box").years).toEqual([]);
  });
});

describe("planner", () => {
  it("reports nothing ready without devices", () => {
    expect(buildPlans([]).every((p) => p.status === "missing")).toBe(true);
  });
  it("never assigns a device twice or uses a broken one", () => {
    const devices = ["OptiPlex 7050", "ThinkPad T480", "Pi 4", "Netgear R7000", "Synology DS218+"].map(fromCatalog);
    devices.push({ ...fromCatalog("PowerEdge R720"), working: false });
    for (const p of buildPlans(devices)) {
      const ids = p.assignments.map((a) => a.device.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(p.assignments.every((a) => a.device.working)).toBe(true);
    }
  });
  it("explains a fixable memory shortfall", () => {
    const p = plan("virtualization", [fromCatalog("ThinkPad T430")]);
    expect(p.status).toBe("close");
    expect(p.gaps.find((g) => g.role.id === "hypervisor")!.closest!.blockers[0]).toContain("upgrade fixes this");
  });
  it("never puts Proxmox on ARM", () => {
    expect(plan("virtualization", [fromCatalog("Mac mini M1")]).status).toBe("close");
  });
  it("treats unknown specs as something to confirm", () => {
    const p = plan("first-server", [device({ name: "Mystery" })]);
    expect(p.status).toBe("ready");
    expect(p.assignments[0].cautions.join(" ")).toContain("Confirm it has at least 4 GB");
  });
  it("needs two machines for a cluster", () => {
    expect(plan("cluster", [fromCatalog("Pi 4")]).status).toBe("missing");
    expect(plan("cluster", [fromCatalog("Pi 4"), fromCatalog("Pi 5")]).status).toBe("ready");
  });
  it("prefers the lowest-power device for small jobs", () => {
    const p = plan("network", [fromCatalog("OptiPlex 9020"), fromCatalog("Pi 3")]);
    expect(p.assignments.find((a) => a.role.id === "dns")!.device.name).toContain("Raspberry Pi 3");
  });
  it("prefers a PC over a small board for heavy jobs", () => {
    const p = plan("first-server", [fromCatalog("Pi 4"), fromCatalog("OptiPlex 7050")]);
    expect(p.assignments.find((a) => a.role.id === "docker")!.device.name).toContain("OptiPlex");
  });
  it("computes yearly cost", () => {
    expect(yearlyCost(100, 10)).toBeCloseTo(87.6);
  });
});
