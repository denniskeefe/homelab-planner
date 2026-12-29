export type SerialInfo = {
  maker: string | null;
  /** Possible manufacture years. Several formats reuse codes every ten years. */
  years: number[];
  message: string;
  link: { label: string; url: string } | null;
};

// Fourth character of 12-character Apple serials issued from 2010 to 2021.
const APPLE_HALF_YEARS = "CDFGHJKLMNPQRSTVWXYZ";

export function normalizeSerial(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function guessMaker(model: string): string | null {
  const m = model.toLowerCase();
  if (/\b(apple|macbook|imac|mac|ipad|iphone)\b/.test(m)) return "Apple";
  if (/\b(dell|optiplex|latitude|poweredge|inspiron|xps|precision|vostro)\b/.test(m)) return "Dell";
  if (/\b(lenovo|thinkpad|thinkcentre|ideapad|thinkstation)\b/.test(m)) return "Lenovo";
  if (/\b(hp|hewlett|elitedesk|prodesk|elitebook|probook|proliant|pavilion|microserver)\b/.test(m)) return "HP";
  return null;
}

/**
 * Reads what a serial number reveals on its own. Runs entirely in the browser.
 * Exact factory configuration is only available from the manufacturer.
 */
export function decodeSerial(raw: string, model: string, now?: number): SerialInfo {
  const sn = normalizeSerial(raw);
  const maker = guessMaker(model);
  const none: SerialInfo = { maker, years: [], message: "", link: null };
  if (!sn) return none;

  if (maker === "Apple") {
    const link = { label: "Check it with Apple", url: "https://checkcoverage.apple.com/" };
    const index = sn.length === 12 ? APPLE_HALF_YEARS.indexOf(sn[3]) : -1;
    if (index >= 0) {
      const year = 2010 + Math.floor(index / 2);
      const years = year + 10 <= 2021 ? [year, year + 10] : [year];
      return { maker, years, link, message: `Serial points to a ${years.join(" or ")} build.` };
    }
    return { maker, years: [], link, message: "This Apple serial doesn't encode a build date." };
  }

  if (maker === "Dell") {
    if (sn.length === 7) {
      return {
        maker, years: [],
        message: "That's a Dell service tag. Dell's page lists the exact parts it shipped with.",
        link: {
          label: "See the original configuration at Dell",
          url: `https://www.dell.com/support/home/en-us/product-support/servicetag/${sn}/overview`,
        },
      };
    }
    return { ...none, message: "Dell service tags are 7 characters. Check the sticker." };
  }

  if (maker === "HP") {
    const link = { label: "Check it with HP", url: "https://support.hp.com/us-en/check-warranty" };
    // Common HP layout: three-character site code, year digit, two-digit week, unit code.
    const match = /^[A-Z0-9]{3}(\d)(\d{2})[A-Z0-9]{4}$/.exec(sn);
    if (match && Number(match[2]) >= 1 && Number(match[2]) <= 53) {
      const thisYear = now ?? new Date().getFullYear();
      const years: number[] = [];
      for (let y = 2000 + Number(match[1]); y <= thisYear; y += 10) years.push(y);
      if (years.length) {
        return { maker, years, link, message: `Serial points to a build in week ${Number(match[2])} of ${years.join(" or ")}.` };
      }
    }
    return { maker, years: [], link, message: "Couldn't read a build date from this HP serial." };
  }

  if (maker === "Lenovo") {
    return {
      maker, years: [],
      message: "Lenovo's support site lists the exact parts for this serial.",
      link: { label: "Look it up at Lenovo", url: "https://pcsupport.lenovo.com/us/en/" },
    };
  }

  return { ...none, message: "This serial can't be decoded, so the lookup will go by model." };
}
