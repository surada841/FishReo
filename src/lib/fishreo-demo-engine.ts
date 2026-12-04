import { createSeededDemoDatabase } from "./fishreo-sample-data";
import { getAuctionPricingSummary } from "./fishreo-types";
import type {
  AccountRole,
  AddTransactionBuyerInput,
  AuctionBidRecord,
  AuctionPaymentRecord,
  AuctionRecord,
  BuyerDirectoryEntry,
  CreateAuctionInput,
  CreateTransactionBuyerInput,
  CreateTransactionInput,
  DemoDatabaseState,
  DirectTransactionRecord,
  FishermanRecord,
  FishReoProfile,
  PaymentRecord,
  PaymentStatus,
  RecordAuctionPaymentInput,
  RecordPaymentInput,
  RegisterAccountInput,
  TransactionBuyerRecord,
  TransactionBuyerSummary,
  TransactionSummary,
  UpdateProfileInput,
  UpsertFishermanInput,
} from "./fishreo-types";

export const DEMO_DB_STORAGE_KEY = "fishreo.demo.db.v3";
export const DEMO_SESSION_STORAGE_KEY = "fishreo.demo.userId.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadDemoDatabase(): DemoDatabaseState {
  if (!isBrowser()) {
    return createSeededDemoDatabase();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_DB_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeededDemoDatabase();
      saveDemoDatabase(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<DemoDatabaseState>;
    if (
      parsed &&
      parsed.version === 3 &&
      Array.isArray(parsed.profiles) &&
      Array.isArray(parsed.auctions) &&
      Array.isArray(parsed.auction_bids) &&
      Array.isArray(parsed.fishermen) &&
      Array.isArray(parsed.direct_transactions) &&
      Array.isArray(parsed.transaction_buyers) &&
      Array.isArray(parsed.payments)
    ) {
      return parsed as DemoDatabaseState;
    }
  } catch {
    // Fall through to reseed corrupted storage
  }
  const fresh = createSeededDemoDatabase();
  saveDemoDatabase(fresh);
  return fresh;
}

export function saveDemoDatabase(db: DemoDatabaseState): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(DEMO_DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues
  }
}

export function resetDemoDatabase(): DemoDatabaseState {
  const seeded = createSeededDemoDatabase();
  saveDemoDatabase(seeded);
  return seeded;
}

