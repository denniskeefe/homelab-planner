import { describe, expect, it } from "vitest";
import { searchCatalog } from "./catalog";
import { buildPlan, buildPlans, SCENARIOS, yearlyCost } from "./planner";
import { decodeSerial } from "./serial";
import { emptySpecs, type Device, type Specs } from "./types";

let n = 0;
const device = (specs: Partial<Specs>, working = true): Device => ({
  ...emptySpecs("Test"), id: String(n++), serial: "", working, specSource: "manual", sources: [], ...specs,
});
const fromCatalog = (model: string) => device(searchCatalog(model)[0]);
const plan = (id: string, devices: Device[]) => buildPlan(SCENARIOS.find((s) => s.id === id)!, devices);

describe("catalog", () => {
  it("matches whole words only", () => {
    expect(searchCatalog("Lenovo ThinkPad T480")).toHaveLength(1);
    expect(searchCatalog("Lenovo ThinkPad T480s")).toHaveLength(0);
  });
  it("returns every candidate for an ambiguous model and narrows by build year", () => {
    expect(searchCatalog("Mac mini").length).toBeGreaterThan(1);
    expect(searchCatalog("Mac mini", [2013]).map((s) => s.year)).toEqual([2012]);
  });
  it("rejects a different year or chip", () => {
    expect(searchCatalog("MacBook Pro 2019")).toHaveLength(0);
    expect(searchCatalog("Mac mini M2")).toHaveLength(0);
    expect(searchCatalog("Mac mini M1")).toHaveLength(1);
  });
  it("matches plus-sign model names", () => {
    expect(searchCatalog("Synology DS218+")[0].kind).toBe("nas");
  });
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
