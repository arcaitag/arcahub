import "server-only";
import { createClient } from "@/lib/supabase/server";

export type DocHit = { id: string; title: string; space: "customer" | "kb"; status: string; tags: string[]; updated_at: string; excerpt: string; customer: { id: string; name: string } | null; shared_with_customer: boolean };

const SEL = "id, title, space, status, tags, updated_at, content_text, shared_with_customer, customers(id, name)";
type Raw = Omit<DocHit, "excerpt" | "customer"> & { content_text: string; customers: { id: string; name: string } | null };

function excerpt(text: string, q?: string) {
  const t = text.replace(/\s+/g, " ").trim();
  if (!q) return t.slice(0, 180);
  const word = q.split(/\s+/).find((w) => w.length > 2)?.toLowerCase();
  const i = word ? t.toLowerCase().indexOf(word) : -1;
  const start = i > 60 ? i - 60 : 0;
  return (start ? "… " : "") + t.slice(start, start + 200);
}
const map = (rows: Raw[], q?: string): DocHit[] => rows.map(({ content_text, customers, ...d }) => ({ ...d, customer: customers, excerpt: excerpt(content_text ?? "", q) }));

export async function searchDocs(f: { q?: string; bereich?: string; tag?: string; status?: string; kunde?: string }) {
  const supabase = await createClient();
  let q = supabase.from("documents").select(SEL).is("archived_at", null).limit(100);
  if (f.bereich === "kunden") q = q.eq("space", "customer");
  if (f.bereich === "wissen") q = q.eq("space", "kb");
  if (f.kunde) q = q.eq("customer_id", f.kunde);
  if (f.tag) q = q.contains("tags", [f.tag.toLowerCase()]);
  if (f.status) q = q.eq("status", f.status);
  const term = f.q?.trim();
  if (term) {
    const fts = await q.textSearch("search", term, { type: "websearch", config: "german" }).order("updated_at", { ascending: false });
    let rows = (fts.data ?? []) as unknown as Raw[];
    if (rows.length < 5) {
      // Teilwort-Suche im Titel als Ergänzung
      let q2 = supabase.from("documents").select(SEL).is("archived_at", null).ilike("title", `%${term.replace(/[%_\\]/g, "")}%`).limit(30);
      if (f.bereich === "kunden") q2 = q2.eq("space", "customer");
      if (f.bereich === "wissen") q2 = q2.eq("space", "kb");
      if (f.kunde) q2 = q2.eq("customer_id", f.kunde);
      const seen = new Set(rows.map((r) => r.id));
      rows = [...rows, ...(((await q2).data ?? []) as unknown as Raw[]).filter((r) => !seen.has(r.id))];
    }
    return map(rows, term);
  }
  const { data } = await q.order("updated_at", { ascending: false });
  return map((data ?? []) as unknown as Raw[]);
}

export async function docOverview(userId: string) {
  const supabase = await createClient();
  const [customers, reqs, counts, favs, recent, due, tags] = await Promise.all([
    supabase.from("customers").select("id, name, number, is_internal").is("archived_at", null).order("is_internal", { ascending: false }).order("name"),
    supabase.from("doc_requirement_status").select("customer_id, status"),
    supabase.from("documents").select("customer_id, updated_at").eq("space", "customer").is("archived_at", null),
    supabase.from("favorites").select("documents(id, title, space, customers(name))").eq("user_id", userId).order("created_at", { ascending: false }).limit(12),
    supabase.from("documents").select(SEL).is("archived_at", null).order("updated_at", { ascending: false }).limit(8),
    supabase.from("documents").select("id, title, space, reviewed_at, updated_at, review_interval_days, customers(name)").is("archived_at", null).not("review_interval_days", "is", null).limit(500),
    supabase.from("documents").select("tags").is("archived_at", null).limit(1000),
  ]);
  const req = new Map<string, { ok: number; total: number; missing: number; review: number }>();
  for (const r of reqs.data ?? []) {
    if (r.status === "nicht_relevant") continue;
    const x = req.get(r.customer_id) ?? { ok: 0, total: 0, missing: 0, review: 0 };
    x.total++;
    if (r.status === "vollstaendig") x.ok++;
    if (r.status === "fehlt") x.missing++;
    if (r.status === "ueberpruefung") x.review++;
    req.set(r.customer_id, x);
  }
  const cnt = new Map<string, { n: number; last: string }>();
  for (const d of counts.data ?? []) {
    const x = cnt.get(d.customer_id!) ?? { n: 0, last: d.updated_at };
    x.n++;
    if (d.updated_at > x.last) x.last = d.updated_at;
    cnt.set(d.customer_id!, x);
  }
  const now = Date.now();
  const dueRows = ((due.data ?? []) as unknown as { id: string; title: string; space: string; reviewed_at: string | null; updated_at: string; review_interval_days: number; customers: { name: string } | null }[])
    .map((d) => ({ ...d, dueAt: new Date(d.reviewed_at ?? d.updated_at).getTime() + d.review_interval_days * 864e5 }))
    .filter((d) => d.dueAt < now)
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, 8);
  const tagCount = new Map<string, number>();
  for (const r of tags.data ?? []) for (const t of r.tags as string[]) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  return {
    customers: (customers.data ?? []).map((c) => {
      const r = req.get(c.id);
      return { ...c, pct: r && r.total ? Math.round((r.ok / r.total) * 100) : null, missing: r?.missing ?? 0, review: r?.review ?? 0, docs: cnt.get(c.id)?.n ?? 0, last: cnt.get(c.id)?.last ?? null };
    }),
    favorites: ((favs.data ?? []) as unknown as { documents: { id: string; title: string; space: string; customers: { name: string } | null } | null }[]).map((f) => f.documents!).filter(Boolean),
    recent: map((recent.data ?? []) as unknown as Raw[]),
    due: dueRows,
    tags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([t]) => t),
  };
}
