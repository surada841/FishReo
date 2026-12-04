import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type {
  AccountRole,
  AddTransactionBuyerInput,
  AuctionBidRecord,
  AuctionRecord,
  BuyerDirectoryEntry,
  CreateAuctionInput,
  CreateTransactionInput,
  FishermanRecord,
  FishReoProfile,
  PaymentRecord,
  PaymentStatus,
  RecordPaymentInput,
  RegisterAccountInput,
  TransactionBuyerSummary,
  TransactionSummary,
  UpdateProfileInput,
  UpsertFishermanInput,
} from "./fishreo-types";

export interface CloudWorkspaceData {
  profile: FishReoProfile;
  auctions: AuctionRecord[];
  bids: AuctionBidRecord[];
  fishermen: FishermanRecord[];
  buyerDirectory: BuyerDirectoryEntry[];
  transactionSummaries: TransactionSummary[];
  transactionBuyerSummaries: TransactionBuyerSummary[];
  payments: PaymentRecord[];
}

export async function signInCloud(email: string, password: string): Promise<FishReoProfile> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.user) {
    throw new Error(error?.message ?? "Unable to sign in with these credentials");
  }
  return fetchCloudProfile(data.user.id);
}

export async function signUpCloud(input: RegisterAccountInput): Promise<{
  needsEmailConfirmation: boolean;
  profile: FishReoProfile | null;
}> {
  const metadata =
    input.role === "boat"
      ? {
          account_role: "boat",
          mobile: input.mobile.trim(),
          boat_name: input.boat_name?.trim() ?? "",
          boat_license_number: input.boat_license_number?.trim() ?? "",
          owner_name: input.owner_name?.trim() ?? "",
        }
      : {
          account_role: "buyer",
          mobile: input.mobile.trim(),
          buyer_company_name: input.buyer_company_name?.trim() ?? "",
          buyer_name: input.buyer_name?.trim() ?? "",
        };

  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: metadata },
  });
  if (error) {
    throw new Error(error.message);
  }
  if (!data.session || !data.user) {
    return { needsEmailConfirmation: true, profile: null };
  }
  const profile = await fetchCloudProfile(data.user.id);
  return { needsEmailConfirmation: false, profile };
}

export async function signOutCloud(): Promise<void> {
  await supabase.auth.signOut();
}

export async function fetchCloudProfile(userId: string): Promise<FishReoProfile> {
  const [profileRes, roleRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", userId).single(),
    supabase.from("user_roles").select("role").eq("user_id", userId).single(),
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new Error(profileRes.error?.message ?? "Profile not found");
  }
  if (roleRes.error || !roleRes.data) {
    throw new Error(roleRes.error?.message ?? "Account role not found");
  }

  const p = profileRes.data;
  return {
    user_id: p.user_id,
    role: roleRes.data.role as AccountRole,
    display_name: p.display_name,
    email: p.email,
    mobile: p.mobile ?? "",
    address: p.address,
    boat_name: p.boat_name,
    boat_license_number: p.boat_license_number,
    owner_name: p.owner_name,
    buyer_company_name: p.buyer_company_name,
    buyer_name: p.buyer_name,
    created_at: p.created_at,
  };
}

