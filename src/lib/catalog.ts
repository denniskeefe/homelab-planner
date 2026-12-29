import { emptySpecs, type Kind, type Specs } from "./types";

type Entry = { aliases: string[]; specs: Specs };

/** Common configurations. Memory and disks are often changed, so users confirm them. */
function pc(
  kind: Kind, name: string, year: number, aliases: string[], cpu: string, cores: number,
  ramGb: number, maxRamGb: number, ssdGb: number, hddGb: number, idleWatts: number,
  extra: Partial<Specs> = {},
): Entry {
  return {
    aliases,
    specs: {
      ...emptySpecs(name, kind), year, cpu, cores, arch: "x86_64", ramGb, maxRamGb, ssdGb, hddGb,
      ethernetMbps: 1000, ethernetPorts: 1, virtualization: true, hwTranscode: true, gpuVramGb: 0,
      idleWatts, ...extra,
    },
  };
}

function pi(name: string, year: number, aliases: string[], cpu: string, ramGb: number, maxRamGb: number, idleWatts: number, extra: Partial<Specs> = {}): Entry {
  return pc("sbc", name, year, aliases, cpu, 4, ramGb, maxRamGb, 0, 0, idleWatts, { arch: "arm64", virtualization: null, hwTranscode: false, ...extra });
}

function router(name: string, year: number, aliases: string[], cpu: string, cores: number, ramGb: number, arch: Specs["arch"], ethernetMbps: number): Entry {
  return {
    aliases,
    specs: { ...emptySpecs(name, "router"), year, cpu, cores, arch, ramGb, maxRamGb: ramGb, ssdGb: 0, hddGb: 0, ethernetMbps, ethernetPorts: 5, virtualization: false, hwTranscode: false, gpuVramGb: 0, idleWatts: 7 },
  };
}

const noEthernet = { ethernetMbps: 0, ethernetPorts: 0 };

