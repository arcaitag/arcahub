import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Folder = { id: string; parent_id: string | null; name: string; sort: number; restricted_role_ids: string[]; archived_at: string | null };
export type DocListItem = { id: string; title: string; folder_id: string | null; status: string; tags: string[]; updated_at: string; shared_with_customer: boolean; updated_by_name: string | null; linked?: boolean };

export async function getFolders(space: "customer" | "kb", customerId: string | null, includeArchived = false) {
  const supabase = await createClient();
  let q = supabase.from("doc_folders").select("id, parent_id, name, sort, restricted_role_ids, archived_at").eq("space", space).order("sort").order("name");
  q = space === "kb" ? q.is("customer_id", null) : q.eq("customer_id", customerId!);
  if (!includeArchived) q = q.is("archived_at", null);
  const { data } = await q;
  return (data ?? []) as Folder[];
}

export async function getDocsInSpace(space: "customer" | "kb", customerId: string | null) {
  const supabase = await createClient();
  let q = supabase.from("documents").select("id, title, folder_id, status, tags, updated_at, shared_with_customer, editor:profiles!documents_updated_by_fkey(full_name)").eq("space", space).is("archived_at", null).order("title");
  q = space === "kb" ? q : q.eq("customer_id", customerId!);
  const { data } = await q;
  const docs: DocListItem[] = ((data ?? []) as unknown as (DocListItem & { editor: { full_name: string } | null })[]).map(({ editor, ...d }) => ({ ...d, updated_by_name: editor?.full_name ?? null }));
  if (space === "customer") {
    // Eingebundene Wissensartikel (ohne Duplikat)
    const folderIds = (await getFolders("customer", customerId)).map((f) => f.id);
    if (folderIds.length) {
      const { data: links } = await supabase.from("folder_kb_links").select("folder_id, documents(id, title, status, tags, updated_at)").in("folder_id", folderIds);
      for (const l of (links ?? []) as unknown as { folder_id: string; documents: { id: string; title: string; status: string; tags: string[]; updated_at: string } | null }[]) {
        if (l.documents) docs.push({ ...l.documents, folder_id: l.folder_id, shared_with_customer: false, updated_by_name: null, linked: true });
      }
    }
  }
  return docs;
}

export function folderPath(folders: Folder[], id: string | null) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: Folder[] = [];
  let cur = id ? byId.get(id) : undefined;
  let guard = 0;
  while (cur && guard++ < 50) {
    path.unshift(cur);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return path;
}

export async function getDocument(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("documents")
    .select("*, customers(id, name, number), creator:profiles!documents_created_by_fkey(full_name), editor:profiles!documents_updated_by_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (!d) return null;
  const [links, backlinks, versions, fav, folders] = await Promise.all([
    supabase.from("document_links").select("id, target_type, target_id").eq("document_id", id),
    supabase.from("document_links").select("document_id, documents(id, title, space)").eq("target_type", "document").eq("target_id", id),
    supabase.from("document_versions").select("id, version, title, created_at, author:profiles!document_versions_created_by_fkey(full_name)").eq("document_id", id).order("version", { ascending: false }).limit(50),
    supabase.from("favorites").select("document_id").eq("document_id", id).maybeSingle(),
    getFolders(d.space, d.customer_id),
  ]);
  const ls = links.data ?? [];
  const ids = (t: string) => ls.filter((l) => l.target_type === t).map((l) => l.target_id);
  const [tk, as, pj, dc] = await Promise.all([
    ids("ticket").length ? supabase.from("tickets").select("id, number, subject").in("id", ids("ticket")) : { data: [] },
    ids("asset").length ? supabase.from("assets").select("id, name, inventory_number").in("id", ids("asset")) : { data: [] },
    ids("project").length ? supabase.from("projects").select("id, number, name").in("id", ids("project")) : { data: [] },
    ids("document").length ? supabase.from("documents").select("id, title, space").in("id", ids("document")) : { data: [] },
  ]);
  return {
    doc: d as Record<string, unknown> & {
      id: string; space: "customer" | "kb"; customer_id: string | null; folder_id: string | null; title: string; content: unknown; tags: string[]; status: string;
      shared_with_customer: boolean; review_interval_days: number | null; reviewed_at: string | null; version: number; created_at: string; updated_at: string; archived_at: string | null;
      customers: { id: string; name: string; number: string } | null; creator: { full_name: string } | null; editor: { full_name: string } | null;
    },
    links: {
      ticket: ((tk.data ?? []) as { id: string; number: number; subject: string }[]).map((t) => ({ id: t.id, label: `ARCA-${t.number} ${t.subject}`, href: `/tickets/${t.number}` })),
      asset: ((as.data ?? []) as { id: string; name: string; inventory_number: string }[]).map((a) => ({ id: a.id, label: a.name, hint: a.inventory_number, href: `/inventar/${a.id}` })),
      project: ((pj.data ?? []) as { id: string; number: string; name: string }[]).map((p) => ({ id: p.id, label: `${p.number} ${p.name}`, href: `/projekte/${p.id}` })),
      document: ((dc.data ?? []) as { id: string; title: string; space: string }[]).map((x) => ({ id: x.id, label: x.title, href: x.space === "kb" ? `/wissen/${x.id}` : `/dokumentation/${x.id}` })),
    },
    backlinks: ((backlinks.data ?? []) as unknown as { documents: { id: string; title: string; space: string } | null }[]).map((b) => b.documents!).filter(Boolean),
    versions: ((versions.data ?? []) as unknown as { id: string; version: number; title: string; created_at: string; author: { full_name: string } | null }[]),
    favorite: !!fav.data,
    path: folderPath(folders, d.folder_id),
    folders,
  };
}