export async function fetchCloudWorkspace(userId: string): Promise<CloudWorkspaceData> {
  const profile = await fetchCloudProfile(userId);

  const [auctionsRes, bidsRes, fishermenRes, buyersRes, txSummaryRes, txBuyersRes, paymentsRes] =
    await Promise.all([
      supabase.from("auctions").select("*").order("created_at", { ascending: false }),
      supabase.from("auction_bids").select("*").order("amount", { ascending: false }),
      supabase.from("fishermen").select("*").order("created_at", { ascending: false }),
      supabase.from("buyer_directory").select("*"),
      supabase.from("transaction_summary").select("*").order("created_at", { ascending: false }),
      supabase.from("transaction_buyer_summary").select("*"),
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
    ]);

  if (auctionsRes.error) throw new Error(auctionsRes.error.message);
  if (bidsRes.error) throw new Error(bidsRes.error.message);
  if (fishermenRes.error) throw new Error(fishermenRes.error.message);
  if (buyersRes.error) throw new Error(buyersRes.error.message);
  if (txSummaryRes.error) throw new Error(txSummaryRes.error.message);
  if (txBuyersRes.error) throw new Error(txBuyersRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);

  const txNameMap = new Map(
    (txSummaryRes.data ?? []).map((t) => [
      t.transaction_id ?? "",
      {
        transaction_name: t.transaction_name ?? "Direct Sale",
        fish_name: t.fish_name ?? "Seafood Lot",
        owner_user_id: t.owner_user_id ?? "",
        created_at: t.created_at ?? new Date().toISOString(),
      },
    ]),
  );

  const bids: AuctionBidRecord[] = (bidsRes.data ?? []).map((b) => ({
    id: b.id,
    auction_id: b.auction_id,
    bidder_id: b.bidder_id,
    bidder_name: b.bidder_name,
    amount: Number(b.amount),
    created_at: b.created_at,
  }));

  const buyerDirectory: BuyerDirectoryEntry[] = (buyersRes.data ?? [])
    .filter((b) => Boolean(b.user_id && b.buyer_company_name && b.buyer_name))
    .map((b) => ({
      user_id: b.user_id!,
      buyer_company_name: b.buyer_company_name!,
      buyer_name: b.buyer_name!,
      mobile: b.mobile ?? "",
    }));

  const buyerNameByUserId = new Map<string, string>();
  for (const b of buyerDirectory) {
    buyerNameByUserId.set(b.user_id, `${b.buyer_company_name} (${b.buyer_name})`);
  }
  for (const bid of bids) {
    if (!buyerNameByUserId.has(bid.bidder_id)) {
      buyerNameByUserId.set(bid.bidder_id, bid.bidder_name);
    }
  }

  const auctions: AuctionRecord[] = (auctionsRes.data ?? []).map((a) => ({
    id: a.id,
    boat_user_id: a.boat_user_id,
    boat_name:
      a.boat_user_id === profile.user_id ? (profile.boat_name ?? "My Boat") : "Registered Vessel",
    owner_name:
      a.boat_user_id === profile.user_id
        ? (profile.owner_name ?? profile.display_name)
        : "Harbour Seller",
    auction_name: a.auction_name,
    fish_name: a.fish_name,
    estimated_quantity_kg: Number(a.estimated_quantity_kg),
    starting_price: Number(a.starting_price),
    minimum_bid_increment: Number(a.minimum_bid_increment),
    description: a.description,
    starts_at: a.starts_at,
    ends_at: a.ends_at,
    status: a.status,
    winner_user_id: a.winner_user_id,
    winner_name: a.winner_user_id
      ? a.winner_user_id === profile.user_id
        ? profile.display_name
        : (buyerNameByUserId.get(a.winner_user_id) ?? "Winning Buyer")
      : null,
    winning_price: a.winning_price !== null ? Number(a.winning_price) : null,
    created_at: a.created_at,
  }));

  const fishermen: FishermanRecord[] = (fishermenRes.data ?? []).map((f) => ({
    id: f.id,
    owner_user_id: f.owner_user_id,
    auction_id: f.auction_id,
    transaction_id: f.transaction_id,
    name: f.name,
    mobile: f.mobile,
    address: f.address,
    catch_details: f.catch_details,
    kg_contributed: f.kg_contributed !== null ? Number(f.kg_contributed) : null,
    notes: f.notes,
    created_at: f.created_at,
  }));

  const transactionSummaries: TransactionSummary[] = (txSummaryRes.data ?? [])
    .filter((t) => Boolean(t.transaction_id))
    .map((t) => ({
      transaction_id: t.transaction_id!,
      owner_user_id: t.owner_user_id ?? "",
      owner_boat_name:
        t.owner_user_id === profile.user_id ? (profile.boat_name ?? "My Boat") : "Harbour Boat",
      transaction_name: t.transaction_name ?? "Direct Sale",
      fish_name: t.fish_name ?? "",
      total_kg: Number(t.total_kg ?? 0),
      base_price_per_kg: Number(t.base_price_per_kg ?? 0),
      sold_kg: Number(t.sold_kg ?? 0),
      remaining_kg: Number(t.remaining_kg ?? 0),
      total_amount: Number(t.total_amount ?? 0),
      total_paid: Number(t.total_paid ?? 0),
      outstanding_amount: Number(t.outstanding_amount ?? 0),
      payment_status: (t.payment_status as PaymentStatus) ?? "not_paid",
      created_at: t.created_at ?? new Date().toISOString(),
    }));

  const transactionBuyerSummaries: TransactionBuyerSummary[] = (txBuyersRes.data ?? [])
    .filter((tb) => Boolean(tb.transaction_buyer_id && tb.transaction_id))
    .map((tb) => {
      const parent = txNameMap.get(tb.transaction_id!);
      return {
        transaction_buyer_id: tb.transaction_buyer_id!,
        transaction_id: tb.transaction_id!,
        transaction_name: parent?.transaction_name ?? "Direct Sale",
        fish_name: parent?.fish_name ?? "Seafood Lot",
        owner_user_id: parent?.owner_user_id ?? "",
        owner_boat_name:
          parent?.owner_user_id === profile.user_id
            ? (profile.boat_name ?? "My Boat")
            : "Harbour Boat",
        buyer_user_id: tb.buyer_user_id,
        buyer_company_name: tb.buyer_company_name ?? "",
        buyer_name: tb.buyer_name ?? "",
        mobile: tb.mobile ?? "",
        purchased_kg: Number(tb.purchased_kg ?? 0),
        price_per_kg: Number(tb.price_per_kg ?? 0),
        total_amount: Number(tb.total_amount ?? 0),
        total_paid: Number(tb.total_paid ?? 0),
        outstanding_amount: Number(tb.outstanding_amount ?? 0),
        payment_status: (tb.payment_status as PaymentStatus) ?? "not_paid",
        created_at: parent?.created_at ?? new Date().toISOString(),
      };
    });

  const payments: PaymentRecord[] = (paymentsRes.data ?? []).map((p) => ({
    id: p.id,
    transaction_buyer_id: p.transaction_buyer_id,
    amount: Number(p.amount),
    payment_mode: p.payment_mode,
    reference_number: p.reference_number,
    notes: p.notes,
    created_at: p.created_at,
  }));

  return {
    profile,
    auctions,
    bids,
    fishermen,
    buyerDirectory,
    transactionSummaries,
    transactionBuyerSummaries,
    payments,
  };
}

