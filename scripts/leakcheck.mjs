// Prüft, dass Benutzer ohne Finanzrecht keine Beträge erhalten: weder im HTML noch in RSC- oder API-Antworten.
// Nutzung: BASE_URL=http://localhost:3000 ARCA_SEED_PASSWORD=... node scripts/leakcheck.mjs [email]
// Ohne Angabe werden die Demokonten ohne Finanzrecht und alle Hauptseiten geprüft. Exit-Code 1 bei einem Fund.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const PW = process.env.ARCA_SEED_PASSWORD;
if (!PW) { console.error("ARCA_SEED_PASSWORD fehlt"); process.exit(2); }
const users = process.argv[2] ? [process.argv[2]] : ["sam.keller@arca-hub.example", "laura.meier@arca-hub.example", "tim.zuercher@arca-hub.example", "marco.bianchi@arca-hub.example"];
const PATHS = ["/", "/tickets", "/kunden", "/zeiterfassung", "/projekte", "/vertraege", "/lizenzen", "/inventar", "/dokumentation", "/wissen", "/kalender", "/wartungen", "/auswertungen", "/verrechnung", "/admin/einstellungen?bereich=ansaetze"];
const RX = /CHF[\s\u00a0]?[\d'’.]+|"(price_chf|cost_chf|unit_price_chf|unit_cost_chf|rate_chf|amount_chf|total_chf|budget_chf|subtotal_chf|vat_chf)":\s*\d/;

const browser = await chromium.launch({ args: ["--no-sandbox"], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
let leaks = 0;
for (const email of users) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const bodies = [];
  page.on("response", async (r) => { try { bodies.push([r.url(), await r.text()]); } catch {} });
  await page.goto(BASE + "/anmelden");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', PW);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/anmelden")), page.press('input[name="password"]', "Enter")]);
  const extra = [];
  // Detailseiten aus Listen mitnehmen
  for (const list of ["/kunden", "/projekte"]) {
    await page.goto(BASE + list, { waitUntil: "networkidle" });
    const href = await page.locator(`a[href^="${list}/"]`).first().getAttribute("href").catch(() => null);
    if (href) extra.push(href, ...(list === "/kunden" ? [href + "/vertraege", href + "/lizenzen", href + "/zeiterfassung", href + "/projekte"] : []));
  }
  for (const p of [...PATHS, ...extra]) {
    bodies.length = 0;
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    const hits = bodies.filter(([u, t]) => !u.includes("/_next/static/") && RX.test(t)).map(([u, t]) => `${u} :: ${t.match(RX)?.[0]}`);
    if (hits.length) { leaks++; console.log(`LECK ${email} ${p}\n  ${hits.slice(0, 3).join("\n  ")}`); }
    else console.log(`ok   ${email} ${p}`);
  }
  await ctx.close();
}
await browser.close();
process.exit(leaks ? 1 : 0);
