import Image from "next/image";
import Link from "next/link";

export function BrandLogo({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-[var(--foreground)] transition hover:opacity-90"
    >
      <Image
        src="/brand/mark.png"
        alt=""
        width={32}
        height={32}
        className="h-8 w-8 shrink-0 dark:hidden"
      />
      <Image
        src="/brand/mark-dark.png"
        alt=""
        width={32}
        height={32}
        className="hidden h-8 w-8 shrink-0 dark:block"
      />
      <span className="text-base tracking-tight">
        <span className="font-normal">Resume</span>
        <span className="font-extrabold text-[var(--primary)]">IQ</span>
      </span>
    </Link>
  );
}
