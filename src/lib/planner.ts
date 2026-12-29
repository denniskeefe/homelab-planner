import type { Device, Kind } from "./types";

/** Job families. Each has its own color in the interface. */
export type Family = "compute" | "storage" | "network" | "home" | "backup";

type Check = {
  /** Reasons the device cannot do the job. */
  blockers: string[];
  /** Things the owner should confirm or fix first. */
  cautions: string[];
  /** Higher is a better match. Only compared within one role. */
  score: number;
};

type Role = {
  id: string;
  title: string;
  family: Family;
  software: string;
  does: string;
  required: boolean;
  /** Number of devices that can share this role. Defaults to 1. */
  max?: number;
  kinds: Kind[];
  check: (d: Device) => Check;
};

type Scenario = {
  id: string;
  title: string;
  pitch: string;
  difficulty: "Starter" | "Intermediate" | "Advanced";
  roles: Role[];
  steps: string[];
  extras: string[];
};

export type Assignment = { role: Role; device: Device; cautions: string[] };
export type Gap = { role: Role; closest: { device: Device; blockers: string[] } | null };
export type Plan = {
  scenario: Scenario;
  status: "ready" | "close" | "missing";
  assignments: Assignment[];
  gaps: Gap[];
  watts: number;
};

const COMPUTERS: Kind[] = ["desktop", "laptop", "mini-pc", "server", "sbc", "other"];
const STORAGE_HOSTS: Kind[] = [...COMPUTERS, "nas"];

const DEFAULT_WATTS: Record<Kind, number> = {
  desktop: 35, laptop: 12, "mini-pc": 12, server: 120, sbc: 4, nas: 20, router: 8, switch: 6,
  tablet: 3, phone: 2, storage: 6, other: 20,
};

export const idleWatts = (d: Device) => d.idleWatts ?? DEFAULT_WATTS[d.kind];
export const totalStorage = (d: Device) =>
  d.ssdGb === null && d.hddGb === null ? null : (d.ssdGb ?? 0) + (d.hddGb ?? 0);

type Needs = {
  ramGb?: number;
  cores?: number;
  storageGb?: number;
  arch?: "x86_64" | "64-bit";
  virtualization?: boolean;
  score?: (d: Device) => number;
  cautions?: (d: Device) => string[];
};

/** Builds a role check. Unknown specs become cautions rather than blockers. */
function needs(n: Needs): Role["check"] {
  return (d) => {
    const blockers: string[] = [];
    const cautions: string[] = [];

    if (n.arch) {
      const ok = n.arch === "x86_64" ? d.arch === "x86_64" : d.arch === "x86_64" || d.arch === "arm64";
      const label = n.arch === "x86_64" ? "a 64-bit Intel or AMD processor" : "a 64-bit processor";
      if (d.arch === null) cautions.push(`Confirm it has ${label}.`);
      else if (!ok) blockers.push(`It needs ${label}.`);
    }
    if (n.ramGb) {
      if (d.ramGb === null) cautions.push(`Confirm it has at least ${n.ramGb} GB of memory.`);
      else if (d.ramGb < n.ramGb) {
        const upgradable = d.maxRamGb !== null && d.maxRamGb >= n.ramGb;
        blockers.push(
          `It has ${d.ramGb} GB of memory and needs ${n.ramGb} GB.` +
            (upgradable ? ` It takes up to ${d.maxRamGb} GB, so an upgrade fixes this.` : ""),
        );
      }
    }
    if (n.cores) {
      if (d.cores === null) cautions.push(`Confirm it has at least ${n.cores} CPU cores.`);
      else if (d.cores < n.cores) blockers.push(`It has ${d.cores} CPU core${d.cores === 1 ? "" : "s"} and needs ${n.cores}.`);
    }
    if (n.storageGb) {
      const have = totalStorage(d);
      if (have === null) cautions.push(`Confirm it has at least ${n.storageGb} GB of storage.`);
      else if (have < n.storageGb) blockers.push(`It has ${have} GB of storage and needs ${n.storageGb} GB. Adding a drive fixes this.`);
    }
    if (n.virtualization) {
      if (d.virtualization === false) blockers.push("Its processor doesn't support hardware virtualization.");
      else if (d.virtualization === null) cautions.push("Confirm the processor supports VT-x or AMD-V.");
      else cautions.push("Turn on virtualization in the BIOS or UEFI settings.");
    }
    if (COMPUTERS.includes(d.kind) && d.ethernetMbps === 0) cautions.push("No wired port. Add a USB Ethernet adapter.");
    if (d.kind === "laptop") cautions.push("Check the battery for swelling before leaving it plugged in full time.");
    cautions.push(...(n.cautions?.(d) ?? []));

    return { blockers, cautions, score: n.score?.(d) ?? muscle(d) };
  };
}

