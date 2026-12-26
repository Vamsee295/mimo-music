import Image from "next/image";

export function DeviceFrame({
  src,
  alt,
  className = "",
  glow = "from-rose-500/20 via-purple-500/10 to-transparent",
}: {
  src: string;
  alt: string;
  className?: string;
  glow?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-8 rounded-full bg-radial ${glow} opacity-60 blur-3xl`}
      />
      <div className="relative mx-auto overflow-hidden rounded-[38px] border border-white/15 bg-[#0c0c0e] p-2 shadow-[0_32px_90px_rgb(0_0_0/0.85)]">
        <div className="overflow-hidden rounded-[30px] bg-black">
          <Image src={src} alt={alt} width={630} height={1400} className="block h-auto w-full object-cover" />
        </div>
      </div>
    </div>
  );
}
