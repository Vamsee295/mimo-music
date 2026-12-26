const STEPS = [
  {
    title: "Download the APK",
    detail: "Tap Download Mimo.apk above to save the latest signed release directly from GitHub Releases.",
  },
  {
    title: "Open the downloaded file",
    detail: "Tap Mimo.apk in your browser downloads or Android notification shade.",
  },
  {
    title: "Allow installation if prompted",
    detail: "Android may ask you to allow your browser or file manager to install apps from this source.",
  },
  {
    title: "Install the application",
    detail: "Confirm Install on Android's system package installer prompt. Future updates can install from inside Mimo.",
  },
  {
    title: "Open Mimo and start listening",
    detail: "Launch Mimo, optionally sign in with Google or add your YouTube key in Settings, and start playing.",
  },
];

export function InstallGuide() {
  return (
    <section className="border-t border-line px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">Installation Guide</p>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-4xl">
          Install on Android in five quick steps.
        </h2>

        <ol className="mt-10 space-y-4">
          {STEPS.map((step, idx) => (
            <li
              key={step.title}
              className="flex items-start gap-4 rounded-[22px] border border-line bg-card/75 p-5"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-[14px] font-bold text-paper">
                {idx + 1}
              </span>
              <div>
                <h3 className="text-[16px] font-semibold text-ink">{step.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-ink/68">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 rounded-[20px] border border-line bg-bar px-5 py-4 text-[13px] leading-relaxed text-ink/70">
          <strong className="font-semibold text-ink">Safety note:</strong> Only install Mimo APKs downloaded directly
          from this official website or the official GitHub Releases repository. Do not install modified APKs from
          third-party mirrors.
        </div>
      </div>
    </section>
  );
}
