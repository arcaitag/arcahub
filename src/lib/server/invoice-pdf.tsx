import "server-only";
import { Document, Page, Path, Rect, StyleSheet, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { LOGO_PATHS, LOGO_RECT } from "@/lib/server/logo-paths";
import { fmtChf, fmtDate, fmtMinutes } from "@/lib/format";
import type { getInvoice } from "@/lib/data/billing";

type Inv = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

const RED = "#ab2626";
const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 56, paddingHorizontal: 48, fontFamily: "Helvetica", fontSize: 9, color: "#1f2328" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  rule: { height: 1.5, backgroundColor: RED, marginTop: 14, marginBottom: 22 },
  sender: { fontSize: 8, color: "#57606a", textAlign: "right", lineHeight: 1.4 },
  addrRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 26 },
  addr: { lineHeight: 1.45, fontSize: 10 },
  meta: { width: 200 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  metaKey: { color: "#57606a" },
  title: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  sub: { color: "#57606a", marginBottom: 16 },
  th: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#1f2328", paddingBottom: 4, fontFamily: "Helvetica-Bold", fontSize: 8 },
  group: { fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 3, fontSize: 9 },
  tr: { flexDirection: "row", paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: "#d0d7de" },
  cDate: { width: 52 }, cDesc: { flex: 1, paddingRight: 8 }, cWho: { width: 80 }, cTime: { width: 44, textAlign: "right" }, cRate: { width: 52, textAlign: "right" }, cAmt: { width: 64, textAlign: "right" },
  totals: { marginTop: 14, marginLeft: "auto", width: 230 },
  tRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  tGrand: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#1f2328", marginTop: 4, paddingTop: 4, fontFamily: "Helvetica-Bold", fontSize: 10 },
  notes: { marginTop: 20, lineHeight: 1.4 },
  foot: { position: "absolute", bottom: 26, left: 48, right: 48, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#8c959f" },
});

function Logo() {
  return (
    <Svg viewBox="0 0 520 99" style={{ width: 150, height: 28.5 }}>
      {LOGO_PATHS.map((d, i) => <Path key={i} d={d} fill={RED} />)}
      <Rect x={LOGO_RECT.x} y={LOGO_RECT.y} width={LOGO_RECT.width} height={LOGO_RECT.height} fill={RED} />
    </Svg>
  );
}

const LINE_LABEL: Record<string, string> = { pauschale: "Pauschalen", spesen: "Spesen", reise: "Reisekosten", korrektur: "Korrekturen und Kontingent" };

/** Aufschlüsselung des Nettobetrags; subtotal_chf enthält nur Leistungen und Korrekturen. */
export function invoiceTotals(inv: { subtotal_chf: number; flat_fee_chf: number; expenses_chf: number; travel_chf: number }): [string, number][] {
  const parts: [string, number][] = [["Leistungen", Number(inv.subtotal_chf)], ["Pauschalen", Number(inv.flat_fee_chf)], ["Spesen", Number(inv.expenses_chf)], ["Reisekosten", Number(inv.travel_chf)]];
  const net = parts.reduce((a, [, v]) => a + v, 0);
  return [...parts.filter(([k, v]) => k === "Leistungen" || v !== 0), ["Total exkl. MWST", Math.round(net * 100) / 100]];
}

