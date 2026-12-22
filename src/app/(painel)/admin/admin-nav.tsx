"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckCircle2,
  LayoutDashboard,
  Users,
  Receipt,
  Settings,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  {
    href: "/admin",
    label: "Visão Geral",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: "/admin/aprovacoes",
    label: "Aprovações",
    icon: CheckCircle2,
    exact: false,
  },
  {
    href: "/admin/alunos",
    label: "Alunos",
    icon: Users,
    exact: false,
  },
  {
    href: "/admin/parcelas",
    label: "Parcelas",
    icon: Receipt,
    exact: false,
  },
  {
    href: "/admin/configuracoes",
    label: "Chave PIX",
    icon: Settings,
    exact: false,
  },
];

interface AdminNavProps {
  pendingAprovacoesCount?: number;
}

export function AdminNav({ pendingAprovacoesCount = 0 }: AdminNavProps) {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-slate-50/60 px-4 py-2">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);
          const showBadge =
            item.href === "/admin/aprovacoes" && pendingAprovacoesCount > 0;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-emerald-700 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
              {showBadge && (
                <span
                  className={cn(
                    "inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-amber-100 text-amber-800"
                  )}
                >
                  {pendingAprovacoesCount}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
