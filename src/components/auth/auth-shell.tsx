import { ArcaLogo } from "@/components/app/logo";

export function AuthShell({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[380px]">
        <div className="mb-7 flex items-center justify-center gap-2.5">
          <ArcaLogo className="h-[22px] w-auto" />
          <span className="h-4 w-px bg-border-strong" />
          <span className="text-[15px] font-semibold tracking-tight text-fg">Hub</span>
        </div>
        <div className="rounded-xl border border-border bg-surface p-6 shadow-card">{children}</div>
        {footer && <div className="mt-4 text-center text-xs text-subtle">{footer}</div>}
        <p className="mt-8 text-center text-[11px] text-subtle">Arca-IT AG · Wölflistrasse 5 · 3006 Bern</p>
      </div>
    </main>
  );
}
