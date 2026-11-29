import "server-only";

import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export type AppRole = "admin" | "public" | "coach";
export type AppAccount = {
  id: string;
  username: string;
  role: AppRole;
  customer_id: string | null;
};

const SESSION_COOKIE = "hydrofit-app-session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

function hashSession(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

/** Password a fresh admin account uses until it is changed in Studio → Settings. */
const DEFAULT_ADMIN_PASSWORD = "1234";

export function verifyPassword(password: string, passwordHash: string | null) {
  if (!passwordHash) return false;
  const [algorithm, salt, expectedHex] = passwordHash.split("$");
  if (algorithm !== "scrypt" || !salt || !expectedHex || !/^[a-f0-9]{128}$/i.test(expectedHex)) return false;
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Admin rows start without a hash; they accept the default password until it is changed. */
export function verifyAdminPassword(password: string, passwordHash: string | null) {
  if (!passwordHash) return password === DEFAULT_ADMIN_PASSWORD;
  return verifyPassword(password, passwordHash);
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;

export class TooManyAttemptsError extends Error {
  constructor() {
    super("Too many sign-in attempts. Wait a few minutes and try again.");
  }
}

function attemptKey(identifier: string) {
  return identifier.trim().toLowerCase().slice(0, 320) || "(blank)";
}

/** Throw when an identifier has failed to sign in too often in the recent window. */
export async function assertLoginAllowed(identifier: string) {
  const since = new Date(Date.now() - LOGIN_WINDOW_MS).toISOString();
  const { count, error } = await createAdminClient()
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("identifier", attemptKey(identifier))
    .gte("attempted_at", since);
  // Sign-in keeps working if the throttle table is unavailable.
  if (error) return;
  if ((count ?? 0) >= LOGIN_MAX_FAILURES) throw new TooManyAttemptsError();
}

export async function recordLoginFailure(identifier: string) {
  const supabase = createAdminClient();
  await supabase.from("login_attempts").insert({ identifier: attemptKey(identifier) });
  // Keep the table small. Old rows no longer count toward the limit.
  await supabase
    .from("login_attempts")
    .delete()
    .lt("attempted_at", new Date(Date.now() - LOGIN_WINDOW_MS * 4).toISOString());
}

export async function clearLoginFailures(identifier: string) {
  await createAdminClient().from("login_attempts").delete().eq("identifier", attemptKey(identifier));
}

async function startSession(subjectId: string, role: AppRole) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000).toISOString();
  const supabase = createAdminClient();
  const { error } = await supabase.from("app_sessions").insert({
    token_hash: hashSession(token),
    subject_id: subjectId,
    role,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);

  // Best-effort cleanup so expired sessions do not pile up.
  await supabase.from("app_sessions").delete().lt("expires_at", new Date().toISOString());

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_DURATION_SECONDS,
    path: "/",
  });
}

export function accountHome(role: AppRole | null) {
  if (role === "admin") return "/studio";
  if (role === "coach") return "/studio/check-in";
  return "/";
}

export async function authenticateAdminAccount(username: string, password: string): Promise<AppAccount | null> {
  const { data: account, error } = await createAdminClient()
    .from("admin_accounts")
    .select("id, username, password_hash")
    .eq("username", username)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!account || !verifyAdminPassword(password, account.password_hash)) return null;

  await startSession(account.id, "admin");
  return { id: account.id, username: account.username, role: "admin", customer_id: null };
}

export async function authenticateCoachAccount(username: string, password: string): Promise<AppAccount | null> {
  const { data: coach, error } = await createAdminClient()
    .from("coaches")
    .select("id, username, password_hash, active")
    .eq("username", username)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!coach || !coach.active || !verifyPassword(password, coach.password_hash)) return null;

  await startSession(coach.id, "coach");
  return { id: coach.id, username: coach.username, role: "coach", customer_id: null };
}

export async function startMemberSession(customer: { id: string; email: string | null }, authUserId: string) {
  await startSession(authUserId, "public");
  return {
    id: customer.id,
    username: customer.email ?? "",
    role: "public" as const,
    customer_id: customer.id,
  };
}

/** Read once per request; layouts, pages, and actions share the result. */
export const getCurrentAccount = cache(async function getCurrentAccount(): Promise<AppAccount | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const supabase = createAdminClient();
  const { data: session, error } = await supabase
    .from("app_sessions")
    .select("subject_id, role")
    .eq("token_hash", hashSession(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!session) return null;

  if (session.role === "admin") {
    const { data: account, error: accountError } = await supabase
      .from("admin_accounts")
      .select("id, username")
      .eq("id", session.subject_id)
      .maybeSingle();
    if (accountError) throw new Error(accountError.message);
    return account ? { ...account, role: "admin", customer_id: null } : null;
  }

  if (session.role === "coach") {
    const { data: coach, error: coachError } = await supabase
      .from("coaches")
      .select("id, username, active")
      .eq("id", session.subject_id)
      .maybeSingle();
    if (coachError) throw new Error(coachError.message);
    return coach?.active ? { id: coach.id, username: coach.username, role: "coach", customer_id: null } : null;
  }

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("id, email")
    .eq("auth_user_id", session.subject_id)
    .maybeSingle();
  if (customerError) throw new Error(customerError.message);
  return customer
    ? { id: customer.id, username: customer.email ?? "", role: "public", customer_id: customer.id }
    : null;
});

/** True while the admin still signs in with the default password. */
export async function adminUsesDefaultPassword(adminId: string) {
  const { data, error } = await createAdminClient()
    .from("admin_accounts")
    .select("password_hash")
    .eq("id", adminId)
    .maybeSingle();
  if (error || !data) return false;
  return !data.password_hash;
}

export async function getCurrentRole(): Promise<AppRole | null> {
  return (await getCurrentAccount())?.role ?? null;
}

export async function logoutAccount() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const { error } = await createAdminClient()
      .from("app_sessions")
      .delete()
      .eq("token_hash", hashSession(token));
    if (error) throw new Error(error.message);
  }
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete("hydrofit-demo-session");
}
