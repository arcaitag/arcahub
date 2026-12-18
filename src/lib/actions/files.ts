"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { storeFile } from "@/lib/server/files";
import type { ActionResult } from "@/lib/actions/util";

/** Allgemeine Kundendateien (intern, nie im Portal). */
export async function uploadCustomerFiles(customerId: string, fd: FormData): Promise<ActionResult> {
  const s = await assertStaff("customers.view");
  const cid = z.uuid().parse(customerId);
  const errors: string[] = [];
  let n = 0;
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 20) return { ok: false, error: "Höchstens 20 Dateien auf einmal" };
  for (const f of files) {
    const r = await storeFile(s.id, cid, "kunde", f, { is_internal: true });
    if (r.ok) n++;
    else errors.push(r.error);
  }
  revalidatePath(`/kunden/${cid}/dateien`);
  if (!n) return { ok: false, error: errors.join(", ") || "Keine Datei gewählt" };
  return { ok: true, message: errors.length ? `${n} hochgeladen, Fehler: ${errors.join(", ")}` : `${n} Datei${n === 1 ? "" : "en"} hochgeladen` };
}
