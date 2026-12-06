"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, Receipt, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  {
    href: "/admin",
    label: "Visão Geral",
    icon: LayoutDashboard,
    exact: true,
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
    soon: "2.2",
  },
  {
    href: "/admin/configuracoes",
    label: "Chave PIX",
    icon: Settings,
    exact: false,
    soon: "2.3",
  },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 bg-slate-50/60 px-4 py-2">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);

          if (item.soon) {
            return (
              <span
                key={item.href}
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium text-slate-400"
                title={`Será habilitado na Etapa ${item.soon}`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-500">
                  Etapa {item.soon}
                </span>
              </span>
            );
          }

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
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
