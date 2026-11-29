"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentRole } from "@/lib/auth";
import { rpc } from "@/lib/rpc";
import { friendlyDbMessage } from "@/lib/errors";
import { isUuid } from "@/lib/form";

export async function resolveCreditOrder(formData: FormData) {
  if ((await getCurrentRole()) !== "admin") redirect("/");

  const orderId = String(formData.get("order_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const pendingPath = "/studio/pending-orders";
  if (!isUuid(orderId) || (status !== "paid" && status !== "rejected")) {
    redirect(`${pendingPath}?error=${encodeURIComponent("Order action is not valid.")}`);
  }

  try {
    await rpc("resolve_credit_order", { p_order_id: orderId, p_status: status });
  } catch (cause) {
    redirect(`${pendingPath}?error=${encodeURIComponent(friendlyDbMessage(cause, "The order could not be updated."))}`);
  }

  revalidatePath("/studio/pending-orders");
  revalidatePath("/studio/confirmed-orders");
  revalidatePath("/studio/directory");
  revalidatePath("/my-account");
  const destination = status === "paid" ? "/studio/confirmed-orders" : pendingPath;
  redirect(`${destination}?notice=${encodeURIComponent(status === "paid" ? "Payment confirmed and credits granted. The order is now in Confirmed Orders." : "Order rejected.")}`);
}
