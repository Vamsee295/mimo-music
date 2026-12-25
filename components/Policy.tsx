// The two policy pages (Privacy, Terms): a heading with a few short paragraphs, and links that leave Mimo.
import type { ReactNode } from "react";

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-2 text-[22px] font-bold tracking-tight">{title}</h2>
      <div className="space-y-3 text-[16px] leading-relaxed text-ink/75">{children}</div>
    </section>
  );
}
export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-4">
    {children}
  </a>
);
