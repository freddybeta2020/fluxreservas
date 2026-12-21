import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FluxReservas | Plataforma SaaS para Alojamientos Turísticos",
  description:
    "Base técnica inicial de FluxReservas (FluxBooking). Arquitectura modular multi-tenant en construcción.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
