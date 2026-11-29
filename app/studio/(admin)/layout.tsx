import Link from "next/link";
import { redirect } from "next/navigation";
import { adminUsesDefaultPassword, getCurrentAccount } from "@/lib/auth";

export default async function AdminStudioLayout({ children }: { children: React.ReactNode }) {
  const account = await getCurrentAccount();
  if (account?.role === "coach") redirect("/studio/check-in");
  if (account?.role !== "admin") redirect("/");
  const defaultPassword = await adminUsesDefaultPassword(account.id);

  return (
    <>
      {defaultPassword ? (
        <div role="note" className="mx-auto mb-4 flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>This admin account still uses the default password. Set a new one before you go live.</span>
          <Link href="/studio/settings" className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-950">Change password</Link>
        </div>
      ) : null}
      {children}
    </>
  );
}