/** Board and phone-class cores do far less work than PC cores, and an SSD matters more than a newer year. */
const muscle = (d: Device) =>
  (d.cores ?? 2) * (d.kind === "sbc" ? 1 : 3) + (d.ssdGb ? 6 : 0) + Math.min(d.ramGb ?? 4, 64) + (d.year ? (d.year - 2008) * 1.5 : 0) - idleWatts(d) / 8;
/** For small always-on jobs, spend the least capable, lowest-power device. */
const thrift = (d: Device) => 100 - idleWatts(d) - (d.ramGb ?? 4) - (d.cores ?? 2);
const capacity = (d: Device) => Math.log2((totalStorage(d) ?? 100) + 1) * 6 + (d.kind === "nas" ? 25 : 0) - idleWatts(d) / 8;

const role = {
  docker: {
    id: "docker", title: "Container host", family: "compute", software: "Debian + Docker", required: true,
    does: "Runs your self-hosted apps, each in its own container.", kinds: COMPUTERS,
    check: needs({ ramGb: 4, cores: 2, arch: "64-bit" }),
  },
  hypervisor: {
    id: "hypervisor", title: "Virtual machine host", family: "compute", software: "Proxmox VE", required: true,
    does: "Runs several virtual machines and containers side by side.", kinds: COMPUTERS,
    check: needs({ ramGb: 8, cores: 2, arch: "x86_64", virtualization: true }),
  },
  media: {
    id: "media", title: "Media server", family: "home", software: "Jellyfin", required: true,
    does: "Streams your movies, music and photos to TVs and phones.", kinds: COMPUTERS,
    check: needs({
      ramGb: 4, cores: 2, arch: "64-bit",
      score: (d) => muscle(d) + (d.hwTranscode ? 20 : 0),
      cautions: (d) => (d.hwTranscode ? [] : ["No confirmed hardware video encoding. Stick to files your TV plays directly."]),
    }),
  },
  files: {
    id: "files", title: "File storage", family: "storage", software: "OpenMediaVault, or the NAS's own system", required: true,
    does: "Holds shared files where every device in the house can reach them.", kinds: STORAGE_HOSTS,
    check: needs({
      ramGb: 1, storageGb: 500, arch: "64-bit", score: capacity,
      cautions: () => ["Check drive health with SMART before trusting old disks."],
    }),
  },
  backup: {
    id: "backup", title: "Backup target", family: "backup", software: "Restic, or Proxmox Backup Server on 64-bit PCs", required: false,
    does: "Keeps a second copy on separate hardware.", kinds: [...STORAGE_HOSTS, "storage"],
    check: needs({ storageGb: 250, score: capacity, cautions: () => ["Test a restore before you rely on it."] }),
  },
  dns: {
    id: "dns", title: "Ad and tracker blocking", family: "network", software: "Pi-hole or AdGuard Home", required: true,
    does: "Answers DNS for the whole house and drops ad domains.", kinds: COMPUTERS,
    check: needs({ ramGb: 0.5, score: thrift, cautions: () => ["Keep a second DNS server configured for when this one restarts."] }),
  },
  firewall: {
    id: "firewall", title: "Router and firewall", family: "network", software: "OPNsense", required: false,
    does: "Separates trusted devices, guests and gadgets.", kinds: ["desktop", "mini-pc", "server"],
    check: needs({
      ramGb: 4, cores: 2, arch: "x86_64", score: (d) => thrift(d) + (d.ethernetPorts ?? 1) * 12,
      cautions: (d) => ((d.ethernetPorts ?? 1) >= 2 ? [] : ["Needs a second network port. Add a PCIe or USB adapter."]),
    }),
  },
  wifi: {
    id: "wifi", title: "Wi-Fi access point", family: "network", software: "OpenWrt, or access point mode", required: false,
    does: "Extends or separates your wireless network.", kinds: ["router"],
    check: needs({ score: (d) => d.year ?? 2010, cautions: () => ["Check OpenWrt support for your exact hardware revision. Don't put an unsupported router on the internet."] }),
  },
  switching: {
    id: "switching", title: "Wired backbone", family: "network", software: "None", required: false,
    does: "Gives every machine a wired connection.", kinds: ["switch", "router"],
    check: needs({
      score: (d) => (d.kind === "switch" ? 1000 : 0) + (d.ethernetMbps ?? 100) / 10,
      cautions: (d) => (d.kind === "router" ? ["Turn off DHCP and use only the LAN ports."] : []),
    }),
  },
  assistant: {
    id: "assistant", title: "Smart home hub", family: "home", software: "Home Assistant OS", required: true,
    does: "Runs automations locally, without a cloud account.", kinds: COMPUTERS,
    check: needs({ ramGb: 2, cores: 2, arch: "64-bit", score: thrift }),
  },
  panel: {
    id: "panel", title: "Wall control panel", family: "home", software: "Home Assistant dashboard in a browser", required: false, max: 2,
    does: "Shows lights, cameras and climate at a glance.", kinds: ["tablet"],
    check: needs({ cautions: () => ["Check for battery swelling, and use a timer or smart plug for charging."] }),
  },
  sensor: {
    id: "sensor", title: "Camera or sensor", family: "home", software: "An IP camera app", required: false, max: 2,
    does: "Turns an unused phone into a camera for the hub.", kinds: ["phone"],
    check: needs({ cautions: () => ["Block its internet access. Old phones no longer get security updates."] }),
  },
  control: {
    id: "control", title: "Cluster control node", family: "compute", software: "k3s server", required: true,
    does: "Schedules work and tracks the state of the cluster.", kinds: COMPUTERS,
    check: needs({
      ramGb: 2, cores: 2, arch: "64-bit",
      cautions: (d) => (d.ssdGb ? [] : ["Use an SSD. The cluster database wears out SD cards and crawls on hard drives."]),
    }),
  },
  worker: {
    id: "worker", title: "Cluster worker", family: "compute", software: "k3s agent", required: true, max: 5,
    does: "Runs the workloads the control node hands out.", kinds: COMPUTERS,
    check: needs({ ramGb: 1, cores: 1, arch: "64-bit" }),
  },
  monitor: {
    id: "monitor", title: "Monitoring station", family: "network", software: "Security Onion on 16 GB or more, otherwise Zeek or Suricata", required: false,
    does: "Records lab traffic so you can study what an attack looks like.", kinds: COMPUTERS,
    check: needs({ ramGb: 4, cores: 2, arch: "x86_64" }),
  },
  llm: {
    id: "llm", title: "Local AI host", family: "compute", software: "Ollama + Open WebUI", required: true,
    does: "Runs small language models without sending data anywhere.", kinds: COMPUTERS,
    check: needs({
      ramGb: 16, cores: 4, arch: "64-bit",
      score: (d) => muscle(d) + (d.gpuVramGb ?? 0) * 10,
      cautions: (d) => ((d.gpuVramGb ?? 0) >= 6 ? [] : ["Without a 6 GB or larger graphics card, expect slow replies and use small models."]),
    }),
  },
} satisfies Record<string, Role>;

