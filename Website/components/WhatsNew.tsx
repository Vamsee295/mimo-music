import { formatDate, type ReleaseInfo } from "@/lib/release";

export function WhatsNew({ release }: { release: ReleaseInfo }) {
  return (
    <section className="border-t border-line px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">What’s New</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-ink sm:text-4xl">
              Mimo {release.version}
            </h2>
          </div>
          <span className="rounded-full border border-line bg-card px-3.5 py-1 text-[13px] font-medium text-ink/75">
            {formatDate(release.publishedAt)}
          </span>
        </div>

        <ul className="mt-8 space-y-3 rounded-[24px] border border-line bg-card/70 p-6 sm:p-8">
          {release.notes.map((note) => (
            <li key={note} className="flex items-start gap-3 text-[15px] leading-relaxed text-ink/85">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-note" aria-hidden="true" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