export async function createCloudAuction(input: CreateAuctionInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_fishreo_auction", {
    p_auction_name: input.auction_name?.trim() ?? "",
    p_description: input.description?.trim() ?? "",
    p_ends_at: new Date(input.ends_at).toISOString(),
    p_estimated_quantity_kg: input.estimated_quantity_kg,
    p_fish_name: input.fish_name.trim(),
    p_minimum_bid_increment: input.minimum_bid_increment,
    p_publish: input.publish,
    p_starting_price: input.starting_price,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function publishCloudAuction(auctionId: string): Promise<void> {
  const { error } = await supabase
    .from("auctions")
    .update({ status: "active", starts_at: new Date().toISOString() })
    .eq("id", auctionId);
  if (error) {
    throw new Error(
      "Draft publishing requires an active-update policy in Cloud; publish immediately when creating new auctions.",
    );
  }
}

export async function placeCloudBid(auctionId: string, amount: number): Promise<void> {
  const { error } = await supabase.rpc("place_fishreo_bid", {
    p_auction_id: auctionId,
    p_amount: amount,
  });
  if (error) throw new Error(error.message);
}

export async function confirmCloudAuction(auctionId: string): Promise<void> {
  const { error } = await supabase.rpc("confirm_fishreo_auction", {
    p_auction_id: auctionId,
  });
  if (error) throw new Error(error.message);
}

export async function cancelCloudAuction(auctionId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_fishreo_auction", {
    p_auction_id: auctionId,
  });
  if (error) throw new Error(error.message);
}