const optional = (r: Role): Role => ({ ...r, required: false });
const required = (r: Role): Role => ({ ...r, required: true });

export const SCENARIOS: Scenario[] = [
  {
    id: "first-server", title: "One-box starter server", difficulty: "Starter",
    pitch: "Put your best spare machine to work running a few useful apps.",
    roles: [role.docker, role.backup],
    steps: [
      "Copy anything you want to keep off the machine, then install Debian without a desktop.",
      "Reserve a fixed IP address for it in your router.",
      "Install Docker, then start with one app such as Uptime Kuma.",
      "Add apps one at a time: Vaultwarden, Immich and Paperless-ngx are popular next steps.",
      "Schedule backups to a second device before storing anything you'd miss.",
    ],
    extras: ["USB stick, 8 GB or larger", "Ethernet cable"],
  },
  {
    id: "media", title: "Family media and files", difficulty: "Starter",
    pitch: "Stream your own library and keep shared files in one place.",
    roles: [role.media, optional(role.files), role.backup, role.switching],
    steps: [
      "Set up file storage first and create a shared folder for media.",
      "If you have only one machine, attach a large drive and use it for both jobs.",
      "Install Jellyfin on the media server and point it at the shared folder.",
      "Turn on hardware transcoding if the processor supports it.",
      "Back up photos and documents to the second device. Media you can re-rip can wait.",
    ],
    extras: ["Large hard drive if none of your devices has 500 GB free", "Ethernet cables"],
  },
  {
    id: "network", title: "Cleaner, safer home network", difficulty: "Starter",
    pitch: "Block ads for every device and give gadgets their own lane.",
    roles: [role.dns, role.firewall, role.wifi, role.switching],
    steps: [
      "Install Pi-hole or AdGuard Home and test it from one computer.",
      "Point your router's DHCP settings at it so the whole house uses it.",
      "Add the firewall later, on a weekend when the internet can be down for an hour.",
      "Create a guest network for smart TVs, cameras and other gadgets.",
    ],
    extras: ["Ethernet cables", "Second network adapter for the firewall machine"],
  },
  {
    id: "smart-home", title: "Private smart home", difficulty: "Intermediate",
    pitch: "Run automations in your house, not in someone's cloud.",
    roles: [role.assistant, role.panel, role.sensor],
    steps: [
      "Install Home Assistant OS on the hub and connect it by Ethernet.",
      "Let it discover what's already on your network.",
      "Mount the tablet and open a dashboard in kiosk mode.",
      "Add phones as cameras, and block them from reaching the internet.",
    ],
    extras: ["Zigbee USB stick if you want battery sensors", "Tablet wall mount"],
  },
  {
    id: "virtualization", title: "Virtualization lab", difficulty: "Intermediate",
    pitch: "Build, break and roll back whole servers without buying any.",
    roles: [
      role.hypervisor,
      { ...optional(role.hypervisor), id: "hypervisor-2", title: "Second VM host", does: "Lets you practice moving virtual machines between hosts." },
      role.backup, role.switching,
    ],
    steps: [
      "Turn on virtualization in the BIOS, then install Proxmox VE on the main host.",
      "Create one Linux virtual machine and take a snapshot before changing it.",
      "Send nightly backups to the backup device.",
      "Join the second host. A two-node cluster also needs a small third device as a tiebreaker.",
    ],
    extras: ["SSD for the main host if it still has a hard drive", "USB stick, 8 GB or larger"],
  },
  {
    id: "cluster", title: "Kubernetes cluster", difficulty: "Advanced",
    pitch: "Learn the tooling companies run, on machines nobody will miss.",
    roles: [role.control, role.worker, role.switching],
    steps: [
      "Install the same Linux release on every node and give each a fixed IP address.",
      "Install k3s on the control node and copy its join token.",
      "Join each worker with that token.",
      "Deploy a test app, then unplug a worker and watch the work move.",
      "If you mix Intel and ARM nodes, use images built for both.",
    ],
    extras: ["Network switch with a port per node", "Short Ethernet cables"],
  },
  {
    id: "security", title: "Isolated security range", difficulty: "Advanced",
    pitch: "Practice attack and defense where nothing real can get hurt.",
    roles: [{ ...role.hypervisor, title: "Range host", does: "Runs practice targets and an attack machine on a private virtual network." }, role.monitor, role.switching],
    steps: [
      "Create a virtual network in Proxmox with no route to your home network or the internet.",
      "Add an intentionally vulnerable target such as Metasploitable, and a Kali machine.",
      "Confirm the target can't reach your home network before you start.",
      "Mirror lab traffic to the monitoring station and match alerts to what you did.",
    ],
    extras: ["Managed switch with port mirroring for the monitoring station"],
  },
  {
    id: "local-ai", title: "Private AI assistant", difficulty: "Intermediate",
    pitch: "Chat with a language model that never leaves your house.",
    roles: [role.llm],
    steps: [
      "Install Ollama and start with a small model of about 3 to 4 billion parameters.",
      "Add Open WebUI so the family can use it from a browser.",
      "Move up in model size until replies feel too slow, then step back one.",
    ],
    extras: ["More memory or a used graphics card if replies are too slow"],
  },
  {
    id: "whole-house", title: "Use everything", difficulty: "Advanced",
    pitch: "Give as many of your devices as possible a job they're good at.",
    roles: [
      required(role.hypervisor), optional(role.files), optional(role.dns), optional(role.media), optional(role.assistant),
      role.backup, role.firewall, role.wifi, role.switching, role.panel, role.sensor,
      { ...optional(role.worker), title: "Spare compute node", software: "Debian + Docker", does: "Stands ready for experiments or as a replacement." },
    ],
    steps: [
      "Start with storage and the virtual machine host. Everything else leans on them.",
      "Bring up DNS blocking next, since the whole house benefits right away.",
      "Add one job per weekend, and write down IP addresses and passwords as you go.",
      "Turn off anything you haven't used in a month.",
    ],
    extras: ["Power strip with surge protection", "Ethernet cables", "Labels for every cable"],
  },
];

