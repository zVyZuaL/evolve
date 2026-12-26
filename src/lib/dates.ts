/**
 * Utilitaires de dates indépendants du fuseau du serveur.
 * Les « jours » sont manipulés comme des chaînes YYYY-MM-DD dans le fuseau de l'utilisateur.
 */

export type DateStr = string; // YYYY-MM-DD

const pad = (n: number) => String(n).padStart(2, "0");

/** Jour courant (ou d'un instant donné) dans un fuseau horaire. */
export function dayIn(tz: string, at: Date = new Date()): DateStr {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function parseDay(d: DateStr): { y: number; m: number; d: number } {
  const [y, m, dd] = d.split("-").map(Number);
  return { y, m, d: dd };
}

export function addDays(d: DateStr, n: number): DateStr {
  const { y, m, d: dd } = parseDay(d);
  const t = new Date(Date.UTC(y, m - 1, dd + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function addMonths(d: DateStr, n: number): DateStr {
  const { y, m, d: dd } = parseDay(d);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(dd, lastDay))}`;
}

/** 0 = dimanche … 6 = samedi */
export function weekday(d: DateStr): number {
  const { y, m, d: dd } = parseDay(d);
  return new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
}

export function diffDays(a: DateStr, b: DateStr): number {
  const pa = parseDay(a);
  const pb = parseDay(b);
  return Math.round((Date.UTC(pa.y, pa.m - 1, pa.d) - Date.UTC(pb.y, pb.m - 1, pb.d)) / 86_400_000);
}

/** Premier jour de la semaine contenant d (weekStartsOn : 1 = lundi). */
export function startOfWeek(d: DateStr, weekStartsOn = 1): DateStr {
  const delta = (weekday(d) - weekStartsOn + 7) % 7;
  return addDays(d, -delta);
}

function tzOffsetMs(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Instant UTC correspondant à minuit (heure locale) du jour d dans le fuseau tz. */
export function startOfDayUtc(d: DateStr, tz: string): Date {
  const { y, m, d: dd } = parseDay(d);
  const guess = Date.UTC(y, m - 1, dd);
  let ts = guess - tzOffsetMs(tz, new Date(guess));
  ts = guess - tzOffsetMs(tz, new Date(ts));
  return new Date(ts);
}

const frDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const frShort = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const frWeekdayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });

const toUtcDate = (d: DateStr) => {
  const { y, m, d: dd } = parseDay(d);
  return new Date(Date.UTC(y, m - 1, dd));
};

export const formatDayLong = (d: DateStr) => frDay.format(toUtcDate(d));
export const formatDayShort = (d: DateStr) => frShort.format(toUtcDate(d));
export const formatWeekdayShort = (d: DateStr) => frWeekdayShort.format(toUtcDate(d)).replace(".", "");

/** « Aujourd'hui », « Demain », « Hier », « dans 3 j », « il y a 2 j », sinon date courte. */
export function relativeDay(d: DateStr, today: DateStr): string {
  const n = diffDays(d, today);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return "Demain";
  if (n === -1) return "Hier";
  if (n > 1 && n < 7) return `Dans ${n} j`;
  if (n < -1 && n > -7) return `Il y a ${-n} j`;
  return formatDayShort(d);
}

export function formatTime(at: Date, tz: string): string {
  return new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(at);
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

/** « 1h30 », « 1,5 h », « 45 min » ou « 45 » → minutes ; NaN si illisible. */
export function parseDuration(raw: string): number {
  const s = raw.toLowerCase().replace(/\s/g, "").replace(",", ".");
  const hm = /^(\d+)h(\d{1,2})(?:min|m)?$/.exec(s);
  if (hm) return Number(hm[2]) < 60 ? Number(hm[1]) * 60 + Number(hm[2]) : NaN;
  const h = /^(\d+(?:\.\d+)?)h$/.exec(s);
  if (h) return Math.round(Number(h[1]) * 60);
  const m = /^(\d+)(?:min|m)?$/.exec(s);
  return m ? Number(m[1]) : NaN;
}
