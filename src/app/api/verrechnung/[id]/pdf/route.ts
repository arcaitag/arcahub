import { type NextRequest } from "next/server";
import { getInvoice } from "@/lib/data/billing";
import { createClient } from "@/lib/supabase/server";
import { renderInvoicePdf } from "@/lib/server/invoice-pdf";
import { billingSession, fileHeaders, forbidden } from "../../guard";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await billingSession())) return forbidden();
  const data = await getInvoice((await params).id);
  if (!data) return new Response("Nicht gefunden", { status: 404 });
  const withAmounts = req.nextUrl.searchParams.get("betraege") !== "nein";
  const supabase = await createClient();
  await supabase.rpc("log_export", { p_kind: withAmounts ? "rapport_pdf" : "rapport_pdf_ohne_betraege", p_count: data.lines.length, p_filter: { invoice: data.invoice.number }, p_financial: withAmounts });
  const buf = await renderInvoicePdf(data, withAmounts);
  return new Response(new Uint8Array(buf), { headers: fileHeaders("application/pdf", `${data.invoice.number}${withAmounts ? "" : "-ohne-betraege"}.pdf`) });
}
