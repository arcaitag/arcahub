import Link from "next/link";
import { BookOpen, FileText, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { DOC_STATUS } from "@/lib/labels";
import { fmtRelative } from "@/lib/format";
import type { DocHit } from "@/lib/data/doc-overview";

export function DocHits({ hits, showCustomer = true }: { hits: DocHit[]; showCustomer?: boolean }) {
  return (
    <ul className="divide-y divide-border">
      {hits.map((d) => (
        <li key={d.id}>
          <Link href={d.space === "kb" ? `/wissen/${d.id}` : `/dokumentation/${d.id}`} className="group flex gap-3 px-4 py-3 hover:bg-surface-2">
            {d.space === "kb" ? <BookOpen className="mt-0.5 size-4 shrink-0 text-subtle" /> : <FileText className="mt-0.5 size-4 shrink-0 text-subtle" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium group-hover:text-brand">{d.title}</span>
                {d.status !== "aktuell" && <Badge tone={DOC_STATUS[d.status]?.tone}>{DOC_STATUS[d.status]?.label}</Badge>}
                {d.shared_with_customer && <Share2 className="size-3.5 shrink-0 text-[var(--tone-green-fg)]" aria-label="Im Kundenportal freigegeben" />}
              </div>
              {d.excerpt && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{d.excerpt}</p>}
              <p className="mt-1 text-xs text-subtle">
                {showCustomer && (d.space === "kb" ? "Wissensdatenbank" : d.customer?.name)}
                {showCustomer && " · "}
                {fmtRelative(d.updated_at)}
                {d.tags.length > 0 && ` · ${d.tags.slice(0, 5).join(", ")}`}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
