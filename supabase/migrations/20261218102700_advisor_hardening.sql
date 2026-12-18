-- Supabase Security Advisor: fester search_path und keine RPC-Ausführung von Trigger-Funktionen
alter function public.looks_like_secret(text) set search_path = public;
alter function public.notes_secret_guard() set search_path = public;
revoke execute on function public.overrides_guard() from public, anon, authenticated;
revoke execute on function public.role_permissions_guard() from public, anon, authenticated;
