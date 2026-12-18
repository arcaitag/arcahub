/** Gemeinsame Hilfsfunktionen für Tiptap-JSON (Server und Client). */
export type TNode = { type: string; attrs?: Record<string, unknown>; content?: TNode[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] };

const NODES = new Set([
  "doc", "paragraph", "text", "heading", "bulletList", "orderedList", "listItem", "taskList", "taskItem", "blockquote", "codeBlock", "horizontalRule",
  "hardBreak", "table", "tableRow", "tableHeader", "tableCell", "image",
]);
const MARKS = new Set(["bold", "italic", "strike", "code", "link", "underline", "highlight"]);
const FILE_SRC = /^\/api\/dateien\/[0-9a-f-]{36}$/i;
const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/(?!\/))/i;

/** Entfernt unbekannte Knoten/Attribute und unsichere Links. Liefert ein gültiges Dokument. */
export function sanitizeDoc(input: unknown, depth = 0): TNode {
  const walk = (n: unknown, d: number): TNode | null => {
    if (!n || typeof n !== "object" || d > 40) return null;
    const node = n as TNode;
    if (!NODES.has(node.type)) return null;
    const out: TNode = { type: node.type };
    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text) return null;
      out.text = node.text.slice(0, 100000);
      const marks = (node.marks ?? [])
        .filter((m) => MARKS.has(m?.type))
        .map((m) => {
          if (m.type !== "link") return { type: m.type };
          const href = String(m.attrs?.href ?? "");
          return SAFE_HREF.test(href) ? { type: "link", attrs: { href, target: href.startsWith("/") ? null : "_blank", rel: "noopener noreferrer nofollow" } } : null;
        })
        .filter(Boolean) as TNode["marks"];
      if (marks && marks.length) out.marks = marks;
      return out;
    }
    const a = node.attrs ?? {};
    if (node.type === "heading") out.attrs = { level: [1, 2, 3].includes(Number(a.level)) ? Number(a.level) : 2 };
    if (node.type === "orderedList") out.attrs = { start: Math.max(1, Math.min(9999, Number(a.start) || 1)) };
    if (node.type === "taskItem") out.attrs = { checked: !!a.checked };
    if (node.type === "codeBlock") out.attrs = { language: typeof a.language === "string" && /^[a-z0-9+#-]{1,20}$/i.test(a.language) ? a.language : null };
    if (node.type === "tableCell" || node.type === "tableHeader") out.attrs = { colspan: Math.min(20, Number(a.colspan) || 1), rowspan: Math.min(50, Number(a.rowspan) || 1), colwidth: null };
    if (node.type === "image") {
      const src = String(a.src ?? "");
      if (!FILE_SRC.test(src)) return null;
      out.attrs = { src, alt: typeof a.alt === "string" ? a.alt.slice(0, 200) : null, title: null };
      return out;
    }
    if (Array.isArray(node.content)) {
      const kids = node.content.map((c) => walk(c, d + 1)).filter(Boolean) as TNode[];
      if (kids.length) out.content = kids;
    }
    return out;
  };
  const doc = walk(input, depth);
  if (!doc || doc.type !== "doc") return { type: "doc", content: [] };
  return doc;
}

/** Klartext für Suche, Prüfung auf Zugangsdaten und Vorschau. */
export function docToText(n: TNode | undefined): string {
  if (!n) return "";
  if (n.type === "text") return n.text ?? "";
  const inner = (n.content ?? []).map(docToText).join(n.type === "tableRow" ? " | " : "");
  const block = ["paragraph", "heading", "listItem", "taskItem", "codeBlock", "blockquote", "tableRow"].includes(n.type);
  return block ? inner + "\n" : inner;
}

export function docFileIds(n: TNode | undefined, acc = new Set<string>()): Set<string> {
  if (!n) return acc;
  if (n.type === "image" && typeof n.attrs?.src === "string") acc.add(n.attrs.src.split("/").pop()!);
  for (const c of n.content ?? []) docFileIds(c, acc);
  return acc;
}

export const SECRET_PATTERN = /(passwor[dt]|kennwort|pwd|passphrase|secret|api[_ -]?key|private key)\s*[:=]\s*\S{4,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/i;