export function invoiceGroups(lines: Inv["lines"]) {
  const groups = new Map<string, Inv["lines"]>();
  for (const l of lines) {
    const key = l.line_type === "zeit" ? l.group_label || "Leistungen" : LINE_LABEL[l.line_type] ?? "Weitere Positionen";
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  return [...groups.entries()];
}

function InvoiceDoc({ data, withAmounts }: { data: Inv; withAmounts: boolean }) {
  const { invoice: inv, settings } = data;
  const c = inv.customers;
  const lines = withAmounts ? data.lines : data.lines.filter((l) => l.line_type === "zeit");
  return (
    <Document title={`Leistungsrapport ${inv.number}`} author="Arca-IT AG" creator="ARCA Hub">
      <Page size="A4" style={s.page}>
        <View style={s.head} fixed>
          <Logo />
          <Text style={s.sender}>Arca-IT AG{"\n"}Bern{"\n"}support@arca-it.ch · arca-it.ch</Text>
        </View>
        <View style={s.rule} fixed />
        <View style={s.addrRow}>
          <Text style={s.addr}>{[c?.name, c?.street, [c?.postal_code, c?.city].filter(Boolean).join(" ")].filter(Boolean).join("\n")}</Text>
          <View style={s.meta}>
            {[["Rapport-Nr.", inv.number], ["Kunden-Nr.", c?.number ?? ""], ["Datum", fmtDate(inv.approved_at ?? inv.created_at)], ["Zeitraum", `${fmtDate(inv.period_start)} – ${fmtDate(inv.period_end)}`]].map(([k, v]) => (
              <View key={k} style={s.metaRow}><Text style={s.metaKey}>{k}</Text><Text>{v}</Text></View>
            ))}
          </View>
        </View>
        <Text style={s.title}>Leistungsrapport{inv.status === "entwurf" ? " (Entwurf)" : inv.status === "storniert" ? " (storniert)" : ""}</Text>
        <Text style={s.sub}>Erbrachte Leistungen im Zeitraum {fmtDate(inv.period_start)} bis {fmtDate(inv.period_end)}. Zeiten gerundet auf {inv.rounding_minutes} Minuten.</Text>
        <View style={s.th} fixed>
          <Text style={s.cDate}>Datum</Text><Text style={s.cDesc}>Leistung</Text><Text style={s.cWho}>Mitarbeitende</Text><Text style={s.cTime}>Zeit</Text>
          {withAmounts && <><Text style={s.cRate}>Ansatz</Text><Text style={s.cAmt}>CHF</Text></>}
        </View>
        {invoiceGroups(lines).map(([g, ls]) => (
          <View key={g}>
            <Text style={s.group}>{g}</Text>
            {ls.map((l) => (
              <View key={l.id} style={s.tr} wrap={false}>
                <Text style={s.cDate}>{l.entry_date ? fmtDate(l.entry_date) : ""}</Text>
                <Text style={s.cDesc}>{l.description}</Text>
                <Text style={s.cWho}>{l.employee_name ?? ""}</Text>
                <Text style={s.cTime}>{l.billed_minutes ? fmtMinutes(l.billed_minutes) : ""}</Text>
                {withAmounts && <><Text style={s.cRate}>{l.rate_chf ? fmtChf(l.rate_chf).replace("CHF", "").trim() : ""}</Text><Text style={s.cAmt}>{fmtChf(l.amount_chf).replace("CHF", "").trim()}</Text></>}
              </View>
            ))}
          </View>
        ))}
        <View style={s.totals} wrap={false}>
          <View style={s.tRow}><Text>Total Zeit</Text><Text>{fmtMinutes(inv.total_minutes)}</Text></View>
          {withAmounts && <>
            {invoiceTotals(inv).map(([k, v]) => <View key={k} style={s.tRow}><Text>{k}</Text><Text>{fmtChf(v)}</Text></View>)}
            <View style={s.tRow}><Text>MWST {String(inv.vat_rate).replace(".", ",")} %</Text><Text>{fmtChf(inv.vat_chf)}</Text></View>
            <View style={s.tGrand}><Text>Total inkl. MWST</Text><Text>{fmtChf(inv.total_chf)}</Text></View>
          </>}
        </View>
        {(inv.notes || (withAmounts && settings)) && (
          <View style={s.notes}>
            {inv.notes ? <Text>{inv.notes}</Text> : null}
            {withAmounts && settings ? <Text style={{ marginTop: 6, color: "#57606a" }}>Zahlbar innert {settings.payment_terms_days} Tagen{settings.bank_iban ? ` auf IBAN ${settings.bank_iban}` : ""}. Die Rechnung folgt separat aus der Buchhaltung.</Text> : null}
          </View>
        )}
        <View style={s.foot} fixed>
          <Text>Arca-IT AG · Leistungsrapport {inv.number}</Text>
          <Text render={({ pageNumber, totalPages }) => `Seite ${pageNumber} von ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function renderInvoicePdf(data: Inv, withAmounts: boolean) {
  return renderToBuffer(<InvoiceDoc data={data} withAmounts={withAmounts} />);
}
