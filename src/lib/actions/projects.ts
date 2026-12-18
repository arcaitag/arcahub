"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, type ActionResult } from "@/lib/actions/util";

const uuid = z.uuid();
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal("")).transform((v) => v || null);
const optNum = z.union([z.number(), z.string()]).nullable().optional().transform((v, ctx) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/'/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) { ctx.addIssue({ code: "custom", message: "Ungültige Zahl" }); return z.NEVER; }
  return Math.round(n * 100) / 100;
});

const projectSchema = z.object({
  customer_id: uuid,
  name: z.string().trim().min(2, "Name fehlt").max(200),
  description: z.string().trim().max(5000).nullable().optional().transform((v) => v || null),
  lead_id: uuid.nullable().optional().transform((v) => v || null),
  status: z.enum(["geplant", "aktiv", "pausiert", "abgeschlossen", "abgebrochen"]),
  start_date: optDate, end_date: optDate, budget_hours: optNum,
});
export type ProjectInput = z.input<typeof projectSchema> & { members: string[]; fin?: { budget_chf?: string | number | null; fixed_price?: boolean } };

function rev(id?: string, customerId?: string) {
  revalidatePath("/projekte");
  if (id) revalidatePath(`/projekte/${id}`);
  if (customerId) revalidatePath(`/kunden/${customerId}/projekte`);
}

export async function saveProject(id: string | null, input: ProjectInput): Promise<ActionResult> {
  const s = await assertStaff();
  const p = projectSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (p.data.start_date && p.data.end_date && p.data.end_date < p.data.start_date) return { ok: false, error: "Das Enddatum liegt vor dem Start" };
  if (!id && !s.permissions.has("projects.manage")) return { ok: false, error: "Keine Berechtigung" };
  const supabase = await createClient();
  const q = id ? supabase.from("projects").update(p.data).eq("id", uuid.parse(id)) : supabase.from("projects").insert(p.data);
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  if (s.permissions.has("projects.manage")) {
    const members = z.array(uuid).max(50).parse(input.members ?? []);
    await supabase.from("project_members").delete().eq("project_id", data.id).not("user_id", "in", `(${members.length ? members.join(",") : "00000000-0000-0000-0000-000000000000"})`);
    if (members.length) await supabase.from("project_members").upsert(members.map((u) => ({ project_id: data.id, user_id: u })));
    if (input.fin && s.permissions.has("finance.revenue.view")) {
      const b = optNum.safeParse(input.fin.budget_chf);
      if (!b.success) return { ok: false, error: "Ungültiges Budget" };
      const { error: fe } = await supabase.from("project_financials").upsert({ project_id: data.id, budget_chf: b.data, fixed_price: !!input.fin.fixed_price, updated_at: new Date().toISOString() });
      if (fe) return { ok: false, error: friendlyError(fe.message) };
    }
  }
  rev(data.id, p.data.customer_id);
  return { ok: true, id: data.id };
}

const taskSchema = z.object({
  title: z.string().trim().min(1, "Titel fehlt").max(300),
  description: z.string().trim().max(5000).nullable().optional().transform((v) => v || null),
  status: z.enum(["offen", "in_arbeit", "review", "erledigt"]),
  is_milestone: z.boolean(),
  assignee_id: uuid.nullable().optional().transform((v) => v || null),
  due_date: optDate,
  estimate_hours: optNum,
});
export type TaskInput = z.input<typeof taskSchema>;

export async function saveTask(projectId: string, id: string | null, input: TaskInput): Promise<ActionResult> {
  await assertStaff("projects.view");
  const p = taskSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const pid = uuid.parse(projectId);
  const q = id
    ? supabase.from("project_tasks").update(p.data).eq("id", uuid.parse(id)).eq("project_id", pid)
    : supabase.from("project_tasks").insert({ ...p.data, project_id: pid, sort: Date.now() % 1_000_000_000 });
  const { data, error } = await q.select("id").single();
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(pid);
  return { ok: true, id: data.id };
}

export async function moveTask(projectId: string, id: string, status: string, sort: number): Promise<ActionResult> {
  await assertStaff("projects.view");
  const st = z.enum(["offen", "in_arbeit", "review", "erledigt"]).parse(status);
  const supabase = await createClient();
  const { error } = await supabase.from("project_tasks").update({ status: st, sort: z.number().int().parse(Math.round(sort)) }).eq("id", uuid.parse(id)).eq("project_id", uuid.parse(projectId));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(projectId);
  return { ok: true };
}

export async function deleteTask(projectId: string, id: string): Promise<ActionResult> {
  await assertStaff("projects.view");
  const supabase = await createClient();
  const { error } = await supabase.from("project_tasks").delete().eq("id", uuid.parse(id)).eq("project_id", uuid.parse(projectId));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(projectId);
  return { ok: true };
}

export async function archiveProject(id: string): Promise<ActionResult> {
  await assertStaff("projects.manage");
  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(id));
  if (error) return { ok: false, error: friendlyError(error.message) };
  rev(id);
  return { ok: true };
}
