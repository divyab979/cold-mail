"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Upload,
  Mail,
  Users,
  MessageSquare,
  Settings,
  Send,
} from "lucide-react";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/import", label: "Import", icon: Upload },
  { href: "/compose", label: "Compose", icon: Mail },
  { href: "/batches", label: "Batches", icon: Send },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/replies", label: "Replies", icon: MessageSquare },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 bg-slate-900/80 p-4 md:block">
        <div className="mb-8 px-2">
          <p className="text-lg font-semibold tracking-tight">Cold Mail</p>
          <p className="text-xs text-slate-400">Local outreach dashboard</p>
        </div>
        <nav className="space-y-1">
          {nav.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-indigo-600/20 text-indigo-200"
                    : "text-slate-300 hover:bg-slate-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-slate-800 bg-slate-900/50 px-4 py-3 md:hidden">
          <p className="font-semibold">Cold Mail</p>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded bg-slate-800 px-2 py-1 text-slate-300"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
