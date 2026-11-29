"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const vi = typeof document !== "undefined" && document.documentElement.lang === "vi";
  return (
    <main className="grid min-h-[70vh] place-items-center bg-[#f7f8f8] px-5 py-16">
      <div className="w-full max-w-md rounded-[1.5rem] border border-black/[0.08] bg-white p-7 text-center shadow-sm">
        <span aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fff0ef] text-xl text-[#e10600]">!</span>
        <h1 className="mt-5 font-display text-2xl font-semibold uppercase text-black">{vi ? "Đã xảy ra sự cố" : "Something went wrong"}</h1>
        <p className="mt-2 text-sm leading-6 text-black/55">
          {vi ? "Trang này chưa tải được. Vui lòng thử lại sau giây lát." : "This page couldn’t load just now. Please try again in a moment."}
        </p>
        {error.digest ? <p className="mt-2 font-mono text-[10px] text-black/30">Ref {error.digest}</p> : null}
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={reset} className="rounded-full bg-[#e10600] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#c10500]">{vi ? "Thử lại" : "Try again"}</button>
          <Link href="/" className="rounded-full border border-black/15 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-black/70 transition hover:border-black/40">{vi ? "Về trang chủ" : "Go home"}</Link>
        </div>
      </div>
    </main>
  );
}
