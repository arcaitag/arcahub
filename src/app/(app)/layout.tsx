import { requireStaff } from "@/lib/auth";
import { visibleNav } from "@/lib/nav";
import { getShellData } from "@/lib/data/shell";
import { devRoleSwitchEnabled } from "@/lib/env";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const shell = await getShellData(s.id);
  return (
    <AppShell
      nav={visibleNav(s.permissions)}
      user={{ id: s.id, fullName: s.fullName, email: s.email, initials: s.initials, roleName: s.roleName, jobTitle: s.jobTitle, theme: s.theme }}
      permissions={[...s.permissions]}
      collapsed={s.sidebarCollapsed}
      timer={shell.timer}
      unread={shell.unread}
      badges={{ tickets: shell.myOpenTickets }}
      devSwitch={devRoleSwitchEnabled()}
    >
      {children}
    </AppShell>
  );
}
