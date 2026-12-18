"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { devRoleSwitchEnabled, env } from "@/lib/env";

export type FormState = { error?: string; ok?: boolean; data?: Record<string, string> } | undefined;

function safeNext(next: FormDataEntryValue | null) {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

const loginSchema = z.object({ email: z.email("Bitte eine gültige E-Mail-Adresse eingeben"), password: z.string().min(1, "Bitte Passwort eingeben") });

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Anmeldung fehlgeschlagen. Bitte E-Mail und Passwort prüfen." };
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect(`/anmelden/mfa?weiter=${encodeURIComponent(safeNext(formData.get("weiter")))}`);
  redirect(safeNext(formData.get("weiter")));
}

export async function signInWithMicrosoft(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "azure",
    options: { redirectTo: `${env.appUrl}/auth/callback?weiter=${encodeURIComponent(safeNext(formData.get("weiter")))}`, scopes: "email openid profile" },
  });
  if (error || !data.url) redirect("/anmelden?fehler=sso");
  redirect(data.url);
}

export async function verifyMfa(_: FormState, formData: FormData): Promise<FormState> {
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Bitte den 6-stelligen Code eingeben." };
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp?.find((f) => f.status === "verified");
  if (!factor) return { error: "Kein Authentifikator eingerichtet." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: "Der Code ist ungültig oder abgelaufen." };
  redirect(safeNext(formData.get("weiter")));
}

export async function startMfaEnrollment(): Promise<{ factorId?: string; qr?: string; secret?: string; error?: string }> {
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `ARCA Hub ${new Date().toISOString().slice(0, 10)}` });
  if (error || !data) return { error: "Einrichtung nicht möglich. Bitte erneut versuchen." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmMfaEnrollment(_: FormState, formData: FormData): Promise<FormState> {
  const factorId = String(formData.get("factorId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Bitte den 6-stelligen Code eingeben." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: "Der Code ist ungültig. Bitte erneut versuchen." };
  return { ok: true };
}

const pwSchema = z
  .object({ password: z.string().min(12, "Mindestens 12 Zeichen").regex(/[A-Z]/, "Mindestens ein Grossbuchstabe").regex(/[a-z]/, "Mindestens ein Kleinbuchstabe").regex(/\d/, "Mindestens eine Ziffer"), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Die Passwörter stimmen nicht überein", path: ["confirm"] });

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = pwSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Das Passwort konnte nicht geändert werden." };
  await supabase.rpc("clear_must_change_password");
  if (formData.get("stay")) return { ok: true };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/anmelden");
}

/** Freier Rollenwechsel – ausschliesslich in Entwicklungs- und Testumgebungen. */
export async function devLoginAs(formData: FormData) {
  if (!devRoleSwitchEnabled()) redirect("/anmelden");
  const email = String(formData.get("email") ?? "");
  if (!/^[a-z.]+@arca-hub\.example$/.test(email)) redirect("/dev/rollen");
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({ email, password: process.env.ARCA_SEED_PASSWORD! });
  if (error) redirect("/dev/rollen?fehler=1");
  redirect(email.startsWith("portal.") ? "/portal" : "/");
}