export async function createCloudTransaction(input: CreateTransactionInput): Promise<string> {
  const allocationsPayload: Json = input.buyer_allocations.map((a) => ({
    buyer_user_id: a.buyer_user_id ?? null,
    buyer_company_name: a.buyer_company_name?.trim() ?? null,
    buyer_name: a.buyer_name?.trim() ?? null,
    mobile: a.mobile?.trim() ?? null,
    purchased_kg: a.purchased_kg,
    price_per_kg: a.price_per_kg,
  }));

  const fishermenPayload: Json = input.fishermen.map((f) => ({
    name: f.name.trim(),
    mobile: f.mobile.trim(),
    address: f.address?.trim() ?? null,
    catch_details: f.catch_details?.trim() ?? null,
    kg_contributed: f.kg_contributed ?? null,
    notes: f.notes?.trim() ?? null,
  }));

  const { data, error } = await supabase.rpc("create_fishreo_transaction", {
    p_transaction_name: input.transaction_name.trim(),
    p_fish_name: input.fish_name.trim(),
    p_total_kg: input.total_kg,
    p_base_price_per_kg: input.base_price_per_kg,
    p_buyer_allocations: allocationsPayload,
    p_fishermen: fishermenPayload,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function addCloudTransactionBuyerFallback(
  input: AddTransactionBuyerInput,
): Promise<string> {
  const { data: txRow, error: txErr } = await supabase
    .from("direct_transactions")
    .select("*")
    .eq("id", input.transaction_id)
    .single();
  if (txErr || !txRow) {
    throw new Error(txErr?.message ?? "Direct sale lot not found");
  }

  const { data: existingRows } = await supabase
    .from("transaction_buyers")
    .select("purchased_kg")
    .eq("transaction_id", input.transaction_id);
  const sold = (existingRows ?? []).reduce((s, r) => s + Number(r.purchased_kg), 0);
  const nextSold = Number((sold + input.purchased_kg).toFixed(2));
  const totalKg = Number(txRow.total_kg);

  if (nextSold > totalKg) {
    if (!input.expand_lot_if_needed) {
      throw new Error(
        `Quantity (${input.purchased_kg} kg) exceeds remaining catch (${Math.max(totalKg - sold, 0)} kg)`,
      );
    }
    const { error: upErr } = await supabase
      .from("direct_transactions")
      .update({ total_kg: nextSold })
      .eq("id", input.transaction_id);
    if (upErr) throw new Error(upErr.message);
  }

  let buyerCompany = input.buyer_company_name?.trim() ?? "";
  let buyerName = input.buyer_name?.trim() ?? "";
  let mobile = input.mobile?.trim() ?? "";
  if (input.buyer_user_id) {
    const { data: bp } = await supabase
      .from("profiles")
      .select("buyer_company_name, buyer_name, mobile, display_name")
      .eq("user_id", input.buyer_user_id)
      .single();
    if (!bp) throw new Error("Choose a registered buyer account");
    buyerCompany = bp.buyer_company_name ?? bp.display_name;
    buyerName = bp.buyer_name ?? bp.display_name;
    mobile = bp.mobile ?? "";
  }

  const { data: inserted, error: insErr } = await supabase
    .from("transaction_buyers")
    .insert({
      transaction_id: input.transaction_id,
      buyer_user_id: input.buyer_user_id ?? null,
      buyer_company_name: buyerCompany,
      buyer_name: buyerName,
      mobile,
      purchased_kg: Number(input.purchased_kg),
      price_per_kg: Number(
        input.price_per_kg > 0 ? input.price_per_kg : Number(txRow.base_price_per_kg),
      ),
    })
    .select("id")
    .single();
  if (insErr || !inserted) {
    throw new Error(insErr?.message ?? "Could not add buyer to direct sale");
  }
  return inserted.id;
}

export async function recordCloudPayment(input: RecordPaymentInput): Promise<string> {
  const { data, error } = await supabase.rpc("record_fishreo_payment", {
    p_transaction_buyer_id: input.transaction_buyer_id,
    p_amount: input.amount,
    p_payment_mode: input.payment_mode,
    p_reference_number: input.reference_number?.trim() ?? "",
    p_notes: input.notes?.trim() ?? "",
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function upsertCloudFisherman(
  userId: string,
  input: UpsertFishermanInput,
): Promise<void> {
  const payload = {
    owner_user_id: userId,
    auction_id: input.auction_id || null,
    transaction_id: input.transaction_id || null,
    name: input.name.trim(),
    mobile: input.mobile.trim(),
    address: input.address?.trim() || null,
    catch_details: input.catch_details?.trim() || null,
    kg_contributed: input.kg_contributed && input.kg_contributed > 0 ? input.kg_contributed : null,
    notes: input.notes?.trim() || null,
  };

  if (input.id) {
    const { error } = await supabase
      .from("fishermen")
      .update(payload)
      .eq("id", input.id)
      .eq("owner_user_id", userId);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from("fishermen").insert(payload);
  if (error) throw new Error(error.message);
}

export async function deleteCloudFisherman(userId: string, fishermanId: string): Promise<void> {
  const { error } = await supabase
    .from("fishermen")
    .delete()
    .eq("id", fishermanId)
    .eq("owner_user_id", userId);
  if (error) throw new Error(error.message);
}

export async function updateCloudProfile(
  profile: FishReoProfile,
  input: UpdateProfileInput,
): Promise<FishReoProfile> {
  const payload =
    profile.role === "boat"
      ? {
          display_name: input.display_name.trim(),
          mobile: input.mobile.trim(),
          address: input.address?.trim() || null,
          boat_name: input.boat_name?.trim() || null,
          boat_license_number: input.boat_license_number?.trim() || null,
          owner_name: input.owner_name?.trim() || null,
        }
      : {
          display_name: input.display_name.trim(),
          mobile: input.mobile.trim(),
          address: input.address?.trim() || null,
          buyer_company_name: input.buyer_company_name?.trim() || null,
          buyer_name: input.buyer_name?.trim() || null,
        };

  const { error } = await supabase.from("profiles").update(payload).eq("user_id", profile.user_id);

  if (error) throw new Error(error.message);
  return fetchCloudProfile(profile.user_id);
}