const RANK = { ready: 0, close: 1, missing: 2 };

export function buildPlan(scenario: Scenario, devices: Device[]): Plan {
  const free = new Set(devices.filter((d) => d.working));
  const assignments: Assignment[] = [];
  const gaps: Gap[] = [];

  // Fill required roles first so an optional job never takes the only suitable device.
  const ordered = [...scenario.roles].sort((a, b) => Number(b.required) - Number(a.required));
  for (const r of ordered) {
    const checked = [...free]
      .filter((d) => r.kinds.includes(d.kind))
      .map((device) => ({ device, ...r.check(device) }))
      .sort((a, b) => a.blockers.length - b.blockers.length || b.score - a.score);
    const chosen = checked.filter((c) => !c.blockers.length).slice(0, r.max ?? 1);
    for (const { device, cautions } of chosen) {
      free.delete(device);
      assignments.push({ role: r, device, cautions });
    }
    if (!chosen.length) gaps.push({ role: r, closest: checked[0] ?? null });
  }

  const missing = gaps.filter((g) => g.role.required);
  const status = !missing.length ? "ready" : missing.every((g) => g.closest) ? "close" : "missing";
  return { scenario, status, assignments, gaps, watts: assignments.reduce((sum, a) => sum + idleWatts(a.device), 0) };
}

export function buildPlans(devices: Device[]): Plan[] {
  return SCENARIOS.map((s) => buildPlan(s, devices)).sort((a, b) => RANK[a.status] - RANK[b.status]);
}

export const yearlyCost = (watts: number, centsPerKwh: number) => (watts * 8.76 * centsPerKwh) / 100;

export function planToMarkdown(plan: Plan): string {
  const { scenario, assignments, gaps } = plan;
  return [
    `# ${scenario.title}`, "", scenario.pitch, "", "## Jobs", "",
    ...assignments.flatMap((a) => [
      `- **${a.role.title}**: ${a.device.name} (${a.role.software})`,
      ...a.cautions.map((c) => `  - ${c}`),
    ]),
    ...gaps.map((g) => `- **${g.role.title}**${g.role.required ? "" : " (optional)"}: no device yet`),
    "", "## Steps", "", ...scenario.steps.map((s, i) => `${i + 1}. ${s}`),
    "", "## You may also need", "", ...scenario.extras.map((e) => `- ${e}`), "",
  ].join("\n");
}
