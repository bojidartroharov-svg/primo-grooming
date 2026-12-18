import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LEGAL_UPDATED, legalIsFilled } from "@/lib/legal";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 leading-relaxed">
      <Link to="/" className="text-sm font-semibold text-primary">← Primo</Link>
      <h1 className="mt-4 font-display text-2xl font-bold">{title}</h1>
      <p className="mt-1 text-xs text-muted-foreground">Последна промяна: {LEGAL_UPDATED}</p>
      {!legalIsFilled() && (
        <p className="mt-4 rounded-2xl border border-destructive/60 bg-destructive/10 p-3 text-sm">Чернова — данните за администратора още не са попълнени.</p>
      )}
      <div className="legal mt-6 space-y-4 text-sm [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-base [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </main>
  );
}