export function getSavedDemoUserId(): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSavedDemoUserId(userId: string | null): void {
  if (!isBrowser()) return;
  try {
    if (userId) {
      window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, userId);
    } else {
      window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

function resolvePaymentStatus(totalAmount: number, totalPaid: number): PaymentStatus {
  if (totalPaid <= 0) return "not_paid";
  if (totalPaid < totalAmount) return "partially_paid";
  return "fully_paid";
}

export function getVisibleAuctionsForUser(db: DemoDatabaseState, userId: string): AuctionRecord[] {
  const bidAuctionIds = new Set(
    db.auction_bids.filter((b) => b.bidder_id === userId).map((b) => b.auction_id),
  );
  return db.auctions
    .filter(
      (a) =>
        a.status === "active" ||
        a.boat_user_id === userId ||
        a.winner_user_id === userId ||
        bidAuctionIds.has(a.id),
    )
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getAuctionBidsForUser(
  db: DemoDatabaseState,
  userId: string,
  role: AccountRole,
): AuctionBidRecord[] {
  const visibleAuctionIds = new Set(getVisibleAuctionsForUser(db, userId).map((a) => a.id));
  const ownBoatAuctionIds = new Set(
    db.auctions.filter((a) => a.boat_user_id === userId).map((a) => a.id),
  );
  return db.auction_bids
    .filter((bid) => {
      if (ownBoatAuctionIds.has(bid.auction_id)) return true;
      if (bid.bidder_id === userId) return true;
      // In demo mode, buyers can see active bids on live auctions to track market price transparently
      return role === "buyer" && visibleAuctionIds.has(bid.auction_id);
    })
    .sort(
      (a, b) =>
        b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
}

export function getBuyerDirectory(db: DemoDatabaseState): BuyerDirectoryEntry[] {
  return db.profiles
    .filter((p) => p.role === "buyer" && p.buyer_company_name && p.buyer_name)
    .map((p) => ({
      user_id: p.user_id,
      buyer_company_name: p.buyer_company_name!,
      buyer_name: p.buyer_name!,
      mobile: p.mobile,
    }));
}

export function getTransactionBuyerSummaries(
  db: DemoDatabaseState,
  userId: string,
): TransactionBuyerSummary[] {
  const txMap = new Map(db.direct_transactions.map((t) => [t.id, t]));
  const boatMap = new Map(db.profiles.map((p) => [p.user_id, p]));
  const paidByBuyerId = new Map<string, number>();

  for (const payment of db.payments) {
    paidByBuyerId.set(
      payment.transaction_buyer_id,
      (paidByBuyerId.get(payment.transaction_buyer_id) ?? 0) + payment.amount,
    );
  }

  return db.transaction_buyers
    .filter((tb) => {
      const tx = txMap.get(tb.transaction_id);
      if (!tx) return false;
      return tx.owner_user_id === userId || tb.buyer_user_id === userId;
    })
    .map((tb) => {
      const tx = txMap.get(tb.transaction_id)!;
      const boatProfile = boatMap.get(tx.owner_user_id);
      const totalAmount = Number((tb.purchased_kg * tb.price_per_kg).toFixed(2));
      const totalPaid = Number((paidByBuyerId.get(tb.id) ?? 0).toFixed(2));
      const outstanding = Number(Math.max(totalAmount - totalPaid, 0).toFixed(2));
      return {
        transaction_buyer_id: tb.id,
        transaction_id: tb.transaction_id,
        transaction_name: tx.transaction_name,
        fish_name: tx.fish_name,
        owner_user_id: tx.owner_user_id,
        owner_boat_name: tx.owner_boat_name ?? boatProfile?.boat_name ?? "Harbour Boat",
        buyer_user_id: tb.buyer_user_id,
        buyer_company_name: tb.buyer_company_name,
        buyer_name: tb.buyer_name,
        mobile: tb.mobile,
        purchased_kg: tb.purchased_kg,
        price_per_kg: tb.price_per_kg,
        total_amount: totalAmount,
        total_paid: totalPaid,
        outstanding_amount: outstanding,
        payment_status: resolvePaymentStatus(totalAmount, totalPaid),
        created_at: tb.created_at,
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getTransactionSummaries(
  db: DemoDatabaseState,
  userId: string,
): TransactionSummary[] {
  const boatMap = new Map(db.profiles.map((p) => [p.user_id, p]));
  const buyerSummaries = getTransactionBuyerSummaries(db, userId);

  return db.direct_transactions
    .filter((tx) => {
      if (tx.owner_user_id === userId) return true;
      return db.transaction_buyers.some(
        (tb) => tb.transaction_id === tx.id && tb.buyer_user_id === userId,
      );
    })
    .map((tx) => {
      const allAllocationsForTx = db.transaction_buyers.filter((tb) => tb.transaction_id === tx.id);
      const allocIds = new Set(allAllocationsForTx.map((tb) => tb.id));
      const soldKg = Number(
        allAllocationsForTx.reduce((acc, tb) => acc + tb.purchased_kg, 0).toFixed(2),
      );
      const totalAmount = Number(
        allAllocationsForTx
          .reduce((acc, tb) => acc + tb.purchased_kg * tb.price_per_kg, 0)
          .toFixed(2),
      );
      const totalPaid = Number(
        db.payments
          .filter((p) => allocIds.has(p.transaction_buyer_id))
          .reduce((acc, p) => acc + p.amount, 0)
          .toFixed(2),
      );
      const outstanding = Number(Math.max(totalAmount - totalPaid, 0).toFixed(2));
      const boatProfile = boatMap.get(tx.owner_user_id);

      // Keep buyerSummaries referenced so TypeScript doesn't flag unused
      void buyerSummaries;

      return {
        transaction_id: tx.id,
        owner_user_id: tx.owner_user_id,
        owner_boat_name: tx.owner_boat_name ?? boatProfile?.boat_name ?? "Harbour Boat",
        transaction_name: tx.transaction_name,
        fish_name: tx.fish_name,
        total_kg: tx.total_kg,
        base_price_per_kg: tx.base_price_per_kg,
        sold_kg: soldKg,
        remaining_kg: Number(Math.max(tx.total_kg - soldKg, 0).toFixed(2)),
        total_amount: totalAmount,
        total_paid: totalPaid,
        outstanding_amount: outstanding,
        payment_status: resolvePaymentStatus(totalAmount, totalPaid),
        created_at: tx.created_at,
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getVisiblePayments(db: DemoDatabaseState, userId: string): PaymentRecord[] {
  const visibleBuyerIds = new Set(
    getTransactionBuyerSummaries(db, userId).map((tb) => tb.transaction_buyer_id),
  );
  return db.payments
    .filter((p) => visibleBuyerIds.has(p.transaction_buyer_id))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function registerDemoAccountInDb(
  db: DemoDatabaseState,
  input: RegisterAccountInput,
): { db: DemoDatabaseState; profile: FishReoProfile } {
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedMobile = input.mobile.trim();

  if (db.profiles.some((p) => p.email.toLowerCase() === normalizedEmail)) {
    throw new Error("An account with this email already exists in the demo workspace");
  }
  if (db.profiles.some((p) => p.mobile === normalizedMobile)) {
    throw new Error("This mobile number is already registered");
  }

  if (input.role === "boat") {
    const boatName = input.boat_name?.trim() ?? "";
    const license = input.boat_license_number?.trim() ?? "";
    const owner = input.owner_name?.trim() ?? "";
    if (!boatName || !license || !owner) {
      throw new Error("Boat name, licence number and owner name are required");
    }
    if (
      db.profiles.some(
        (p) =>
          p.boat_license_number && p.boat_license_number.toLowerCase() === license.toLowerCase(),
      )
    ) {
      throw new Error("This boat licence number is already registered");
    }
    const profile: FishReoProfile = {
      user_id: makeId("demo-boat"),
      role: "boat",
      display_name: owner,
      email: normalizedEmail,
      mobile: normalizedMobile,
      address: input.address?.trim() || null,
      boat_name: boatName,
      boat_license_number: license,
      owner_name: owner,
      buyer_company_name: null,
      buyer_name: null,
      created_at: new Date().toISOString(),
    };
    const nextDb = { ...db, profiles: [...db.profiles, profile] };
    saveDemoDatabase(nextDb);
    return { db: nextDb, profile };
  }

  const company = input.buyer_company_name?.trim() ?? "";
  const buyer = input.buyer_name?.trim() ?? "";
  if (!company || !buyer) {
    throw new Error("Company name and buyer name are required");
  }
  const profile: FishReoProfile = {
    user_id: makeId("demo-buyer"),
    role: "buyer",
    display_name: buyer,
    email: normalizedEmail,
    mobile: normalizedMobile,
    address: input.address?.trim() || null,
    boat_name: null,
    boat_license_number: null,
    owner_name: null,
    buyer_company_name: company,
    buyer_name: buyer,
    created_at: new Date().toISOString(),
  };
  const nextDb = { ...db, profiles: [...db.profiles, profile] };
  saveDemoDatabase(nextDb);
  return { db: nextDb, profile };
}

export function createDemoAuctionInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: CreateAuctionInput,
): { db: DemoDatabaseState; auctionId: string } {
  if (user.role !== "boat") {
    throw new Error("Only boat accounts can create auctions");
  }
  const endDate = new Date(input.ends_at);
  if (
    !input.fish_name.trim() ||
    input.estimated_quantity_kg <= 0 ||
    input.starting_price <= 0 ||
    input.minimum_bid_increment <= 0 ||
    Number.isNaN(endDate.getTime()) ||
    endDate.getTime() <= Date.now()
  ) {
    throw new Error("Check the fish, quantity, pricing and future end time");
  }

  const nowIso = new Date().toISOString();
  const auction: AuctionRecord = {
    id: makeId("auc"),
    boat_user_id: user.user_id,
    boat_name: user.boat_name ?? "Harbour Vessel",
    owner_name: user.owner_name ?? user.display_name,
    auction_name: input.auction_name?.trim() || null,
    fish_name: input.fish_name.trim(),
    estimated_quantity_kg: Number(input.estimated_quantity_kg),
    starting_price: Number(input.starting_price),
    minimum_bid_increment: Number(input.minimum_bid_increment),
    description: input.description?.trim() || null,
    starts_at: nowIso,
    ends_at: endDate.toISOString(),
    status: input.publish ? "active" : "draft",
    winner_user_id: null,
    winner_name: null,
    winning_price: null,
    winning_rate_per_kg: null,
    proposed_weight_kg: null,
    actual_weight_kg: null,
    weight_status: "not_started",
    final_total_price: null,
    created_at: nowIso,
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: [auction, ...db.auctions],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, auctionId: auction.id };
}

export function publishDemoAuctionInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
): DemoDatabaseState {
  const target = db.auctions.find((a) => a.id === auctionId);
  if (!target || target.boat_user_id !== user.user_id) {
    throw new Error("Auction not found");
  }
  if (target.status !== "draft") {
    throw new Error("Only draft auctions can be published");
  }
  if (new Date(target.ends_at).getTime() <= Date.now()) {
    throw new Error("Cannot publish an auction whose end time has already passed");
  }
  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: db.auctions.map((a) =>
      a.id === auctionId ? { ...a, status: "active", starts_at: new Date().toISOString() } : a,
    ),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

export function placeDemoBidInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
  amount: number,
): { db: DemoDatabaseState; bid: AuctionBidRecord } {
  if (user.role !== "buyer") {
    throw new Error("Only buyer accounts can bid");
  }
  const auction = db.auctions.find((a) => a.id === auctionId);
  if (
    !auction ||
    auction.status !== "active" ||
    new Date(auction.ends_at).getTime() <= Date.now()
  ) {
    throw new Error("This auction is no longer accepting bids");
  }
  if (auction.boat_user_id === user.user_id) {
    throw new Error("You cannot bid on your own auction");
  }

  const existingBids = db.auction_bids
    .filter((b) => b.auction_id === auctionId)
    .sort(
      (a, b) =>
        b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );

  const currentHighest = existingBids[0]?.amount ?? null;
  const minAllowed =
    currentHighest === null
      ? auction.starting_price
      : currentHighest + auction.minimum_bid_increment;

  if (!Number.isFinite(amount) || amount < minAllowed) {
    throw new Error(`Your bid must be at least ${minAllowed}`);
  }

  const bid: AuctionBidRecord = {
    id: makeId("bid"),
    auction_id: auctionId,
    bidder_id: user.user_id,
    bidder_name: user.display_name,
    amount: Number(amount),
    created_at: new Date().toISOString(),
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    auction_bids: [bid, ...db.auction_bids],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, bid };
}

export function confirmDemoAuctionInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
): DemoDatabaseState {
  const auction = db.auctions.find((a) => a.id === auctionId);
  if (!auction || auction.boat_user_id !== user.user_id) {
    throw new Error("Auction not found");
  }
  if (auction.status !== "active" || new Date(auction.ends_at).getTime() > Date.now()) {
    throw new Error("The auction is still running");
  }

  const topBid = db.auction_bids
    .filter((b) => b.auction_id === auctionId)
    .sort(
      (a, b) =>
        b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    )[0];

  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: db.auctions.map((a) =>
      a.id === auctionId
        ? {
            ...a,
            status: "completed",
            winner_user_id: topBid ? topBid.bidder_id : null,
            winner_name: topBid ? topBid.bidder_name : null,
            winning_price: topBid ? topBid.amount : null,
            winning_rate_per_kg: topBid ? topBid.amount : null,
            weight_status: topBid ? "awaiting_buyer" : "not_started",
            proposed_weight_kg: null,
            actual_weight_kg: null,
            final_total_price: null,
          }
        : a,
    ),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

export function getVisibleAuctionPayments(
  db: DemoDatabaseState,
  userId: string,
): AuctionPaymentRecord[] {
  const auctionMap = new Map(db.auctions.map((a) => [a.id, a]));
  return (db.auction_payments ?? [])
    .filter((p) => {
      const a = auctionMap.get(p.auction_id);
      if (!a) return false;
      return a.boat_user_id === userId || a.winner_user_id === userId || p.payer_user_id === userId;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

/**
 * Winning buyer submits the exact weighed fish weight (kg) after weighing all fishes.
 * Keeps actual_weight_kg and final_total_price unfinalized until the boat owner accepts.
 */
export function submitDemoAuctionWeightInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
  weighedKg: number,
  note?: string,
): DemoDatabaseState {
  if (user.role !== "buyer") {
    throw new Error("Only the winning buyer can submit weighed fish quantity");
  }
  const auction = db.auctions.find((a) => a.id === auctionId);
  if (!auction) {
    throw new Error("Auction lot not found");
  }
  if (auction.status !== "completed" || auction.winner_user_id !== user.user_id) {
    throw new Error("Only the winning buyer on a completed auction can update weighed kg");
  }
  if (auction.weight_status === "accepted") {
    throw new Error("Real weight has already been accepted by the boat owner");
  }
  if (!Number.isFinite(weighedKg) || weighedKg <= 0) {
    throw new Error("Weighed quantity must be greater than zero kg");
  }

  const normalizedKg = Number(Number(weighedKg).toFixed(2));
  const nowIso = new Date().toISOString();

  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: db.auctions.map((a) =>
      a.id === auctionId
        ? {
            ...a,
            proposed_weight_kg: normalizedKg,
            weight_status: "pending_boat_approval",
            weight_submitted_at: nowIso,
            weight_note: note?.trim() || null,
          }
        : a,
    ),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

/**
 * Boat owner accepts or rejects the real kg submitted by the winning buyer.
 * Only on accept does actual_weight_kg update and final_total_price calculate.
 */
export function decideDemoAuctionWeightInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
  decision: "accept" | "reject",
  note?: string,
): DemoDatabaseState {
  if (user.role !== "boat") {
    throw new Error("Only the initiating boat owner can approve weighed fish quantity");
  }
  const auction = db.auctions.find((a) => a.id === auctionId);
  if (!auction || auction.boat_user_id !== user.user_id) {
    throw new Error("Auction lot not found for your vessel");
  }
  if (auction.status !== "completed" || !auction.winner_user_id) {
    throw new Error("Auction must be completed with a winning buyer first");
  }
  if (auction.weight_status !== "pending_boat_approval" || !auction.proposed_weight_kg) {
    throw new Error("No buyer-submitted real weight is pending your approval");
  }

  const nowIso = new Date().toISOString();
  const pricing = getAuctionPricingSummary(auction);

  if (decision === "accept") {
    const realKg = Number(auction.proposed_weight_kg.toFixed(2));
    const finalTotal = Number((realKg * pricing.ratePerKg).toFixed(2));
    const nextDb: DemoDatabaseState = {
      ...db,
      auctions: db.auctions.map((a) =>
        a.id === auctionId
          ? {
              ...a,
              actual_weight_kg: realKg,
              weight_status: "accepted",
              weight_accepted_at: nowIso,
              weight_note: note?.trim() || a.weight_note || null,
              final_total_price: finalTotal,
            }
          : a,
      ),
    };
    saveDemoDatabase(nextDb);
    return nextDb;
  }

  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: db.auctions.map((a) =>
      a.id === auctionId
        ? {
            ...a,
            weight_status: "awaiting_buyer",
            actual_weight_kg: null,
            final_total_price: null,
            weight_note: note?.trim() || "Boat owner requested re-weighing",
          }
        : a,
    ),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

export function recordDemoAuctionPaymentInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: RecordAuctionPaymentInput,
): { db: DemoDatabaseState; paymentId: string } {
  if (user.role !== "boat") {
    throw new Error("Only boat owners can record incoming auction settlement payments");
  }
  const auction = db.auctions.find(
    (a) => a.id === input.auction_id && a.boat_user_id === user.user_id,
  );
  if (!auction || !auction.winner_user_id) {
    throw new Error("Completed won auction lot not found");
  }
  const pricing = getAuctionPricingSummary(auction);
  if (!pricing.isFinalized || pricing.finalTotal === null) {
    throw new Error("Accept the buyer's real weighed kg before recording auction payments");
  }
  const existingPaid = (db.auction_payments ?? [])
    .filter((p) => p.auction_id === auction.id)
    .reduce((sum, p) => sum + p.amount, 0);
  const outstanding = Number(Math.max(pricing.finalTotal - existingPaid, 0).toFixed(2));

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }
  if (Number(input.amount.toFixed(2)) > outstanding) {
    throw new Error(`Payment exceeds auction balance due (₹${outstanding.toFixed(2)})`);
  }

  const payment: AuctionPaymentRecord = {
    id: makeId("apay"),
    auction_id: auction.id,
    payer_user_id: auction.winner_user_id,
    amount: Number(input.amount.toFixed(2)),
    payment_mode: input.payment_mode,
    reference_number: input.reference_number?.trim() || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    auction_payments: [payment, ...(db.auction_payments ?? [])],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, paymentId: payment.id };
}

export function cancelDemoAuctionInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  auctionId: string,
): DemoDatabaseState {
  const auction = db.auctions.find((a) => a.id === auctionId);
  if (!auction || auction.boat_user_id !== user.user_id) {
    throw new Error("Auction not found");
  }
  if (auction.status !== "draft" && auction.status !== "active") {
    throw new Error("This auction cannot be cancelled");
  }
  if (db.auction_bids.some((b) => b.auction_id === auctionId)) {
    throw new Error("An auction with bids cannot be cancelled");
  }
  const nextDb: DemoDatabaseState = {
    ...db,
    auctions: db.auctions.map((a) => (a.id === auctionId ? { ...a, status: "cancelled" } : a)),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

function buildDemoTransactionBuyerRecord(
  db: DemoDatabaseState,
  transactionId: string,
  alloc: CreateTransactionBuyerInput,
  fallbackBasePrice: number,
  nowIso: string,
): TransactionBuyerRecord {
  const pricePerKg = alloc.price_per_kg > 0 ? alloc.price_per_kg : fallbackBasePrice;
  if (
    !Number.isFinite(alloc.purchased_kg) ||
    alloc.purchased_kg <= 0 ||
    !Number.isFinite(pricePerKg) ||
    pricePerKg <= 0
  ) {
    throw new Error("Buyer quantity and price must be greater than zero");
  }
  if (alloc.buyer_user_id) {
    const buyer = db.profiles.find((p) => p.user_id === alloc.buyer_user_id && p.role === "buyer");
    if (!buyer) {
      throw new Error("Choose a registered buyer account");
    }
    return {
      id: makeId("tb"),
      transaction_id: transactionId,
      buyer_user_id: buyer.user_id,
      buyer_company_name: buyer.buyer_company_name ?? buyer.display_name,
      buyer_name: buyer.buyer_name ?? buyer.display_name,
      mobile: buyer.mobile,
      purchased_kg: Number(alloc.purchased_kg),
      price_per_kg: Number(pricePerKg),
      created_at: nowIso,
    };
  }

  const company = alloc.buyer_company_name?.trim() ?? "";
  const buyerName = alloc.buyer_name?.trim() ?? "";
  const mobile = alloc.mobile?.trim() ?? "";
  if (!company || !buyerName || !mobile) {
    throw new Error("Enter buyer company, contact name, and mobile number");
  }
  return {
    id: makeId("tb"),
    transaction_id: transactionId,
    buyer_user_id: null,
    buyer_company_name: company,
    buyer_name: buyerName,
    mobile,
    purchased_kg: Number(alloc.purchased_kg),
    price_per_kg: Number(pricePerKg),
    created_at: nowIso,
  };
}

export function createDemoTransactionInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: CreateTransactionInput,
): { db: DemoDatabaseState; transactionId: string } {
  if (user.role !== "boat") {
    throw new Error("Only boat accounts can create sales");
  }
  if (
    !input.transaction_name.trim() ||
    !input.fish_name.trim() ||
    input.total_kg <= 0 ||
    input.base_price_per_kg <= 0
  ) {
    throw new Error("Check the transaction details");
  }
  if (input.buyer_allocations.length === 0) {
    throw new Error("Add at least one buyer allocation");
  }

  const soldKg = input.buyer_allocations.reduce((sum, item) => sum + item.purchased_kg, 0);
  if (soldKg <= 0 || soldKg > input.total_kg) {
    throw new Error("Buyer quantities cannot exceed the available catch");
  }

  const nowIso = new Date().toISOString();
  const txId = makeId("txn");
  const tx: DirectTransactionRecord = {
    id: txId,
    owner_user_id: user.user_id,
    owner_boat_name: user.boat_name ?? user.display_name,
    transaction_name: input.transaction_name.trim(),
    fish_name: input.fish_name.trim(),
    total_kg: Number(input.total_kg),
    base_price_per_kg: Number(input.base_price_per_kg),
    created_at: nowIso,
  };

  const newBuyers: TransactionBuyerRecord[] = input.buyer_allocations.map((alloc) =>
    buildDemoTransactionBuyerRecord(db, txId, alloc, input.base_price_per_kg, nowIso),
  );

  const newFishermen: FishermanRecord[] = input.fishermen.map((f) => ({
    id: makeId("fish"),
    owner_user_id: user.user_id,
    auction_id: null,
    transaction_id: txId,
    name: f.name.trim(),
    mobile: f.mobile.trim(),
    address: f.address?.trim() || null,
    catch_details: f.catch_details?.trim() || null,
    kg_contributed: f.kg_contributed && f.kg_contributed > 0 ? Number(f.kg_contributed) : null,
    notes: f.notes?.trim() || null,
    created_at: nowIso,
  }));

  const nextDb: DemoDatabaseState = {
    ...db,
    direct_transactions: [tx, ...db.direct_transactions],
    transaction_buyers: [...newBuyers, ...db.transaction_buyers],
    fishermen: [...newFishermen, ...db.fishermen],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, transactionId: txId };
}

/**
 * Adds a new buyer allocation (registered or walk-in) to an existing direct sale.
 * Optionally expands total_kg when the allocated catch exceeds remaining capacity.
 */
export function addDemoTransactionBuyerInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: AddTransactionBuyerInput,
): { db: DemoDatabaseState; transactionBuyerId: string } {
  if (user.role !== "boat") {
    throw new Error("Only boat accounts can add buyers to a direct sale");
  }
  const tx = db.direct_transactions.find((t) => t.id === input.transaction_id);
  if (!tx || tx.owner_user_id !== user.user_id) {
    throw new Error("Direct sale lot not found for your vessel");
  }

  const existingSoldKg = db.transaction_buyers
    .filter((tb) => tb.transaction_id === tx.id)
    .reduce((sum, tb) => sum + tb.purchased_kg, 0);
  const remainingKg = Number(Math.max(tx.total_kg - existingSoldKg, 0).toFixed(2));
  const nextSoldKg = Number((existingSoldKg + input.purchased_kg).toFixed(2));

  if (nextSoldKg > tx.total_kg && !input.expand_lot_if_needed) {
    throw new Error(
      `Quantity (${input.purchased_kg} kg) exceeds remaining catch (${remainingKg} kg). Enable lot expansion to add it.`,
    );
  }

  const nowIso = new Date().toISOString();
  const buyerRow = buildDemoTransactionBuyerRecord(db, tx.id, input, tx.base_price_per_kg, nowIso);

  const nextDb: DemoDatabaseState = {
    ...db,
    direct_transactions:
      nextSoldKg > tx.total_kg
        ? db.direct_transactions.map((t) => (t.id === tx.id ? { ...t, total_kg: nextSoldKg } : t))
        : db.direct_transactions,
    transaction_buyers: [...db.transaction_buyers, buyerRow],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, transactionBuyerId: buyerRow.id };
}

export function recordDemoPaymentInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: RecordPaymentInput,
): { db: DemoDatabaseState; paymentId: string } {
  if (user.role !== "boat") {
    throw new Error("Only boat accounts can record payments");
  }
  const buyerRow = db.transaction_buyers.find((tb) => tb.id === input.transaction_buyer_id);
  if (!buyerRow) {
    throw new Error("Buyer transaction not found");
  }
  const tx = db.direct_transactions.find((t) => t.id === buyerRow.transaction_id);
  if (!tx || tx.owner_user_id !== user.user_id) {
    throw new Error("You cannot record payment for this transaction");
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Payment must be greater than zero");
  }

  const dueAmount = buyerRow.purchased_kg * buyerRow.price_per_kg;
  const alreadyPaid = db.payments
    .filter((p) => p.transaction_buyer_id === input.transaction_buyer_id)
    .reduce((sum, p) => sum + p.amount, 0);

  if (input.amount > Number((dueAmount - alreadyPaid).toFixed(2))) {
    throw new Error("Payment exceeds the outstanding balance");
  }

  const payment: PaymentRecord = {
    id: makeId("pay"),
    transaction_buyer_id: input.transaction_buyer_id,
    amount: Number(input.amount),
    payment_mode: input.payment_mode,
    reference_number: input.reference_number?.trim() || null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    payments: [payment, ...db.payments],
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, paymentId: payment.id };
}

export function upsertDemoFishermanInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: UpsertFishermanInput,
): DemoDatabaseState {
  if (user.role !== "boat") {
    throw new Error("Only boat accounts can manage fishermen records");
  }
  if (!input.name.trim() || !input.mobile.trim()) {
    throw new Error("Fisherman name and mobile number are required");
  }

  if (input.id) {
    const existing = db.fishermen.find(
      (f) => f.id === input.id && f.owner_user_id === user.user_id,
    );
    if (!existing) {
      throw new Error("Fisherman record not found");
    }
    const nextDb: DemoDatabaseState = {
      ...db,
      fishermen: db.fishermen.map((f) =>
        f.id === input.id
          ? {
              ...f,
              auction_id: input.auction_id || null,
              transaction_id: input.transaction_id || null,
              name: input.name.trim(),
              mobile: input.mobile.trim(),
              address: input.address?.trim() || null,
              catch_details: input.catch_details?.trim() || null,
              kg_contributed:
                input.kg_contributed && input.kg_contributed > 0
                  ? Number(input.kg_contributed)
                  : null,
              notes: input.notes?.trim() || null,
            }
          : f,
      ),
    };
    saveDemoDatabase(nextDb);
    return nextDb;
  }

  const record: FishermanRecord = {
    id: makeId("fish"),
    owner_user_id: user.user_id,
    auction_id: input.auction_id || null,
    transaction_id: input.transaction_id || null,
    name: input.name.trim(),
    mobile: input.mobile.trim(),
    address: input.address?.trim() || null,
    catch_details: input.catch_details?.trim() || null,
    kg_contributed:
      input.kg_contributed && input.kg_contributed > 0 ? Number(input.kg_contributed) : null,
    notes: input.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    fishermen: [record, ...db.fishermen],
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

export function deleteDemoFishermanInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  fishermanId: string,
): DemoDatabaseState {
  const existing = db.fishermen.find(
    (f) => f.id === fishermanId && f.owner_user_id === user.user_id,
  );
  if (!existing) {
    throw new Error("Fisherman record not found");
  }
  const nextDb: DemoDatabaseState = {
    ...db,
    fishermen: db.fishermen.filter((f) => f.id !== fishermanId),
  };
  saveDemoDatabase(nextDb);
  return nextDb;
}

export function updateDemoProfileInDb(
  db: DemoDatabaseState,
  user: FishReoProfile,
  input: UpdateProfileInput,
): { db: DemoDatabaseState; profile: FishReoProfile } {
  if (!input.display_name.trim() || !input.mobile.trim()) {
    throw new Error("Display name and mobile are required");
  }
  if (
    user.role === "boat" &&
    (!input.boat_name?.trim() || !input.boat_license_number?.trim() || !input.owner_name?.trim())
  ) {
    throw new Error("Boat name, licence number and owner name are required");
  }
  if (user.role === "buyer" && (!input.buyer_company_name?.trim() || !input.buyer_name?.trim())) {
    throw new Error("Company name and buyer name are required");
  }

  const updated: FishReoProfile = {
    ...user,
    display_name: input.display_name.trim(),
    mobile: input.mobile.trim(),
    address: input.address?.trim() || null,
    boat_name: user.role === "boat" ? (input.boat_name?.trim() ?? user.boat_name) : null,
    boat_license_number:
      user.role === "boat" ? (input.boat_license_number?.trim() ?? user.boat_license_number) : null,
    owner_name: user.role === "boat" ? (input.owner_name?.trim() ?? user.owner_name) : null,
    buyer_company_name:
      user.role === "buyer" ? (input.buyer_company_name?.trim() ?? user.buyer_company_name) : null,
    buyer_name: user.role === "buyer" ? (input.buyer_name?.trim() ?? user.buyer_name) : null,
  };

  const nextDb: DemoDatabaseState = {
    ...db,
    profiles: db.profiles.map((p) => (p.user_id === user.user_id ? updated : p)),
    auctions: db.auctions.map((a) =>
      a.boat_user_id === user.user_id
        ? {
            ...a,
            boat_name: updated.boat_name ?? a.boat_name,
            owner_name: updated.owner_name ?? a.owner_name,
          }
        : a,
    ),
  };
  saveDemoDatabase(nextDb);
  return { db: nextDb, profile: updated };
}
