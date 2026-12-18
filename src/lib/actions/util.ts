export type ActionResult<T = undefined> = { ok: true; id?: string; message?: string; data?: T } | { ok: false; error: string };

/** Datenbankfehler in verständliche Meldungen übersetzen (ohne interne Details). */
export function friendlyError(msg?: string | null): string {
  if (!msg) return "Unbekannter Fehler";
  if (/row-level security|permission denied|Keine Berechtigung|42501/i.test(msg)) return "Keine Berechtigung für diese Aktion";
  if (/duplicate key/i.test(msg)) return "Eintrag existiert bereits";
  if (/violates foreign key/i.test(msg)) return "Verknüpfter Datensatz fehlt oder wird noch verwendet";
  if (/violates check constraint/i.test(msg)) return "Ungültiger Wert";
  if (/Passwort|Schlüssel|Zugangsdaten/i.test(msg)) return msg.replace(/^.*?ERROR:\s*/, "");
  // Eigene Meldungen aus Triggern (deutsch) durchreichen, technische nicht
  if (/^[A-ZÄÖÜ][^:]{3,160}$/.test(msg) && !/relation|column|syntax|function/i.test(msg)) return msg;
  return "Die Aktion konnte nicht ausgeführt werden";
}

export const emptyToNull = (v: FormDataEntryValue | null | undefined) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
