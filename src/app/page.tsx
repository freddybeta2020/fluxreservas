import Link from "next/link";

const MODULES = [
  "Identidad y autenticación",
  "Organizaciones",
  "Alojamientos",
  "Unidades",
  "Disponibilidad",
  "Reservas",
  "Sitios públicos",
  "Configuración de plantillas",
  "Suscripciones",
  "Auditoría",
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
          Entrega Técnica 0 — Base inicial verificada
        </span>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          FluxReservas
        </h1>

        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Plataforma SaaS multi-tenant para pequeños y medianos alojamientos
          turísticos. Entorno base inicializado con Next.js (App Router),
          TypeScript, Tailwind CSS y arquitectura modular por dominios.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
          >
            Crear cuenta
          </Link>
        </div>

        <section className="mt-8 border-t border-slate-100 pt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Módulos de dominio preparados
          </h2>
          <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MODULES.map((moduleName) => (
              <li
                key={moduleName}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-700"
              >
                {moduleName}
              </li>
            ))}
          </ul>
        </section>

        <footer className="mt-8 border-t border-slate-100 pt-4 text-xs text-slate-500">
          Estado: Inicialización técnica controlada (sin base de datos ni
          servicios externos conectados).
        </footer>
      </div>
    </main>
  );
}
