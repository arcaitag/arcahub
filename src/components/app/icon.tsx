"use client";
import {
  LayoutDashboard, Ticket, Building2, Clock, FolderKanban, CalendarDays, FileText, BookOpen, Monitor, Wrench, FileSignature, KeyRound,
  Receipt, BarChart3, Users, ShieldCheck, LayoutTemplate, Workflow, Plug, Settings, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, Ticket, Building2, Clock, FolderKanban, CalendarDays, FileText, BookOpen, Monitor, Wrench, FileSignature, KeyRound,
  Receipt, BarChart3, Users, ShieldCheck, LayoutTemplate, Workflow, Plug, Settings,
};

export function NavIcon({ name, className }: { name: string; className?: string }) {
  const I = ICONS[name] ?? LayoutDashboard;
  return <I className={className} strokeWidth={1.8} />;
}
