"use client";
import * as React from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { createLowlight } from "lowlight";
import bash from "highlight.js/lib/languages/bash";
import powershell from "highlight.js/lib/languages/powershell";
import json from "highlight.js/lib/languages/json";
import yaml from "highlight.js/lib/languages/yaml";
import ini from "highlight.js/lib/languages/ini";
import xml from "highlight.js/lib/languages/xml";
import sql from "highlight.js/lib/languages/sql";
import {
  Bold, Italic, Strikethrough, Code, Heading1, Heading2, Heading3, List, ListOrdered, ListChecks, Quote, Minus, Table as TableIcon, ImagePlus, Paperclip,
  Link2, Undo2, Redo2, SquareCode, Rows3, Columns3, Trash2, Underline as UnderlineIcon, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Tooltip } from "@/components/ui/menu";
import { Modal } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { TNode } from "@/lib/tiptap-schema";

const lowlight = createLowlight();
lowlight.register({ bash, powershell, json, yaml, ini, xml, sql });

export function buildExtensions(editable: boolean, placeholder?: string) {
  return [
    StarterKit.configure({
      codeBlock: false,
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: !editable, autolink: true, protocols: ["https", "http", "mailto", "tel"], HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
    }),
    Image.configure({ inline: false, allowBase64: false }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    CodeBlockLowlight.configure({ lowlight, defaultLanguage: null }),
    ...(placeholder ? [Placeholder.configure({ placeholder })] : []),
  ];
}

function Btn({ on, onClick, label, children, disabled }: { on?: boolean; onClick: () => void; label: string; children: React.ReactNode; disabled?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={on}
        className={cn("flex size-7 items-center justify-center rounded text-muted hover:bg-surface-3 hover:text-fg disabled:opacity-40 [&_svg]:size-4", on && "bg-surface-3 text-fg")}
      >
        {children}
      </button>
    </Tooltip>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px bg-border" />;

function Toolbar({ editor, onUpload, uploading }: { editor: Editor; onUpload: (f: File, kind: "image" | "file") => void; uploading: boolean }) {
  const imgRef = React.useRef<HTMLInputElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => {
    editor.on("transaction", force);
    return () => {
      editor.off("transaction", force);
    };
  }, [editor]);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const linkValid = /^(https?:\/\/[^\s]+\.[^\s]+|mailto:[^\s]+@[^\s]+|tel:[+\d\s]+|\/[^\s]*)$/i.test(linkUrl.trim());
  const applyLink = () => {
    if (!linkValid) return;
    editor.chain().focus().extendMarkRange("link").setLink({ href: linkUrl.trim() }).run();
    setLinkOpen(false);
  };
  const c = () => editor.chain().focus();
  const inTable = editor.isActive("table");
  return (
    <div className="sticky top-14 z-10 flex flex-wrap items-center gap-0.5 border-b border-border bg-surface/95 px-2 py-1.5 backdrop-blur">
      <Btn label="Rückgängig (Ctrl+Z)" onClick={() => c().undo().run()} disabled={!editor.can().undo()}><Undo2 /></Btn>
      <Btn label="Wiederholen" onClick={() => c().redo().run()} disabled={!editor.can().redo()}><Redo2 /></Btn>
      <Sep />
      <Btn label="Überschrift 1" on={editor.isActive("heading", { level: 1 })} onClick={() => c().toggleHeading({ level: 1 }).run()}><Heading1 /></Btn>
      <Btn label="Überschrift 2" on={editor.isActive("heading", { level: 2 })} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 /></Btn>
      <Btn label="Überschrift 3" on={editor.isActive("heading", { level: 3 })} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 /></Btn>
      <Sep />
      <Btn label="Fett (Ctrl+B)" on={editor.isActive("bold")} onClick={() => c().toggleBold().run()}><Bold /></Btn>
      <Btn label="Kursiv (Ctrl+I)" on={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}><Italic /></Btn>
      <Btn label="Unterstrichen (Ctrl+U)" on={editor.isActive("underline")} onClick={() => c().toggleUnderline().run()}><UnderlineIcon /></Btn>
      <Btn label="Durchgestrichen" on={editor.isActive("strike")} onClick={() => c().toggleStrike().run()}><Strikethrough /></Btn>
      <Btn label="Code" on={editor.isActive("code")} onClick={() => c().toggleCode().run()}><Code /></Btn>
      <Btn
        label="Link"
        on={editor.isActive("link")}
        onClick={() => {
          if (editor.isActive("link")) return c().unsetLink().run();
          setLinkUrl("https://");
          setLinkOpen(true);
        }}
      >
        <Link2 />
      </Btn>
      <Sep />
      <Btn label="Aufzählung" on={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}><List /></Btn>
      <Btn label="Nummerierung" on={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}><ListOrdered /></Btn>
      <Btn label="Checkliste" on={editor.isActive("taskList")} onClick={() => c().toggleTaskList().run()}><ListChecks /></Btn>
      <Btn label="Zitat / Hinweis" on={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}><Quote /></Btn>
      <Btn label="Codeblock" on={editor.isActive("codeBlock")} onClick={() => c().toggleCodeBlock().run()}><SquareCode /></Btn>
      <Btn label="Trennlinie" onClick={() => c().setHorizontalRule().run()}><Minus /></Btn>
      <Sep />
      <Btn label="Tabelle einfügen" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon /></Btn>
      {inTable && (
        <>
          <Btn label="Zeile hinzufügen" onClick={() => c().addRowAfter().run()}><Rows3 /></Btn>
          <Btn label="Spalte hinzufügen" onClick={() => c().addColumnAfter().run()}><Columns3 /></Btn>
          <Btn label="Zeile löschen" onClick={() => c().deleteRow().run()}><Minus /></Btn>
          <Btn label="Tabelle löschen" onClick={() => c().deleteTable().run()}><Trash2 /></Btn>
        </>
      )}
      <Sep />
      <Btn label="Bild einfügen" onClick={() => imgRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}</Btn>
      <Btn label="Datei anhängen" onClick={() => fileRef.current?.click()} disabled={uploading}><Paperclip /></Btn>
      <input ref={imgRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f, "image"); e.target.value = ""; }} />
      <input ref={fileRef} type="file" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f, "file"); e.target.value = ""; }} />
      <Modal
        open={linkOpen}
        onOpenChange={setLinkOpen}
        title="Link einfügen"
        description="Erlaubt sind Webadressen (https), E-Mail (mailto:), Telefon (tel:) und interne Pfade wie /tickets/1042."
        footer={
          <>
            <Button variant="ghost" onClick={() => setLinkOpen(false)}>Abbrechen</Button>
            <Button variant="primary" disabled={!linkValid} onClick={applyLink}>Einfügen</Button>
          </>
        }
      >
        <Input autoFocus value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } }} aria-label="Adresse" />
      </Modal>
    </div>
  );
}

