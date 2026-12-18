import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, Star, Clock, AlertCircle } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { docOverview, searchDocs } from "@/lib/data/doc-overview";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress, EmptyState } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { DocHits } from "@/components/docs/search-results";
import { DOC_STATUS } from "@/lib/labels";
import { fmtDate, fmtRelative } from "@/lib/format";

export const metadata = { title: "Dokumentation" };

type SP = { q?: string; bereich?: string; tag?: string; status?: string; kunde?: string };

export default async function Docs({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await requireStaff("docs.view");
  const sp = await searchParams;
  if (sp.kunde && !sp.q && !sp.tag && !sp.status) redirect(`/kunden/${encodeURIComponent(sp.kunde)}/dokumentation`);
  const searching = !!(sp.q?.trim() || sp.tag || sp.status);
  const ov = await docOverview(s.id);
  const hits = searching ? await searchDocs({ ...sp, bereich: s.permissions.has("kb.view") ? sp.bereich : "kunden" }) : [];

  return (
    <>
      <PageHeader title="Dokumentation" description="IT-Dokumentation aller Kunden und interne Wissensdatenbank" />
      <form className="mb-5 flex flex-wrap items-center gap-2" action="/dokumentation">
        <div className="relative min-w-[260px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input name="q" defaultValue={sp.q} placeholder="Volltextsuche in Titel, Inhalt und Tags" className="pl-8" aria-label="Dokumentation durchsuchen" />
        </div>
        <Select name="bereich" defaultValue={sp.bereich ?? ""} className="w-[calc(50%-0.25rem)] sm:w-[150px]" aria-label="Bereich">
          <option value="">Alle Bereiche</option>
          <option value="kunden">Kundendokumentation</option>
          {s.permissions.has("kb.view") && <option value="wissen">Wissensdatenbank</option>}
        </Select>
        <Select name="kunde" defaultValue={sp.kunde ?? ""} className="w-[calc(50%-0.25rem)] sm:w-[180px]" aria-label="Kunde">
          <option value="">Alle Kunden</option>
          {ov.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select name="status" defaultValue={sp.status ?? ""} className="w-[calc(50%-0.25rem)] sm:w-[140px]" aria-label="Status">
          <option value="">Alle Status</option>
          {Object.entries(DOC_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        {sp.tag && <input type="hidden" name="tag" value={sp.tag} />}
        <Button type="submit" variant="primary">Suchen</Button>
        {searching && <Link href="/dokumentation" className="text-sm text-muted hover:text-fg">Zurücksetzen</Link>}
      </form>

      {searching ? (
        <Card className="overflow-hidden">
          <CardHeader title={`${hits.length}${hits.length === 100 ? "+" : ""} Treffer`} description={sp.tag ? `Tag: ${sp.tag}` : undefined} />
          {hits.length ? <div className="border-t border-border"><DocHits hits={hits} /></div> : <EmptyState icon={<Search />} title="Keine Dokumente gefunden" description="Versuchen Sie andere Begriffe oder entfernen Sie Filter." />}
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="overflow-hidden">
            <CardHeader title="Kunden" description="Vollständigkeit der Pflichtdokumentation" />
            <div className="overflow-x-auto"><table className="w-full border-t border-border text-sm">
              <thead className="bg-surface-2 text-left text-xs text-subtle">
                <tr>
                  <th className="px-4 py-2 font-medium">Kunde</th>
                  <th className="hidden px-4 py-2 font-medium sm:table-cell">Dokumente</th>
                  <th className="w-[34%] px-4 py-2 font-medium">Vollständigkeit</th>
                  <th className="hidden px-4 py-2 font-medium md:table-cell">Zuletzt geändert</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ov.customers.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-2">
                    <td className="px-4 py-2.5">
                      <Link href={`/kunden/${c.id}/dokumentation`} className="font-medium hover:text-brand">{c.name}</Link>
                      <div className="text-xs text-subtle">{c.number}{c.is_internal && " · intern"}</div>
                    </td>
                    <td className="hidden px-4 py-2.5 tabular text-muted sm:table-cell">{c.docs}</td>
                    <td className="px-4 py-2.5">
                      {c.pct === null ? (
                        <span className="text-xs text-subtle">Keine Vorgaben</span>
                      ) : (
                        <div className="flex items-center gap-3">
                          <Progress value={c.pct} tone={c.pct >= 80 ? "green" : c.pct >= 50 ? "amber" : "brand"} className="flex-1" />
                          <span className="w-10 text-right text-xs tabular text-muted">{c.pct} %</span>
                        </div>
                      )}
                      {(c.missing > 0 || c.review > 0) && (
                        <div className="mt-1 text-xs text-subtle">{[c.missing && `${c.missing} fehlend`, c.review && `${c.review} zu überprüfen`].filter(Boolean).join(", ")}</div>
                      )}
                    </td>
                    <td className="hidden px-4 py-2.5 text-xs text-muted md:table-cell">{c.last ? fmtRelative(c.last) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader title={<span className="flex items-center gap-1.5"><Star className="size-4 text-subtle" /> Favoriten</span>} />
              {ov.favorites.length ? (
                <ul className="border-t border-border py-1">
                  {ov.favorites.map((f) => (
                    <li key={f.id}>
                      <Link href={f.space === "kb" ? `/wissen/${f.id}` : `/dokumentation/${f.id}`} className="flex items-baseline gap-2 px-4 py-1.5 text-sm hover:bg-surface-2">
                        <span className="min-w-0 flex-1 truncate">{f.title}</span>
                        <span className="shrink-0 text-xs text-subtle">{f.customers?.name ?? "Wissen"}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t border-border px-4 py-3 text-sm text-subtle">Markieren Sie Dokumente mit dem Stern, um sie hier zu sehen.</p>
              )}
            </Card>
            <Card>
              <CardHeader title={<span className="flex items-center gap-1.5"><AlertCircle className="size-4 text-subtle" /> Überprüfung fällig</span>} />
              {ov.due.length ? (
                <ul className="border-t border-border py-1">
                  {ov.due.map((d) => (
                    <li key={d.id}>
                      <Link href={d.space === "kb" ? `/wissen/${d.id}` : `/dokumentation/${d.id}`} className="flex items-baseline gap-2 px-4 py-1.5 text-sm hover:bg-surface-2">
                        <span className="min-w-0 flex-1 truncate">{d.title}</span>
                        <span className="shrink-0 text-xs text-subtle">seit {fmtDate(new Date(d.dueAt).toISOString())}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border-t border-border px-4 py-3 text-sm text-subtle">Alle Dokumente sind aktuell.</p>
              )}
            </Card>
            <Card>
              <CardHeader title={<span className="flex items-center gap-1.5"><Clock className="size-4 text-subtle" /> Zuletzt geändert</span>} />
              <div className="border-t border-border"><DocHits hits={ov.recent.slice(0, 6).map((h) => ({ ...h, excerpt: "" }))} /></div>
            </Card>
            {ov.tags.length > 0 && (
              <Card>
                <CardHeader title="Tags" />
                <div className="flex flex-wrap gap-1.5 border-t border-border p-4">
                  {ov.tags.map((t) => (
                    <Link key={t} href={`/dokumentation?tag=${encodeURIComponent(t)}`}><Badge tone="gray">{t}</Badge></Link>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
