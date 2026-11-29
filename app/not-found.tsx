import Link from "next/link";
import { BrandMark } from "@/components/ui";
import { getI18n } from "@/lib/i18n";

export default async function NotFound() {
  const { t } = await getI18n();
  const copy = t.publicPages.notFound;
  return (
    <main className="grid min-h-screen place-items-center bg-[#111719] px-5 py-16 text-white">
      <div className="w-full max-w-md text-center">
        <Link href="/" className="inline-flex"><BrandMark tone="light" /></Link>
        <p className="mt-10 font-display text-8xl font-semibold leading-none text-[#e10600]">404</p>
        <h1 className="mt-4 font-display text-3xl font-semibold uppercase tracking-wide">{copy.title}</h1>
        <p className="mt-3 text-sm leading-6 text-white/65">{copy.body}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="rounded-full bg-[#e10600] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#c10500]">{copy.home}</Link>
          <Link href="/classes" className="rounded-full border border-white/25 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:border-white/60 hover:bg-white/10">{copy.classes}</Link>
        </div>
      </div>
    </main>
  );
}
