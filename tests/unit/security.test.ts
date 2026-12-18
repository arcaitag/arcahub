import { describe, expect, it } from "vitest";
import { SECRET_PATTERN } from "@/lib/tiptap-schema";
import { toCsv } from "@/lib/server/csv";
import { friendlyError } from "@/lib/actions/util";

describe("Erkennung von Zugangsdaten", () => {
  it.each(["Passwort: Sommer2026!", "password=hunter22", "API Key: sk_live_123456", "Kennwort = abcd1234", "-----BEGIN OPENSSH PRIVATE KEY-----"])("erkennt %s", (s) => {
    expect(SECRET_PATTERN.test(s)).toBe(true);
  });
  it.each(["Passwort siehe Passwortmanager", "Kennwortrichtlinie: 12 Zeichen", "Secret Server Eintrag 4711"])("lässt Verweise zu: %s", (s) => {
    expect(SECRET_PATTERN.test(s)).toBe(false);
  });
});

describe("CSV-Export", () => {
  it("entschärft Formeln und trennt mit Semikolon", () => {
    const csv = toCsv(["A", "B"], [["=SUM(1,2)", "Text; mit Semikolon"], ["@cmd", "-1"]]);
    expect(csv).toContain("'=SUM(1,2)");
    expect(csv).toContain('"Text; mit Semikolon"');
    expect(csv).toContain("'@cmd");
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });
});

describe("Fehlermeldungen", () => {
  it("gibt keine technischen Details preis", () => {
    expect(friendlyError('relation "public.x" does not exist')).toBe("Die Aktion konnte nicht ausgeführt werden");
    expect(friendlyError("new row violates row-level security policy")).toBe("Keine Berechtigung für diese Aktion");
  });
});
