import type { Metadata } from "next";
import "./globals.css";
import { getActiveUser } from "@/lib/auth";
import { SessionProvider } from "@/components/layout/SessionProvider";
import { ToastProvider } from "@/components/layout/ToastProvider";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "ProofRun — The Seatbelt for AI Work",
  description:
    "Verify AI-proposed invoices, customer refunds, customer replies, and CRM updates against business records and policy rules before execution.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const activeUser = await getActiveUser();

  return (
    <html lang="en" className="bg-[#FAFBFF]">
      <body className="min-h-screen bg-[#FAFBFF] font-sans text-slate-900 antialiased">
        <SessionProvider initialUser={activeUser}>
          <ToastProvider>
            <AppShell>{children}</AppShell>
          </ToastProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
