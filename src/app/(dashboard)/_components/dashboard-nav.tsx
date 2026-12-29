"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Resumen" },
  { href: "/dashboard/calendario", label: "Calendario" },
  { href: "/dashboard/reservas", label: "Reservas" },
  { href: "/dashboard/alojamiento", label: "Alojamiento" },
  { href: "/dashboard/unidades", label: "Unidades" },
  { href: "/dashboard/galeria", label: "Galería" },
] as const;

export function DashboardNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navegación principal del panel"
      className="flex flex-wrap items-center gap-1 sm:gap-1.5"
    >
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.href === "/dashboard"
            ? pathname === "/dashboard"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:px-3 sm:text-sm ${
              isActive
                ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