export type SaveState = { state: "idle" | "saving" | "saved" | "error"; at?: string; error?: string };

export function DocEditor({
  content, editable, onChange, upload, placeholder = "Schreiben Sie hier … Passwörter gehören nicht in die Dokumentation, nur der Verweis auf den Passwortmanager.",
}: {
  content: TNode; editable: boolean; onChange?: (json: TNode) => void; upload?: (f: File) => Promise<{ id: string; name: string; mime: string } | null>; placeholder?: string;
}) {
  const [uploading, setUploading] = React.useState(false);
  const uploadRef = React.useRef(upload);
  uploadRef.current = upload;
  const changeRef = React.useRef(onChange);
  changeRef.current = onChange;

  const doUpload = React.useCallback(async (editor: Editor, f: File, kind: "image" | "file") => {
    if (!uploadRef.current) return;
    setUploading(true);
    try {
      const r = await uploadRef.current(f);
      if (!r) return;
      if (kind === "image" && r.mime.startsWith("image/")) editor.chain().focus().setImage({ src: `/api/dateien/${r.id}`, alt: r.name }).run();
      else editor.chain().focus().insertContent({ type: "text", text: r.name, marks: [{ type: "link", attrs: { href: `/api/dateien/${r.id}?download=1` } }] }).insertContent(" ").run();
    } finally {
      setUploading(false);
    }
  }, []);

  const editor = useEditor({
    extensions: buildExtensions(editable, editable ? placeholder : undefined),
    content,
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: cn("prose-doc min-h-[50vh] outline-none", editable ? "px-6 py-6 sm:px-10" : "") },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (!files.length || !editable) return false;
        event.preventDefault();
        for (const f of files) doUpload(editorRef.current!, new File([f], `Bild-${Date.now()}.png`, { type: f.type }), "image");
        return true;
      },
      handleDrop: (_view, event) => {
        const files = Array.from((event as DragEvent).dataTransfer?.files ?? []);
        if (!files.length || !editable) return false;
        event.preventDefault();
        for (const f of files) doUpload(editorRef.current!, f, f.type.startsWith("image/") ? "image" : "file");
        return true;
      },
    },
    onUpdate: ({ editor }) => changeRef.current?.(editor.getJSON() as TNode),
  });
  const editorRef = React.useRef<Editor | null>(null);
  editorRef.current = editor;

  if (!editor) return <div className="min-h-[50vh] animate-pulse rounded-md bg-surface-2" />;
  return (
    <div>
      {editable && <Toolbar editor={editor} uploading={uploading} onUpload={(f, k) => doUpload(editor, f, k).catch(() => toast.error("Upload fehlgeschlagen"))} />}
      <EditorContent editor={editor} />
    </div>
  );
}
