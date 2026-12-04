import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AddTransactionBuyerInput,
  AuctionPaymentRecord,
  AuctionWeightStatus,
  PaymentMode,
} from "./fishreo-types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DynamicClient = SupabaseClient<any, any, any>;

export interface AuctionExtensionState {
  auction_id: string;
  winning_rate_per_kg?: number | null | undefined;
  proposed_weight_kg?: number | null | undefined;
  actual_weight_kg?: number | null | undefined;
  weight_status?: AuctionWeightStatus | undefined;
  weight_note?: string | null | undefined;
  weight_submitted_at?: string | null | undefined;
  weight_accepted_at?: string | null | undefined;
  final_total_price?: number | null | undefined;
  payments?: AuctionPaymentRecord[] | undefined;
}

function getOptionalAdminClient(): DynamicClient | null {
  const url = process.env["SUPABASE_URL"];
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function resolveEffectiveUserId(callerUserId: string): Promise<string> {
  try {
    const { verifyImpersonationFromCookie } = await import("./super-admin.server");
    const imp = await verifyImpersonationFromCookie(callerUserId);
    if (imp.active) {
      return imp.active.targetUserId;
    }
  } catch {
    // Ignore when called outside request cookie scope
  }
  return callerUserId;
}

async function readAuctionExt(
  admin: DynamicClient,
  auctionId: string,
): Promise<AuctionExtensionState> {
  try {
    const { data } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", `auction_ext:${auctionId}`)
      .maybeSingle();
    const val = (data as { value?: Partial<AuctionExtensionState> } | null)?.value;
    if (val) {
      return {
        auction_id: auctionId,
        ...val,
      };
    }
  } catch {
    // Gracefully fall back if app_settings isn't provisioned yet
  }
  return { auction_id: auctionId };
}

async function writeAuctionExt(
  admin: DynamicClient,
  state: AuctionExtensionState,
): Promise<AuctionExtensionState> {
  const { error } = await admin.from("app_settings").upsert({
    key: `auction_ext:${state.auction_id}`,
    value: state,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(`Could not persist auction weighment/payment state: ${error.message}`);
  }
  return state;
}

export async function getCloudAuctionExtensions(
  auctionIds: string[],
): Promise<Record<string, AuctionExtensionState>> {
  const admin = getOptionalAdminClient();
  if (!admin || auctionIds.length === 0) return {};
  try {
    const keys = auctionIds.map((id) => `auction_ext:${id}`);
    const { data, error } = await admin.from("app_settings").select("key, value").in("key", keys);
    if (error || !data) return {};
    const out: Record<string, AuctionExtensionState> = {};
    for (const row of data as Array<{ key: string; value: AuctionExtensionState }>) {
      const auctionId = row.key.replace(/^auction_ext:/, "");
      out[auctionId] = { ...row.value, auction_id: auctionId };
    }
    return out;
  } catch {
    return {};
  }
}

export async function submitCloudAuctionWeight(
  callerUserId: string,
  input: { auctionId: string; weighedKg: number; note?: string | undefined },
): Promise<AuctionExtensionState> {
  const admin = getOptionalAdminClient();
  if (!admin) {
    throw new Error(
      "Real-weight cloud persistence requires SUPABASE_SERVICE_ROLE_KEY on the server.",
    );
  }
  const effectiveUserId = await resolveEffectiveUserId(callerUserId);

  const { data: auction, error } = await admin
    .from("auctions")
    .select("*")
    .eq("id", input.auctionId)
    .single();
  if (error || !auction) throw new Error("Auction lot not found");

  const row = auction as {
    id: string;
    status: string;
    winner_user_id: string | null;
    winning_price: number | null;
  };
  if (row.status !== "completed" || row.winner_user_id !== effectiveUserId) {
    throw new Error("Only the winning buyer on a completed auction can submit weighed kg");
  }
  if (!Number.isFinite(input.weighedKg) || input.weighedKg <= 0) {
    throw new Error("Weighed kg must be greater than zero");
  }

  const currentExt = await readAuctionExt(admin, row.id);
  if (currentExt.weight_status === "accepted") {
    throw new Error("Weighed kg has already been accepted by the boat owner");
  }

  const nextState: AuctionExtensionState = {
    ...currentExt,
    auction_id: row.id,
    winning_rate_per_kg:
      currentExt.winning_rate_per_kg ??
      (row.winning_price !== null ? Number(row.winning_price) : null),
    proposed_weight_kg: Number(input.weighedKg.toFixed(2)),
    weight_status: "pending_boat_approval",
    weight_submitted_at: new Date().toISOString(),
    weight_note: input.note?.trim() || null,
  };

  return writeAuctionExt(admin, nextState);
}

export async function decideCloudAuctionWeight(
  callerUserId: string,
  input: { auctionId: string; decision: "accept" | "reject"; note?: string | undefined },
): Promise<AuctionExtensionState> {
  const admin = getOptionalAdminClient();
  if (!admin) {
    throw new Error("Real-weight cloud approval requires SUPABASE_SERVICE_ROLE_KEY on the server.");
  }
  const effectiveUserId = await resolveEffectiveUserId(callerUserId);

  const { data: auction, error } = await admin
    .from("auctions")
    .select("*")
    .eq("id", input.auctionId)
    .single();
  if (error || !auction) throw new Error("Auction lot not found");

  const row = auction as {
    id: string;
    boat_user_id: string;
    status: string;
    winner_user_id: string | null;
    winning_price: number | null;
  };
  if (row.boat_user_id !== effectiveUserId) {
    throw new Error(
      "Only the boat owner who initiated this auction can accept or reject weighed kg",
    );
  }
  if (row.status !== "completed" || !row.winner_user_id) {
    throw new Error("Auction must be completed with a winning buyer first");
  }

  const currentExt = await readAuctionExt(admin, row.id);
  if (currentExt.weight_status !== "pending_boat_approval" || !currentExt.proposed_weight_kg) {
    throw new Error("No buyer-submitted weighed kg is waiting for approval");
  }

  const rate =
    currentExt.winning_rate_per_kg ?? (row.winning_price !== null ? Number(row.winning_price) : 0);

  if (input.decision === "accept") {
    const realKg = Number(currentExt.proposed_weight_kg.toFixed(2));
    const finalTotal = Number((realKg * rate).toFixed(2));
    const nextState: AuctionExtensionState = {
      ...currentExt,
      auction_id: row.id,
      winning_rate_per_kg: rate,
      actual_weight_kg: realKg,
      weight_status: "accepted",
      weight_accepted_at: new Date().toISOString(),
      weight_note: input.note?.trim() || currentExt.weight_note || null,
      final_total_price: finalTotal,
    };
    return writeAuctionExt(admin, nextState);
  }

  const nextState: AuctionExtensionState = {
    ...currentExt,
    auction_id: row.id,
    actual_weight_kg: null,
    final_total_price: null,
    weight_status: "awaiting_buyer",
    weight_note: input.note?.trim() || "Boat owner requested re-weighing",
  };
  return writeAuctionExt(admin, nextState);
}

export async function recordCloudAuctionPayment(
  callerUserId: string,
  input: {
    auctionId: string;
    amount: number;
    paymentMode: PaymentMode;
    referenceNumber?: string | undefined;
    notes?: string | undefined;
  },
): Promise<{ paymentId: string; state: AuctionExtensionState }> {
  const admin = getOptionalAdminClient();
  if (!admin) {
    throw new Error(
      "Recording cloud auction payments requires SUPABASE_SERVICE_ROLE_KEY on the server.",
    );
  }
  const effectiveUserId = await resolveEffectiveUserId(callerUserId);

  const { data: auction, error } = await admin
    .from("auctions")
    .select("*")
    .eq("id", input.auctionId)
    .single();
  if (error || !auction) throw new Error("Auction lot not found");

  const row = auction as {
    id: string;
    boat_user_id: string;
    winner_user_id: string | null;
  };
  if (row.boat_user_id !== effectiveUserId || !row.winner_user_id) {
    throw new Error("Only the boat owner can record payments on a won auction lot");
  }

  const currentExt = await readAuctionExt(admin, row.id);
  if (currentExt.weight_status !== "accepted" || !currentExt.final_total_price) {
    throw new Error("Accept the buyer's real weighed kg before recording auction payments");
  }

  const existingPayments = currentExt.payments ?? [];
  const totalPaid = existingPayments.reduce((s, p) => s + p.amount, 0);
  const outstanding = Number(Math.max(currentExt.final_total_price - totalPaid, 0).toFixed(2));

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }
  if (Number(input.amount.toFixed(2)) > outstanding) {
    throw new Error(`Amount exceeds auction balance due (₹${outstanding.toFixed(2)})`);
  }

  const paymentId = `apay-${crypto.randomUUID().slice(0, 8)}`;
  const payment: AuctionPaymentRecord = {
    id: paymentId,
    auction_id: row.id,
    payer_user_id: row.winner_user_id,
    amount: Number(input.amount.toFixed(2)),
    payment_mode: input.paymentMode,
    reference_number: input.referenceNumber?.trim() || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const nextState = await writeAuctionExt(admin, {
    ...currentExt,
    payments: [payment, ...existingPayments],
  });

  return { paymentId, state: nextState };
}

export async function addCloudTransactionBuyer(
  callerUserId: string,
  input: AddTransactionBuyerInput,
): Promise<{ transactionBuyerId: string }> {
  const admin = getOptionalAdminClient();
  if (!admin) {
    throw new Error("CLOUD_SERVICE_KEY_UNAVAILABLE");
  }
  const effectiveUserId = await resolveEffectiveUserId(callerUserId);

  const { data: txRow, error: txErr } = await admin
    .from("direct_transactions")
    .select("*")
    .eq("id", input.transaction_id)
    .single();
  if (txErr || !txRow) {
    throw new Error("Direct sale lot not found");
  }
  const tx = txRow as {
    id: string;
    owner_user_id: string;
    total_kg: number | string;
    base_price_per_kg: number | string;
  };
  if (tx.owner_user_id !== effectiveUserId) {
    throw new Error("Only the boat owner who created this sale can add buyers");
  }

  const pricePerKg = input.price_per_kg > 0 ? input.price_per_kg : Number(tx.base_price_per_kg);
  if (
    !Number.isFinite(input.purchased_kg) ||
    input.purchased_kg <= 0 ||
    !Number.isFinite(pricePerKg) ||
    pricePerKg <= 0
  ) {
    throw new Error("Buyer quantity and price must be greater than zero");
  }

  const { data: existingRows } = await admin
    .from("transaction_buyers")
    .select("purchased_kg")
    .eq("transaction_id", tx.id);
  const existingSold = (
    (existingRows as Array<{ purchased_kg: number | string }> | null) ?? []
  ).reduce((s, r) => s + Number(r.purchased_kg), 0);
  const totalKg = Number(tx.total_kg);
  const remainingKg = Number(Math.max(totalKg - existingSold, 0).toFixed(2));
  const nextSold = Number((existingSold + input.purchased_kg).toFixed(2));

  if (nextSold > totalKg && !input.expand_lot_if_needed) {
    throw new Error(
      `Quantity (${input.purchased_kg} kg) exceeds remaining catch (${remainingKg} kg). Enable lot expansion to add it.`,
    );
  }

  let buyerCompany = input.buyer_company_name?.trim() ?? "";
  let buyerName = input.buyer_name?.trim() ?? "";
  let mobile = input.mobile?.trim() ?? "";
  if (input.buyer_user_id) {
    const { data: bp } = await admin
      .from("profiles")
      .select("buyer_company_name, buyer_name, mobile, display_name")
      .eq("user_id", input.buyer_user_id)
      .single();
    const prof = bp as {
      buyer_company_name: string | null;
      buyer_name: string | null;
      mobile: string | null;
      display_name: string;
    } | null;
    if (!prof) {
      throw new Error("Choose a registered buyer account");
    }
    buyerCompany = prof.buyer_company_name ?? prof.display_name;
    buyerName = prof.buyer_name ?? prof.display_name;
    mobile = prof.mobile ?? "";
  } else if (!buyerCompany || !buyerName || !mobile) {
    throw new Error("Enter buyer company, contact name, and mobile number");
  }

  if (nextSold > totalKg) {
    const { error: upErr } = await admin
      .from("direct_transactions")
      .update({ total_kg: nextSold })
      .eq("id", tx.id);
    if (upErr) throw new Error(upErr.message);
  }

  const { data: inserted, error: insErr } = await admin
    .from("transaction_buyers")
    .insert({
      transaction_id: tx.id,
      buyer_user_id: input.buyer_user_id ?? null,
      buyer_company_name: buyerCompany,
      buyer_name: buyerName,
      mobile,
      purchased_kg: Number(input.purchased_kg),
      price_per_kg: Number(pricePerKg),
    })
    .select("id")
    .single();

  if (insErr || !inserted) {
    throw new Error(insErr?.message ?? "Could not add buyer to direct sale");
  }
  return { transactionBuyerId: (inserted as { id: string }).id };
}
