/** Known database errors, grouped so the app can show a clear message. */
export type BookingErrorKind = "full" | "alreadyBooked" | "credits" | "unavailable" | "other";

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const value = (error as { message?: unknown }).message;
    if (typeof value === "string") return value;
  }
  return "";
}

/** Strip Postgres prefixes such as "ERROR: " and "P0001: " from a raised message. */
export function cleanDbMessage(message: string) {
  return message.replace(/^(ERROR:\s*)+/i, "").replace(/^P\d+:\s*/, "").trim();
}

export function bookingErrorKind(error: unknown): BookingErrorKind {
  const message = errorMessage(error);
  if (/class is full/i.test(message)) return "full";
  if (/already booked/i.test(message)) return "alreadyBooked";
  if (/enough (eligible |live )?credits|no credits left|package has expired/i.test(message)) return "credits";
  if (/no longer available|could not be found|session is cancelled|session not found/i.test(message)) return "unavailable";
  return "other";
}

/** Turn constraint names and raw database text into a message staff can act on. */
export function friendlyDbMessage(error: unknown, fallback = "Something went wrong. Please try again.") {
  const message = cleanDbMessage(errorMessage(error));
  if (!message) return fallback;
  if (/customers_email_uidx/.test(message)) return "A customer with that email already exists";
  if (/duplicate key value/i.test(message)) return "That record already exists";
  if (/violates foreign key constraint/i.test(message)) return "This item is still linked to other records";
  if (/violates check constraint/i.test(message)) return "One of the values is outside the allowed range";
  if (/fetch failed|ECONNREFUSED|network/i.test(message)) return "The database could not be reached. Please try again.";
  return message.slice(0, 280);
}