export const CATALOG: Entry[] = [
  pi("Raspberry Pi 5", 2023, ["raspberry pi 5", "rpi 5", "pi 5"], "Broadcom BCM2712", 8, 16, 3),
  pi("Raspberry Pi 4 Model B", 2019, ["raspberry pi 4", "rpi 4", "pi 4", "pi 4b"], "Broadcom BCM2711", 4, 8, 3, { hwTranscode: true }),
  pi("Raspberry Pi 3 Model B+", 2018, ["raspberry pi 3", "rpi 3", "pi 3", "pi 3b"], "Broadcom BCM2837B0", 1, 1, 2, { ethernetMbps: 300 }),
  pi("Raspberry Pi 2 Model B", 2015, ["raspberry pi 2", "rpi 2", "pi 2"], "Broadcom BCM2836", 1, 1, 2, { arch: "armv7", ethernetMbps: 100 }),
  pi("Raspberry Pi Zero 2 W", 2021, ["pi zero 2"], "Broadcom RP3A0", 0.5, 0.5, 1, noEthernet),

  pc("desktop", "Dell OptiPlex 9020", 2013, ["optiplex 9020"], "Intel Core i7-4770", 4, 8, 32, 0, 500, 25),
  pc("desktop", "Dell OptiPlex 3020", 2013, ["optiplex 3020"], "Intel Core i5-4590", 4, 8, 16, 0, 500, 25),
  pc("desktop", "Dell OptiPlex 7040", 2015, ["optiplex 7040"], "Intel Core i5-6500", 4, 8, 64, 256, 0, 18),
  pc("desktop", "Dell OptiPlex 7050", 2017, ["optiplex 7050"], "Intel Core i5-7500", 4, 8, 64, 256, 0, 18),
  pc("desktop", "Dell OptiPlex 7060", 2018, ["optiplex 7060"], "Intel Core i5-8500", 6, 16, 64, 256, 0, 18),
  pc("mini-pc", "Lenovo ThinkCentre M92p Tiny", 2012, ["thinkcentre m92p", "m92p"], "Intel Core i5-3470T", 2, 4, 16, 0, 320, 14),
  pc("mini-pc", "Lenovo ThinkCentre M720q Tiny", 2018, ["thinkcentre m720q", "m720q"], "Intel Core i5-8400T", 6, 8, 32, 256, 0, 10),
  pc("mini-pc", "HP EliteDesk 800 G3 Mini", 2017, ["elitedesk 800 g3"], "Intel Core i5-7500T", 4, 8, 32, 256, 0, 10),
  pc("mini-pc", "HP EliteDesk 800 G4 Mini", 2018, ["elitedesk 800 g4"], "Intel Core i5-8500T", 6, 8, 32, 256, 0, 10),
  pc("mini-pc", "Intel NUC7i5BNH", 2017, ["nuc7i5bnh"], "Intel Core i5-7260U", 2, 8, 32, 256, 0, 8),
  pc("mini-pc", "Intel NUC8i5BEH", 2018, ["nuc8i5beh"], "Intel Core i5-8259U", 4, 8, 32, 256, 0, 8),

  pc("mini-pc", "Apple Mac mini (Late 2012)", 2012, ["mac mini", "mac mini 2012", "macmini6 1"], "Intel Core i5-3210M", 2, 4, 16, 0, 500, 11),
  pc("mini-pc", "Apple Mac mini (Late 2014)", 2014, ["mac mini", "mac mini 2014", "macmini7 1"], "Intel Core i5-4260U", 2, 4, 4, 0, 500, 6),
  pc("mini-pc", "Apple Mac mini (M1, 2020)", 2020, ["mac mini", "mac mini m1", "macmini9 1"], "Apple M1", 8, 8, 8, 256, 0, 7, { arch: "arm64" }),
  pc("laptop", "Apple MacBook Pro 13-inch (Mid 2012)", 2012, ["macbook pro", "macbook pro 2012", "a1278", "macbookpro9 2"], "Intel Core i5-3210M", 2, 4, 16, 0, 500, 12),
  pc("laptop", "Apple MacBook Pro 15-inch (Mid 2015)", 2015, ["macbook pro", "macbook pro 15 2015", "a1398", "macbookpro11 4"], "Intel Core i7-4770HQ", 4, 16, 16, 256, 0, 12, noEthernet),
  pc("laptop", "Apple MacBook Air 13-inch (Early 2015)", 2015, ["macbook air", "macbook air 2015", "macbookair7 2"], "Intel Core i5-5250U", 2, 8, 8, 128, 0, 6, noEthernet),

  pc("laptop", "Lenovo ThinkPad T420", 2011, ["thinkpad t420", "t420"], "Intel Core i5-2520M", 2, 4, 16, 0, 320, 14),
  pc("laptop", "Lenovo ThinkPad T430", 2012, ["thinkpad t430", "t430"], "Intel Core i5-3320M", 2, 4, 16, 0, 500, 12),
  pc("laptop", "Lenovo ThinkPad X230", 2012, ["thinkpad x230", "x230"], "Intel Core i5-3320M", 2, 4, 16, 0, 320, 10),
  pc("laptop", "Lenovo ThinkPad T480", 2018, ["thinkpad t480", "t480"], "Intel Core i5-8350U", 4, 8, 32, 256, 0, 7),
  pc("laptop", "Dell Latitude E6430", 2012, ["latitude e6430", "e6430"], "Intel Core i5-3320M", 2, 4, 16, 0, 320, 13),
  pc("laptop", "Dell Latitude E7450", 2015, ["latitude e7450", "e7450"], "Intel Core i5-5300U", 2, 8, 16, 256, 0, 8),
  pc("laptop", "Dell Latitude 7490", 2018, ["latitude 7490"], "Intel Core i5-8350U", 4, 8, 32, 256, 0, 7),

  pc("server", "Dell PowerEdge R710", 2009, ["poweredge r710", "r710"], "2x Intel Xeon X5650", 12, 32, 288, 0, 2000, 160, { ethernetPorts: 4, hwTranscode: false }),
  pc("server", "Dell PowerEdge R720", 2012, ["poweredge r720", "r720"], "2x Intel Xeon E5-2650", 16, 64, 768, 0, 2000, 120, { ethernetPorts: 4, hwTranscode: false }),
  pc("server", "HP ProLiant MicroServer Gen8", 2013, ["microserver gen8"], "Intel Celeron G1610T", 2, 4, 16, 0, 1000, 35, { ethernetPorts: 2, hwTranscode: false }),
  pc("nas", "Synology DS218+", 2017, ["synology ds218+", "ds218+"], "Intel Celeron J3355", 2, 2, 6, 0, 4000, 16),
  pc("nas", "Synology DS918+", 2017, ["synology ds918+", "ds918+"], "Intel Celeron J3455", 4, 4, 8, 0, 8000, 28, { ethernetPorts: 2 }),

  router("Netgear Nighthawk R7000", 2013, ["netgear r7000", "nighthawk r7000", "r7000"], "Broadcom BCM4709", 2, 0.25, "armv7", 1000),
  router("TP-Link Archer C7", 2013, ["archer c7"], "Qualcomm Atheros QCA9558", 1, 0.125, "other", 1000),
  router("Linksys WRT54G", 2002, ["wrt54g"], "Broadcom MIPS", 1, 0.016, "other", 100),
  router("Linksys WRT3200ACM", 2016, ["wrt3200acm"], "Marvell Armada 385", 2, 0.5, "armv7", 1000),
];

const tokens = (text: string) => text.toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim().split(" ").filter(Boolean);

/**
 * Returns the best catalog matches. An alias matches only when all of its words appear
 * whole, so "T480s" never matches "T480". Several results mean the model is ambiguous.
 */
export function searchCatalog(model: string, years: number[] = []): Specs[] {
  const query = tokens(model);
  const words = new Set(query);
  // A year or variant the entry doesn't mention means it is a different machine.
  const statedYear = query.find((w) => /^(19|20)\d\d$/.test(w));
  const appleChip = query.find((w) => /^m\d$/.test(w));
  let best = 0;
  let hits: Specs[] = [];
  for (const { aliases, specs } of CATALOG) {
    let size = 0;
    for (const alias of aliases) {
      const parts = tokens(alias);
      if (parts.every((p) => words.has(p))) size = Math.max(size, parts.length);
    }
    if (!size || (statedYear && Number(statedYear) !== specs.year)) continue;
    if (appleChip && !tokens(specs.cpu ?? "").includes(appleChip)) continue;
    if (size > best) { best = size; hits = []; }
    if (size === best) hits.push(specs);
  }
  // Machines are sold for a couple of years after release.
  if (years.length) {
    hits = hits.filter((s) => s.year === null || years.some((y) => y >= s.year! && y - s.year! <= 4));
    if (hits.length > 1) {
      const gap = (s: Specs) => Math.min(...years.filter((y) => y >= s.year!).map((y) => y - s.year!));
      const nearest = Math.min(...hits.map(gap));
      hits = hits.filter((s) => gap(s) === nearest);
    }
  }
  return hits;
}
