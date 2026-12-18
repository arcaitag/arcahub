/**
 * Formatierung gemäss Schweizer Konventionen (de-CH, Europe/Zurich).
 * Datum TT.MM.JJJJ, Beträge CHF 1'234.50, Dauer h:mm.
 */
const TZ = "Europe/Zurich";

const dateFmt = new Intl.DateTimeFormat("de-CH", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("de-CH", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("de-CH", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const longDateFmt = new Intl.DateTimeFormat("de-CH", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const chf = new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF", minimumFractionDigits: 2 });
const num = new Intl.NumberFormat("de-CH", { maximumFractionDigits: 2 });

function toDate(v: string | Date) {
  if (v instanceof Date) return v;
  // Reines Datum (YYYY-MM-DD) als Mittag interpretieren, damit die Zeitzone den Tag nicht verschiebt
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T12:00:00Z") : new Date(v);
}

export const fmtDate = (v?: string | Date | null) => (v ? dateFmt.format(toDate(v)) : "–");
export const fmtDateTime = (v?: string | Date | null) => (v ? dateTimeFmt.format(toDate(v)).replace(",", "") : "–");
export const fmtTime = (v?: string | Date | null) => (v ? timeFmt.format(toDate(v)) : "–");
export const fmtLongDate = (v: string | Date) => longDateFmt.format(toDate(v));
export const fmtChf = (v?: number | string | null) => (v === null || v === undefined || v === "" ? "–" : chf.format(Number(v)));
export const fmtNumber = (v?: number | string | null) => (v === null || v === undefined ? "–" : num.format(Number(v)));

export function fmtMinutes(min?: number | null) {
  if (!min) return "0:00 h";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return `${h}:${String(m).padStart(2, "0")} h`;
}

export const fmtHours = (min?: number | null) => `${num.format(Math.round(((min ?? 0) / 60) * 100) / 100)} h`;

export function fmtRelative(v?: string | Date | null) {
  if (!v) return "–";
  const d = toDate(v).getTime();
  const diff = (Date.now() - d) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("de-CH", { numeric: "auto" });
  if (abs < 60) return "gerade eben";
  if (abs < 3600) return rtf.format(-Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(-Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(-Math.round(diff / 86400), "day");
  return fmtDate(v);
}

/** Heutiges Datum in Zürich als YYYY-MM-DD */
export function todayCH() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts;
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Montag der Woche (YYYY-MM-DD) */
export function weekStart(iso: string) {
  const d = new Date(iso + "T12:00:00Z");
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export function monthStart(iso: string) {
  return iso.slice(0, 8) + "01";
}

export function monthEnd(iso: string) {
  const d = new Date(iso.slice(0, 8) + "01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

/** datetime-local Wert (Zürich) -> ISO mit Zeitzone */
export function zurichLocalToIso(local: string) {
  // local: YYYY-MM-DDTHH:mm in Zürich-Zeit
  const guess = new Date(local + ":00Z");
  const offset = zurichOffsetMinutes(guess);
  return new Date(guess.getTime() - offset * 60000).toISOString();
}

export function isoToZurichLocal(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const offset = zurichOffsetMinutes(d);
  return new Date(d.getTime() + offset * 60000).toISOString().slice(0, 16);
}

function zurichOffsetMinutes(d: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(d);
  const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const m = tz.match(/GMT([+-]\d+)(?::(\d+))?/);
  return m ? Number(m[1]) * 60 + (m[2] ? Math.sign(Number(m[1])) * Number(m[2]) : 0) : 60;
}
