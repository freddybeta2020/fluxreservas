import Link from "next/link";
import { signOutAction } from "@/modules/auth";
import { DashboardNav } from "./dashboard-nav";

interface DashboardHeaderProps {
  userName: string;
  userEmail: string;
}

export function DashboardHeader({ userName, userEmail }: DashboardHeaderProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white"
            >
              FR
            </span>
            <span className="truncate text-lg font-bold tracking-tight text-slate-900">
              FluxReservas
            </span>
          </Link>

          <div className="flex items-center gap-4">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-medium text-slate-900">
                {userName}
              </p>
              <p className="truncate text-xs text-slate-500">{userEmail}</p>
            </div>

            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Cerrar sesión
              </button>
            </form>
          </div>
        </div>

        <div className="border-t border-slate-100 py-2.5">
          <DashboardNav />
        </div>
      </div>
    </header>
  );
}
