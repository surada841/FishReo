import { deleteCookie, getCookie, getRequestUrl, setCookie } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Json } from "@/integrations/supabase/types";
import type { CloudWorkspaceData } from "@/lib/fishreo-cloud";
import {
  formatCurrency,
  getAuctionPricingSummary,
  type AccountRole,
  type AuctionBidRecord,
  type AuctionPaymentRecord,
  type AuctionRecord,
  type BuyerDirectoryEntry,
  type CreateAuctionInput,
  type CreateTransactionInput,
  type FishermanRecord,
  type FishReoProfile,
  type PaymentMode,
  type PaymentRecord,
  type PaymentStatus,
  type RecordPaymentInput,
  type TransactionBuyerSummary,
  type TransactionSummary,
  type UpdateProfileInput,
  type UpsertFishermanInput,
} from "@/lib/fishreo-types";
import type {
  AccountStatus,
  AuditLogRecord,
  BoatDetailPayload,
  BuyerDetailPayload,
  ExtendedAccountRole,
  GlobalAuctionDetailPayload,
  GlobalAuctionRow,
  GlobalPaymentRow,
  GlobalTransactionDetailPayload,
  GlobalTransactionRow,
  ImpersonationState,
  ListGlobalAuctionsQuery,
  ListGlobalTransactionsQuery,
  ListUsersQuery,
  ManagedUserRecord,
  PaginatedResult,
  SessionContextPayload,
  SuperAdminDashboardStats,
  SuperAdminReportsPayload,
  SuperAdminSettingsPayload,
  UpdateManagedUserInput,
  UserActivityEntry,
} from "@/lib/super-admin-types";
import { getCloudAuctionExtensions } from "./auction-settlement.server";
import {
  signImpersonationToken,
  verifyImpersonationToken,
  type ImpersonationTokenPayload,
} from "./impersonation-crypto.server";

export const IMPERSONATION_COOKIE_NAME = "fishreo_impersonation";

// Dynamic untyped query helper for extended Super Admin columns/tables until
// Lovable Cloud regenerates src/integrations/supabase/types.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DynamicAdminClient = SupabaseClient<any, any, any>;

interface RawProfileRow {
  user_id: string;
  display_name: string;
  boat_name: string | null;
  boat_license_number: string | null;
  owner_name: string | null;
  buyer_company_name: string | null;
  buyer_name: string | null;
  mobile: string | null;
  email: string;
  address: string | null;
  account_status?: AccountStatus | null;
  last_login_at?: string | null;
  created_at: string;
}

interface RawUserRoleRow {
  user_id: string;
  role: ExtendedAccountRole;
  created_at: string;
}

interface RawAuctionRow {
  id: string;
  boat_user_id: string;
  auction_name: string | null;
  fish_name: string;
  estimated_quantity_kg: number | string;
  starting_price: number | string;
  minimum_bid_increment: number | string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: AuctionRecord["status"];
  winner_user_id: string | null;
  winning_price: number | string | null;
  created_at: string;
}

interface RawBidRow {
  id: string;
  auction_id: string;
  bidder_id: string;
  bidder_name: string;
  amount: number | string;
  created_at: string;
}

interface RawTransactionRow {
  id: string;
  owner_user_id: string;
  transaction_name: string;
  fish_name: string;
  total_kg: number | string;
  base_price_per_kg: number | string;
  created_at: string;
}

interface RawTransactionBuyerRow {
  id: string;
  transaction_id: string;
  buyer_user_id: string | null;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
  purchased_kg: number | string;
  price_per_kg: number | string;
  created_at: string;
}

interface RawPaymentRow {
  id: string;
  transaction_buyer_id: string;
  amount: number | string;
  payment_mode: PaymentMode;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}

interface RawFishermanRow {
  id: string;
  owner_user_id: string;
  auction_id: string | null;
  transaction_id: string | null;
  name: string;
  mobile: string;
  address: string | null;
  catch_details: string | null;
  kg_contributed: number | string | null;
  notes: string | null;
  created_at: string;
}

interface RawAuditLogRow {
  id: string;
  actor_user_id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_user_id: string | null;
  target_email: string | null;
  target_name: string | null;
  metadata: Json | null;
  created_at: string;
}

interface RawImpersonationSessionRow {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
  end_reason: string | null;
}

const DEFAULT_ADMIN_SETTINGS: SuperAdminSettingsPayload = {
  impersonationTtlMinutes: 30,
  requireConfirmationForImpersonation: true,
  auditRetentionDays: 365,
  maintenanceBanner: "",
};

async function getAdminClient(): Promise<DynamicAdminClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as DynamicAdminClient;
}

function getSigningSecret(): string {
  const secret =
    process.env["FISHREO_IMPERSONATION_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) {
    throw new Error(
      "Missing server secret (SUPABASE_SERVICE_ROLE_KEY / FISHREO_IMPERSONATION_SECRET). Configure Lovable Cloud Secrets to enable Super Admin operations.",
    );
  }
  return secret;
}

function isSecureCookieContext(): boolean {
  try {
    const url = getRequestUrl();
    return url.protocol === "https:";
  } catch {
    return process.env["NODE_ENV"] === "production";
  }
}

function normalizeDatabaseError(error: { message: string; code?: string }): Error {
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    /does not exist|invalid input value for enum/i.test(error.message)
  ) {
    return new Error(
      `Backend schema update required in Lovable Cloud before using this Super Admin feature (${error.message}).`,
    );
  }
  return new Error(error.message);
}

function toFishReoProfile(row: RawProfileRow, role: AccountRole): FishReoProfile {
  return {
    user_id: row.user_id,
    role,
    display_name: row.display_name,
    email: row.email,
    mobile: row.mobile ?? "",
    address: row.address,
    boat_name: row.boat_name,
    boat_license_number: row.boat_license_number,
    owner_name: row.owner_name,
    buyer_company_name: row.buyer_company_name,
    buyer_name: row.buyer_name,
    created_at: row.created_at,
  };
}

function toManagedUser(row: RawProfileRow, role: "boat" | "buyer"): ManagedUserRecord {
  return {
    user_id: row.user_id,
    role,
    display_name: row.display_name,
    email: row.email,
    mobile: row.mobile ?? "",
    address: row.address,
    boat_name: row.boat_name,
    boat_license_number: row.boat_license_number,
    owner_name: row.owner_name,
    buyer_company_name: row.buyer_company_name,
    buyer_name: row.buyer_name,
    account_status: row.account_status === "inactive" ? "inactive" : "active",
    last_login_at: row.last_login_at ?? null,
    created_at: row.created_at,
  };
}

function resolvePaymentStatus(totalAmount: number, totalPaid: number): PaymentStatus {
  if (totalPaid <= 0) return "not_paid";
  if (totalPaid + 0.005 < totalAmount) return "partially_paid";
  return "fully_paid";
}

function formatMonthBucket(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
}

function toImpersonationState(payload: ImpersonationTokenPayload): ImpersonationState {
  return {
    sessionId: payload.sessionId,
    adminUserId: payload.adminUserId,
    adminEmail: payload.adminEmail,
    adminName: payload.adminName,
    targetUserId: payload.targetUserId,
    targetRole: payload.targetRole,
    targetDisplayName: payload.targetDisplayName,
    targetAccountLabel: payload.targetAccountLabel,
    startedAt: new Date(payload.iat).toISOString(),
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

async function safeWriteAuditLog(
  admin: DynamicAdminClient,
  entry: {
    actor_user_id: string;
    actor_email: string;
    actor_role: string;
    action: string;
    target_user_id?: string | null;
    target_email?: string | null;
    target_name?: string | null;
    metadata?: Json | null;
  },
): Promise<void> {
  try {
    await admin.from("audit_logs").insert({
      actor_user_id: entry.actor_user_id,
      actor_email: entry.actor_email,
      actor_role: entry.actor_role,
      action: entry.action,
      target_user_id: entry.target_user_id ?? null,
      target_email: entry.target_email ?? null,
      target_name: entry.target_name ?? null,
      metadata: entry.metadata ?? null,
    });
  } catch {
    // Do not break read flows if audit_logs migration is not yet deployed
  }
}

export async function verifyImpersonationFromCookie(
  callerUserId: string,
): Promise<{ active: ImpersonationTokenPayload | null; expired: boolean }> {
  const rawCookie = getCookie(IMPERSONATION_COOKIE_NAME);
  if (!rawCookie) {
    return { active: null, expired: false };
  }

  let secret: string;
  try {
    secret = getSigningSecret();
  } catch {
    deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
    return { active: null, expired: false };
  }

  const verified = await verifyImpersonationToken(rawCookie, secret);
  if (!verified.valid) {
    deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
    if (verified.expired && verified.payload && verified.payload.adminUserId === callerUserId) {
      try {
        const admin = await getAdminClient();
        await admin
          .from("impersonation_sessions")
          .update({ ended_at: new Date().toISOString(), end_reason: "expired" })
          .eq("id", verified.payload.sessionId)
          .is("ended_at", null);
        await safeWriteAuditLog(admin, {
          actor_user_id: verified.payload.adminUserId,
          actor_email: verified.payload.adminEmail,
          actor_role: "super_admin",
          action: "impersonation_expired",
          target_user_id: verified.payload.targetUserId,
          target_name: verified.payload.targetAccountLabel,
          metadata: { session_id: verified.payload.sessionId },
        });
      } catch {
        // Ignore logging failure if DB not yet migrated
      }
      return { active: null, expired: true };
    }
    return { active: null, expired: false };
  }

  if (verified.payload.adminUserId !== callerUserId) {
    deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
    return { active: null, expired: false };
  }

  // Confirm underlying admin user still holds super_admin role & session is active in DB
  try {
    const admin = await getAdminClient();
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", callerUserId)
      .single();
    if ((roleRow as RawUserRoleRow | null)?.role !== "super_admin") {
      deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
      return { active: null, expired: false };
    }
    const { data: sessRow } = await admin
      .from("impersonation_sessions")
      .select("ended_at")
      .eq("id", verified.payload.sessionId)
      .maybeSingle();
    if (sessRow && (sessRow as { ended_at: string | null }).ended_at) {
      deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
      return { active: null, expired: true };
    }
  } catch {
    // Allow signed cookie check if impersonation_sessions table hasn't been created yet
  }

  return { active: verified.payload, expired: false };
}

export async function requireVerifiedSuperAdmin(
  callerUserId: string,
): Promise<{ admin: DynamicAdminClient; adminProfile: RawProfileRow }> {
  const imp = await verifyImpersonationFromCookie(callerUserId);
  if (imp.active) {
    throw new Error(
      "Forbidden: Exit impersonation (Return to Super Admin) before accessing Super Admin operations.",
    );
  }

  const admin = await getAdminClient();
  const [roleRes, profileRes] = await Promise.all([
    admin.from("user_roles").select("role").eq("user_id", callerUserId).single(),
    admin.from("profiles").select("*").eq("user_id", callerUserId).single(),
  ]);

  if (roleRes.error) throw normalizeDatabaseError(roleRes.error);
  if (profileRes.error) throw normalizeDatabaseError(profileRes.error);

  const role = (roleRes.data as RawUserRoleRow).role;
  const profile = profileRes.data as RawProfileRow;

  if (role !== "super_admin") {
    throw new Error("Forbidden: Super Admin privileges are required.");
  }
  if (profile.account_status === "inactive") {
    throw new Error("This Super Admin account is deactivated.");
  }

  return { admin, adminProfile: profile };
}

export async function resolveLoginEmailByIdentifier(identifier: string): Promise<string> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    throw new Error("Enter your Super Admin email or username");
  }
  if (trimmed.includes("@")) {
    return trimmed.toLowerCase();
  }
  const admin = await getAdminClient();
  const { data: rows, error } = await admin
    .from("profiles")
    .select("email, display_name")
    .ilike("display_name", trimmed)
    .limit(1);

  if (error) throw normalizeDatabaseError(error);
  const match = (rows as Array<{ email: string }> | null)?.[0];
  if (!match?.email) {
    throw new Error("No account found matching that username. Try entering your email address.");
  }
  return match.email;
}

export async function getSessionContextForUser(
  userSupabase: SupabaseClient,
  callerUserId: string,
  recordLogin: boolean = false,
): Promise<SessionContextPayload> {
  const impCheck = await verifyImpersonationFromCookie(callerUserId);

  if (impCheck.active) {
    const admin = await getAdminClient();
    const { data: targetProfile, error } = await admin
      .from("profiles")
      .select("*")
      .eq("user_id", impCheck.active.targetUserId)
      .single();
    if (error || !targetProfile) {
      deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });
      throw new Error("Impersonated target user could not be loaded.");
    }
    const raw = targetProfile as RawProfileRow;
    return {
      authenticated: true,
      role: impCheck.active.targetRole,
      profile: toFishReoProfile(raw, impCheck.active.targetRole),
      accountStatus: raw.account_status === "inactive" ? "inactive" : "active",
      impersonation: toImpersonationState(impCheck.active),
      impersonationExpired: false,
    };
  }

  // Standard authenticated user (boat, buyer, or super_admin)
  const [roleRes, profileRes] = await Promise.all([
    userSupabase.from("user_roles").select("role").eq("user_id", callerUserId).single(),
    userSupabase.from("profiles").select("*").eq("user_id", callerUserId).single(),
  ]);

  if (roleRes.error || !roleRes.data) {
    throw new Error(roleRes.error?.message ?? "Account role not found");
  }
  if (profileRes.error || !profileRes.data) {
    throw new Error(profileRes.error?.message ?? "Profile not found");
  }

  const role = (roleRes.data as RawUserRoleRow).role;
  const rawProfile = profileRes.data as RawProfileRow;
  const status: AccountStatus = rawProfile.account_status === "inactive" ? "inactive" : "active";

  if (recordLogin) {
    try {
      const admin = await getAdminClient();
      await admin
        .from("profiles")
        .update({ last_login_at: new Date().toISOString() })
        .eq("user_id", callerUserId);
      if (role === "super_admin") {
        await safeWriteAuditLog(admin, {
          actor_user_id: callerUserId,
          actor_email: rawProfile.email,
          actor_role: "super_admin",
          action: "super_admin_login",
          target_user_id: callerUserId,
          target_email: rawProfile.email,
          target_name: rawProfile.display_name,
        });
      }
    } catch {
      // Ignore if service role or extended columns aren't configured yet
    }
  }

  return {
    authenticated: true,
    role,
    profile: role === "boat" || role === "buyer" ? toFishReoProfile(rawProfile, role) : null,
    accountStatus: status,
    impersonation: null,
    impersonationExpired: impCheck.expired,
  };
}

async function loadAllCoreData(admin: DynamicAdminClient) {
  const [profilesRes, rolesRes, auctionsRes, bidsRes, txRes, tbRes, paymentsRes, fishermenRes] =
    await Promise.all([
      admin.from("profiles").select("*").order("created_at", { ascending: false }),
      admin.from("user_roles").select("*"),
      admin.from("auctions").select("*").order("created_at", { ascending: false }),
      admin.from("auction_bids").select("*").order("amount", { ascending: false }),
      admin.from("direct_transactions").select("*").order("created_at", { ascending: false }),
      admin.from("transaction_buyers").select("*").order("created_at", { ascending: false }),
      admin.from("payments").select("*").order("created_at", { ascending: false }),
      admin.from("fishermen").select("*").order("created_at", { ascending: false }),
    ]);

  if (profilesRes.error) throw normalizeDatabaseError(profilesRes.error);
  if (rolesRes.error) throw normalizeDatabaseError(rolesRes.error);
  if (auctionsRes.error) throw normalizeDatabaseError(auctionsRes.error);
  if (bidsRes.error) throw normalizeDatabaseError(bidsRes.error);
  if (txRes.error) throw normalizeDatabaseError(txRes.error);
  if (tbRes.error) throw normalizeDatabaseError(tbRes.error);
  if (paymentsRes.error) throw normalizeDatabaseError(paymentsRes.error);
  if (fishermenRes.error) throw normalizeDatabaseError(fishermenRes.error);

  const profiles = (profilesRes.data ?? []) as RawProfileRow[];
  const roles = (rolesRes.data ?? []) as RawUserRoleRow[];
  const auctions = (auctionsRes.data ?? []) as RawAuctionRow[];
  const bids = (bidsRes.data ?? []) as RawBidRow[];
  const transactions = (txRes.data ?? []) as RawTransactionRow[];
  const transactionBuyers = (tbRes.data ?? []) as RawTransactionBuyerRow[];
  const payments = (paymentsRes.data ?? []) as RawPaymentRow[];
  const fishermen = (fishermenRes.data ?? []) as RawFishermanRow[];

  const roleMap = new Map(roles.map((r) => [r.user_id, r.role]));
  const profileMap = new Map(profiles.map((p) => [p.user_id, p]));

  const managedUsers: ManagedUserRecord[] = profiles
    .map((p) => {
      const role = roleMap.get(p.user_id);
      if (role !== "boat" && role !== "buyer") return null;
      return toManagedUser(p, role);
    })
    .filter((u): u is ManagedUserRecord => u !== null);

  const paidByTbId = new Map<string, number>();
  for (const p of payments) {
    paidByTbId.set(
      p.transaction_buyer_id,
      (paidByTbId.get(p.transaction_buyer_id) ?? 0) + Number(p.amount),
    );
  }

  const txMap = new Map(transactions.map((t) => [t.id, t]));

  const buyerSummaries: TransactionBuyerSummary[] = transactionBuyers.map((tb) => {
    const tx = txMap.get(tb.transaction_id);
    const ownerProfile = tx ? profileMap.get(tx.owner_user_id) : undefined;
    const totalAmount = Number((Number(tb.purchased_kg) * Number(tb.price_per_kg)).toFixed(2));
    const totalPaid = Number((paidByTbId.get(tb.id) ?? 0).toFixed(2));
    const outstanding = Number(Math.max(totalAmount - totalPaid, 0).toFixed(2));
    return {
      transaction_buyer_id: tb.id,
      transaction_id: tb.transaction_id,
      transaction_name: tx?.transaction_name ?? "Direct Sale",
      fish_name: tx?.fish_name ?? "Seafood Lot",
      owner_user_id: tx?.owner_user_id ?? "",
      owner_boat_name: ownerProfile?.boat_name ?? ownerProfile?.display_name ?? "Harbour Boat",
      buyer_user_id: tb.buyer_user_id,
      buyer_company_name: tb.buyer_company_name,
      buyer_name: tb.buyer_name,
      mobile: tb.mobile,
      purchased_kg: Number(tb.purchased_kg),
      price_per_kg: Number(tb.price_per_kg),
      total_amount: totalAmount,
      total_paid: totalPaid,
      outstanding_amount: outstanding,
      payment_status: resolvePaymentStatus(totalAmount, totalPaid),
      created_at: tb.created_at,
    };
  });

  const txSummaries: GlobalTransactionRow[] = transactions.map((tx) => {
    const ownerProfile = profileMap.get(tx.owner_user_id);
    const allocs = buyerSummaries.filter((b) => b.transaction_id === tx.id);
    const soldKg = Number(allocs.reduce((s, a) => s + a.purchased_kg, 0).toFixed(2));
    const totalAmount = Number(allocs.reduce((s, a) => s + a.total_amount, 0).toFixed(2));
    const totalPaid = Number(allocs.reduce((s, a) => s + a.total_paid, 0).toFixed(2));
    const outstanding = Number(Math.max(totalAmount - totalPaid, 0).toFixed(2));
    return {
      transaction_id: tx.id,
      owner_user_id: tx.owner_user_id,
      owner_boat_name: ownerProfile?.boat_name ?? ownerProfile?.display_name ?? "Harbour Boat",
      transaction_name: tx.transaction_name,
      fish_name: tx.fish_name,
      total_kg: Number(tx.total_kg),
      base_price_per_kg: Number(tx.base_price_per_kg),
      sold_kg: soldKg,
      remaining_kg: Number(Math.max(Number(tx.total_kg) - soldKg, 0).toFixed(2)),
      total_amount: totalAmount,
      total_paid: totalPaid,
      outstanding_amount: outstanding,
      payment_status: resolvePaymentStatus(totalAmount, totalPaid),
      created_at: tx.created_at,
      buyer_count: allocs.length,
      buyer_names: allocs.map((a) => `${a.buyer_company_name} (${a.buyer_name})`),
    };
  });

  const bidsByAuction = new Map<string, AuctionBidRecord[]>();
  for (const b of bids) {
    const rec: AuctionBidRecord = {
      id: b.id,
      auction_id: b.auction_id,
      bidder_id: b.bidder_id,
      bidder_name: b.bidder_name,
      amount: Number(b.amount),
      created_at: b.created_at,
    };
    const arr = bidsByAuction.get(b.auction_id) ?? [];
    arr.push(rec);
    bidsByAuction.set(b.auction_id, arr);
  }

  const extMap = await getCloudAuctionExtensions(auctions.map((a) => a.id));
  const auctionPayments: AuctionPaymentRecord[] = [];

  const globalAuctions: GlobalAuctionRow[] = auctions.map((a) => {
    const boatProfile = profileMap.get(a.boat_user_id);
    const winnerProfile = a.winner_user_id ? profileMap.get(a.winner_user_id) : undefined;
    const aucBids = (bidsByAuction.get(a.id) ?? []).sort(
      (x, y) =>
        y.amount - x.amount || new Date(x.created_at).getTime() - new Date(y.created_at).getTime(),
    );
    const top = aucBids[0] ?? null;
    const ext = extMap[a.id];
    const lotPayments = ext?.payments ?? [];
    for (const lp of lotPayments) auctionPayments.push(lp);
    return {
      id: a.id,
      boat_user_id: a.boat_user_id,
      boat_name: boatProfile?.boat_name ?? "Harbour Vessel",
      owner_name: boatProfile?.owner_name ?? boatProfile?.display_name ?? "Vessel Owner",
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
      winner_name: winnerProfile
        ? (winnerProfile.buyer_company_name ?? winnerProfile.display_name)
        : null,
      winning_price: a.winning_price !== null ? Number(a.winning_price) : null,
      winning_rate_per_kg:
        ext?.winning_rate_per_kg ?? (a.winning_price !== null ? Number(a.winning_price) : null),
      proposed_weight_kg: ext?.proposed_weight_kg ?? null,
      actual_weight_kg: ext?.actual_weight_kg ?? null,
      weight_status:
        ext?.weight_status ??
        (a.status === "completed" && a.winner_user_id ? "awaiting_buyer" : undefined),
      weight_note: ext?.weight_note ?? null,
      weight_submitted_at: ext?.weight_submitted_at ?? null,
      weight_accepted_at: ext?.weight_accepted_at ?? null,
      final_total_price: ext?.final_total_price ?? null,
      created_at: a.created_at,
      highest_bid: top ? top.amount : null,
      highest_bidder_name: top ? top.bidder_name : null,
      bid_count: aucBids.length,
      auction_payments: lotPayments,
    };
  });

  const normalizedPayments: PaymentRecord[] = payments.map((p) => ({
    id: p.id,
    transaction_buyer_id: p.transaction_buyer_id,
    amount: Number(p.amount),
    payment_mode: p.payment_mode,
    reference_number: p.reference_number,
    notes: p.notes,
    created_at: p.created_at,
  }));

  const normalizedFishermen: FishermanRecord[] = fishermen.map((f) => ({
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

  return {
    profiles,
    roles,
    profileMap,
    roleMap,
    managedUsers,
    globalAuctions,
    bidsByAuction,
    allBids: bids.map((b) => ({
      id: b.id,
      auction_id: b.auction_id,
      bidder_id: b.bidder_id,
      bidder_name: b.bidder_name,
      amount: Number(b.amount),
      created_at: b.created_at,
    })),
    txSummaries,
    buyerSummaries,
    payments: normalizedPayments,
    auctionPayments,
    fishermen: normalizedFishermen,
  };
}

export async function getSuperAdminDashboard(
  callerUserId: string,
): Promise<SuperAdminDashboardStats> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const boatUsers = data.managedUsers.filter((u) => u.role === "boat");
  const buyerUsers = data.managedUsers.filter((u) => u.role === "buyer");
  const activeBoats = boatUsers.filter((u) => u.account_status === "active").length;
  const inactiveBoats = boatUsers.length - activeBoats;
  const activeBuyers = buyerUsers.filter((u) => u.account_status === "active").length;
  const inactiveBuyers = buyerUsers.length - activeBuyers;

  const activeAuctions = data.globalAuctions.filter((a) => a.status === "active").length;
  const completedAuctions = data.globalAuctions.filter((a) => a.status === "completed").length;
  const cancelledAuctions = data.globalAuctions.filter((a) => a.status === "cancelled").length;
  const draftAuctions = data.globalAuctions.filter((a) => a.status === "draft").length;

  const totalTxValue = Number(data.txSummaries.reduce((s, t) => s + t.total_amount, 0).toFixed(2));
  const totalReceived = Number(data.txSummaries.reduce((s, t) => s + t.total_paid, 0).toFixed(2));
  const totalOutstanding = Number(
    data.txSummaries.reduce((s, t) => s + t.outstanding_amount, 0).toFixed(2),
  );

  const fullyPaidTx = data.txSummaries.filter((t) => t.payment_status === "fully_paid").length;
  const partiallyPaidTx = data.txSummaries.filter(
    (t) => t.payment_status === "partially_paid",
  ).length;
  const notPaidTx = data.txSummaries.filter((t) => t.payment_status === "not_paid").length;

  // Monthly registrations
  const regMap = new Map<string, { month: string; boats: number; buyers: number; total: number }>();
  for (const u of [...data.managedUsers].reverse()) {
    const m = formatMonthBucket(u.created_at);
    const cur = regMap.get(m) ?? { month: m, boats: 0, buyers: 0, total: 0 };
    if (u.role === "boat") cur.boats += 1;
    else cur.buyers += 1;
    cur.total += 1;
    regMap.set(m, cur);
  }

  // Monthly auctions
  const aucMap = new Map<string, { month: string; auctions: number; completed: number }>();
  for (const a of [...data.globalAuctions].reverse()) {
    const m = formatMonthBucket(a.created_at);
    const cur = aucMap.get(m) ?? { month: m, auctions: 0, completed: 0 };
    cur.auctions += 1;
    if (a.status === "completed") cur.completed += 1;
    aucMap.set(m, cur);
  }

  // Monthly transactions
  const txMonthMap = new Map<
    string,
    { month: string; count: number; value: number; collected: number }
  >();
  for (const t of [...data.txSummaries].reverse()) {
    const m = formatMonthBucket(t.created_at);
    const cur = txMonthMap.get(m) ?? { month: m, count: 0, value: 0, collected: 0 };
    cur.count += 1;
    cur.value = Number((cur.value + t.total_amount).toFixed(2));
    cur.collected = Number((cur.collected + t.total_paid).toFixed(2));
    txMonthMap.set(m, cur);
  }

  return {
    userStats: {
      totalRegisteredUsers: data.managedUsers.length,
      totalBoatUsers: boatUsers.length,
      totalBuyerUsers: buyerUsers.length,
      activeBoatUsers: activeBoats,
      inactiveBoatUsers: inactiveBoats,
      activeBuyerUsers: activeBuyers,
      inactiveBuyerUsers: inactiveBuyers,
      recentlyRegisteredUsers: data.managedUsers.slice(0, 8),
    },
    appStats: {
      totalAuctions: data.globalAuctions.length,
      activeAuctions,
      completedAuctions,
      cancelledAuctions,
      draftAuctions,
      totalTransactions: data.txSummaries.length,
      totalTransactionValue: totalTxValue,
      totalAmountReceived: totalReceived,
      totalOutstandingPayments: totalOutstanding,
      fullyPaidTransactions: fullyPaidTx,
      partiallyPaidTransactions: partiallyPaidTx,
      notPaidTransactions: notPaidTx,
    },
    charts: {
      roleBreakdown: [
        {
          role: "Boat Users",
          count: boatUsers.length,
          active: activeBoats,
          inactive: inactiveBoats,
        },
        {
          role: "Buyer Users",
          count: buyerUsers.length,
          active: activeBuyers,
          inactive: inactiveBuyers,
        },
      ],
      monthlyRegistrations: Array.from(regMap.values()),
      monthlyAuctions: Array.from(aucMap.values()),
      monthlyTransactions: Array.from(txMonthMap.values()),
      paymentCollection: [
        {
          status: "Fully Paid",
          count: fullyPaidTx,
          amount: Number(
            data.txSummaries
              .filter((t) => t.payment_status === "fully_paid")
              .reduce((s, t) => s + t.total_paid, 0)
              .toFixed(2),
          ),
        },
        {
          status: "Partially Paid",
          count: partiallyPaidTx,
          amount: Number(
            data.txSummaries
              .filter((t) => t.payment_status === "partially_paid")
              .reduce((s, t) => s + t.total_paid, 0)
              .toFixed(2),
          ),
        },
        {
          status: "Outstanding",
          count: partiallyPaidTx + notPaidTx,
          amount: totalOutstanding,
        },
      ],
    },
  };
}

function paginate<T>(items: T[], page = 1, pageSize = 10): PaginatedResult<T> {
  const safeSize = Math.max(1, Math.min(pageSize, 100));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    total,
    page: safePage,
    pageSize: safeSize,
    totalPages,
  };
}

export async function listManagedUsers(
  callerUserId: string,
  query: ListUsersQuery,
): Promise<PaginatedResult<ManagedUserRecord>> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  let rows = data.managedUsers;
  if (query.tab === "boat") {
    rows = rows.filter((u) => u.role === "boat");
  } else if (query.tab === "buyer") {
    rows = rows.filter((u) => u.role === "buyer");
  } else if (query.tab === "recent") {
    const thirtyDaysAgo = Date.now() - 30 * 86_400_000;
    rows = rows.filter((u) => new Date(u.created_at).getTime() >= thirtyDaysAgo);
  }

  if (query.status && query.status !== "all") {
    rows = rows.filter((u) => u.account_status === query.status);
  }

  if (query.dateFrom) {
    const fromMs = new Date(query.dateFrom).getTime();
    if (!Number.isNaN(fromMs)) {
      rows = rows.filter((u) => new Date(u.created_at).getTime() >= fromMs);
    }
  }
  if (query.dateTo) {
    const toMs = new Date(query.dateTo).getTime() + 86_400_000;
    if (!Number.isNaN(toMs)) {
      rows = rows.filter((u) => new Date(u.created_at).getTime() <= toMs);
    }
  }

  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    rows = rows.filter((u) =>
      `${u.user_id} ${u.display_name} ${u.email} ${u.mobile} ${u.boat_name ?? ""} ${u.boat_license_number ?? ""} ${u.owner_name ?? ""} ${u.buyer_company_name ?? ""} ${u.buyer_name ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }

  const sortBy = query.sortBy ?? "created_at";
  const dir = query.sortDir === "asc" ? 1 : -1;
  rows = [...rows].sort((a, b) => {
    if (sortBy === "name") {
      const aName = (a.role === "boat" ? a.boat_name : a.buyer_company_name) ?? a.display_name;
      const bName = (b.role === "boat" ? b.boat_name : b.buyer_company_name) ?? b.display_name;
      return aName.localeCompare(bName) * dir;
    }
    if (sortBy === "status") {
      return a.account_status.localeCompare(b.account_status) * dir;
    }
    if (sortBy === "last_login") {
      const aMs = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
      const bMs = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
      return (aMs - bMs) * dir;
    }
    return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
  });

  return paginate(rows, query.page, query.pageSize);
}

export async function getManagedUserDetail(
  callerUserId: string,
  targetUserId: string,
): Promise<
  { kind: "boat"; boat: BoatDetailPayload } | { kind: "buyer"; buyer: BuyerDetailPayload }
> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const user = data.managedUsers.find((u) => u.user_id === targetUserId);
  if (!user) {
    throw new Error("User account not found");
  }

  let userAuditLogs: RawAuditLogRow[] = [];
  try {
    const { data: logs } = await admin
      .from("audit_logs")
      .select("*")
      .or(`target_user_id.eq.${targetUserId},actor_user_id.eq.${targetUserId}`)
      .order("created_at", { ascending: false })
      .limit(25);
    userAuditLogs = (logs ?? []) as RawAuditLogRow[];
  } catch {
    userAuditLogs = [];
  }

  if (user.role === "boat") {
    const auctions = data.globalAuctions.filter((a) => a.boat_user_id === targetUserId);
    const auctionIds = new Set(auctions.map((a) => a.id));
    const bidsOnAuctions = data.allBids.filter((b) => auctionIds.has(b.auction_id));
    const transactions = data.txSummaries.filter((t) => t.owner_user_id === targetUserId);
    const txIds = new Set(transactions.map((t) => t.transaction_id));
    const buyerAllocations = data.buyerSummaries.filter((b) => txIds.has(b.transaction_id));
    const tbIds = new Set(buyerAllocations.map((b) => b.transaction_buyer_id));
    const payments = data.payments.filter((p) => tbIds.has(p.transaction_buyer_id));
    const fishermen = data.fishermen.filter((f) => f.owner_user_id === targetUserId);

    const activityHistory: UserActivityEntry[] = [];
    if (user.last_login_at) {
      activityHistory.push({
        id: `login-${user.user_id}`,
        type: "login",
        title: "Last Account Sign-In",
        description: `${user.email} signed into FishReo`,
        timestamp: user.last_login_at,
      });
    }
    for (const a of auctions.slice(0, 8)) {
      activityHistory.push({
        id: `auc-${a.id}`,
        type: "auction",
        title: `Auction Created: ${a.fish_name}`,
        description: `Status: ${a.status} · Starting ₹${a.starting_price}`,
        timestamp: a.created_at,
      });
    }
    for (const t of transactions.slice(0, 8)) {
      activityHistory.push({
        id: `tx-${t.transaction_id}`,
        type: "transaction",
        title: `Direct Sale: ${t.transaction_name}`,
        description: `${t.sold_kg} kg ${t.fish_name} · Total ₹${t.total_amount}`,
        timestamp: t.created_at,
      });
    }
    for (const l of userAuditLogs) {
      activityHistory.push({
        id: `audit-${l.id}`,
        type: "admin",
        title: l.action.replaceAll("_", " "),
        description: `By ${l.actor_email}`,
        timestamp: l.created_at,
      });
    }
    activityHistory.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return {
      kind: "boat",
      boat: {
        user,
        auctions,
        bidsOnAuctions,
        transactions,
        buyerAllocations,
        payments,
        fishermen,
        totals: {
          totalTransactionAmount: Number(
            transactions.reduce((s, t) => s + t.total_amount, 0).toFixed(2),
          ),
          totalPaymentsReceived: Number(
            transactions.reduce((s, t) => s + t.total_paid, 0).toFixed(2),
          ),
          outstandingPayments: Number(
            transactions.reduce((s, t) => s + t.outstanding_amount, 0).toFixed(2),
          ),
          activeAuctionsCount: auctions.filter((a) => a.status === "active").length,
          completedAuctionsCount: auctions.filter((a) => a.status === "completed").length,
        },
        activityHistory,
      },
    };
  }

  // Buyer detail
  const buyerBids = data.allBids.filter((b) => b.bidder_id === targetUserId);
  const aucMap = new Map(data.globalAuctions.map((a) => [a.id, a]));
  const participatedIds = new Set(buyerBids.map((b) => b.auction_id));

  const activeBids = buyerBids
    .filter((b) => aucMap.get(b.auction_id)?.status === "active")
    .map((b) => {
      const a = aucMap.get(b.auction_id)!;
      return {
        ...b,
        fish_name: a.fish_name,
        boat_name: a.boat_name,
        ends_at: a.ends_at,
      };
    });

  const bidHistory = buyerBids.map((b) => {
    const a = aucMap.get(b.auction_id);
    return {
      ...b,
      fish_name: a?.fish_name ?? "Auction Lot",
      boat_name: a?.boat_name ?? "Vessel",
      auction_status: a?.status ?? "unknown",
      won: Boolean(a?.status === "completed" && a.winner_user_id === targetUserId),
    };
  });

  const auctionsWon = data.globalAuctions.filter(
    (a) => a.status === "completed" && a.winner_user_id === targetUserId,
  );
  const auctionsLost = data.globalAuctions.filter(
    (a) =>
      a.status === "completed" && participatedIds.has(a.id) && a.winner_user_id !== targetUserId,
  );

  const purchases = data.buyerSummaries.filter((b) => b.buyer_user_id === targetUserId);
  const tbIds = new Set(purchases.map((p) => p.transaction_buyer_id));
  const payments = data.payments.filter((p) => tbIds.has(p.transaction_buyer_id));

  const activityHistory: UserActivityEntry[] = [];
  if (user.last_login_at) {
    activityHistory.push({
      id: `login-${user.user_id}`,
      type: "login",
      title: "Last Account Sign-In",
      description: `${user.email} signed into FishReo`,
      timestamp: user.last_login_at,
    });
  }
  for (const b of buyerBids.slice(0, 10)) {
    const a = aucMap.get(b.auction_id);
    activityHistory.push({
      id: `bid-${b.id}`,
      type: "bid",
      title: `Bid Placed: ₹${b.amount}`,
      description: `${a?.fish_name ?? "Auction"} (${a?.boat_name ?? "Vessel"})`,
      timestamp: b.created_at,
    });
  }
  for (const p of payments.slice(0, 8)) {
    activityHistory.push({
      id: `pay-${p.id}`,
      type: "payment",
      title: `Payment Recorded: ₹${p.amount}`,
      description: `${p.payment_mode.toUpperCase()}${p.reference_number ? ` · ${p.reference_number}` : ""}`,
      timestamp: p.created_at,
    });
  }
  for (const l of userAuditLogs) {
    activityHistory.push({
      id: `audit-${l.id}`,
      type: "admin",
      title: l.action.replaceAll("_", " "),
      description: `By ${l.actor_email}`,
      timestamp: l.created_at,
    });
  }
  activityHistory.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return {
    kind: "buyer",
    buyer: {
      user,
      activeBids,
      bidHistory,
      auctionsWon,
      auctionsLost,
      purchases,
      payments,
      totals: {
        totalPurchasedKg: Number(purchases.reduce((s, p) => s + p.purchased_kg, 0).toFixed(2)),
        totalPurchaseValue: Number(purchases.reduce((s, p) => s + p.total_amount, 0).toFixed(2)),
        totalPaid: Number(purchases.reduce((s, p) => s + p.total_paid, 0).toFixed(2)),
        outstandingAmount: Number(
          purchases.reduce((s, p) => s + p.outstanding_amount, 0).toFixed(2),
        ),
      },
      activityHistory,
    },
  };
}

export async function updateManagedUserProfile(
  callerUserId: string,
  input: UpdateManagedUserInput,
): Promise<ManagedUserRecord> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);

  const [profileRes, roleRes] = await Promise.all([
    admin.from("profiles").select("*").eq("user_id", input.user_id).single(),
    admin.from("user_roles").select("role").eq("user_id", input.user_id).single(),
  ]);
  if (profileRes.error || !profileRes.data) {
    throw new Error("Target user profile not found");
  }
  if (roleRes.error || !roleRes.data) {
    throw new Error("Target user role not found");
  }

  const targetRole = (roleRes.data as RawUserRoleRow).role;
  if (targetRole !== "boat" && targetRole !== "buyer") {
    throw new Error("Only boat and buyer user profiles can be edited here");
  }

  const payload =
    targetRole === "boat"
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

  const { data: updated, error } = await admin
    .from("profiles")
    .update(payload)
    .eq("user_id", input.user_id)
    .select("*")
    .single();
  if (error || !updated) {
    throw normalizeDatabaseError(error ?? { message: "Update failed" });
  }

  const raw = updated as RawProfileRow;
  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "user_profile_updated",
    target_user_id: raw.user_id,
    target_email: raw.email,
    target_name: raw.display_name,
    metadata: { role: targetRole },
  });

  return toManagedUser(raw, targetRole);
}

export async function setManagedUserStatus(
  callerUserId: string,
  targetUserId: string,
  accountStatus: AccountStatus,
): Promise<ManagedUserRecord> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);

  const [profileRes, roleRes] = await Promise.all([
    admin.from("profiles").select("*").eq("user_id", targetUserId).single(),
    admin.from("user_roles").select("role").eq("user_id", targetUserId).single(),
  ]);
  if (profileRes.error || !profileRes.data) {
    throw new Error("Target user profile not found");
  }
  if (roleRes.error || !roleRes.data) {
    throw new Error("Target user role not found");
  }

  const targetRole = (roleRes.data as RawUserRoleRow).role;
  if (targetRole !== "boat" && targetRole !== "buyer") {
    throw new Error("Cannot alter status of a Super Admin account here");
  }

  const { data: updated, error } = await admin
    .from("profiles")
    .update({ account_status: accountStatus })
    .eq("user_id", targetUserId)
    .select("*")
    .single();

  if (error || !updated) {
    throw normalizeDatabaseError(error ?? { message: "Could not update account status" });
  }

  const raw = updated as RawProfileRow;
  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: accountStatus === "active" ? "user_activated" : "user_deactivated",
    target_user_id: raw.user_id,
    target_email: raw.email,
    target_name: raw.display_name,
    metadata: { account_status: accountStatus, target_role: targetRole },
  });

  return toManagedUser(raw, targetRole);
}

export async function startImpersonationSession(
  callerUserId: string,
  targetUserId: string,
): Promise<ImpersonationState> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);
  const secret = getSigningSecret();

  if (targetUserId === callerUserId) {
    throw new Error("You cannot impersonate your own Super Admin account");
  }

  const [targetProfRes, targetRoleRes] = await Promise.all([
    admin.from("profiles").select("*").eq("user_id", targetUserId).single(),
    admin.from("user_roles").select("role").eq("user_id", targetUserId).single(),
  ]);

  if (targetProfRes.error || !targetProfRes.data) {
    throw new Error("Selected user account was not found");
  }
  if (targetRoleRes.error || !targetRoleRes.data) {
    throw new Error("Selected user role was not found");
  }

  const targetRole = (targetRoleRes.data as RawUserRoleRow).role;
  if (targetRole !== "boat" && targetRole !== "buyer") {
    throw new Error("Super Admin can only log in as Boat or Buyer accounts");
  }

  const target = targetProfRes.data as RawProfileRow;
  const targetAccountLabel =
    targetRole === "boat"
      ? (target.boat_name ?? target.display_name)
      : (target.buyer_company_name ?? target.display_name);

  let ttlMinutes = DEFAULT_ADMIN_SETTINGS.impersonationTtlMinutes;
  try {
    const { data: settingsRow } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "super_admin")
      .maybeSingle();
    const val = (settingsRow as { value?: Partial<SuperAdminSettingsPayload> } | null)?.value;
    if (val?.impersonationTtlMinutes && val.impersonationTtlMinutes >= 5) {
      ttlMinutes = val.impersonationTtlMinutes;
    }
  } catch {
    // Use default TTL
  }

  const nowMs = Date.now();
  const expMs = nowMs + ttlMinutes * 60_000;
  let sessionId: string = crypto.randomUUID();

  try {
    const { data: insertedSess, error: sessErr } = await admin
      .from("impersonation_sessions")
      .insert({
        id: sessionId,
        admin_user_id: callerUserId,
        target_user_id: targetUserId,
        started_at: new Date(nowMs).toISOString(),
        expires_at: new Date(expMs).toISOString(),
      })
      .select("id")
      .single();
    if (sessErr) {
      throw normalizeDatabaseError(sessErr);
    }
    if (insertedSess && (insertedSess as { id: string }).id) {
      sessionId = (insertedSess as { id: string }).id;
    }
  } catch (err) {
    throw err instanceof Error ? err : new Error("Failed to register impersonation session");
  }

  const payload: ImpersonationTokenPayload = {
    sessionId,
    adminUserId: callerUserId,
    adminEmail: adminProfile.email,
    adminName: adminProfile.display_name,
    targetUserId,
    targetRole,
    targetDisplayName: target.display_name,
    targetAccountLabel,
    iat: nowMs,
    exp: expMs,
  };

  const token = await signImpersonationToken(payload, secret);

  setCookie(IMPERSONATION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: ttlMinutes * 60,
    secure: isSecureCookieContext(),
  });

  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "impersonation_started",
    target_user_id: targetUserId,
    target_email: target.email,
    target_name: targetAccountLabel,
    metadata: {
      session_id: sessionId,
      target_role: targetRole,
      expires_at: new Date(expMs).toISOString(),
    },
  });

  return toImpersonationState(payload);
}

export async function endImpersonationSession(
  callerUserId: string,
): Promise<{ restored: boolean }> {
  const rawCookie = getCookie(IMPERSONATION_COOKIE_NAME);
  deleteCookie(IMPERSONATION_COOKIE_NAME, { path: "/" });

  if (!rawCookie) {
    return { restored: true };
  }

  const secret = getSigningSecret();
  const verified = await verifyImpersonationToken(rawCookie, secret);
  const payload = verified.valid ? verified.payload : verified.payload;

  if (!payload || payload.adminUserId !== callerUserId) {
    throw new Error("Original Super Admin session mismatch");
  }

  const admin = await getAdminClient();
  const { data: roleRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", callerUserId)
    .single();
  if ((roleRow as RawUserRoleRow | null)?.role !== "super_admin") {
    throw new Error("Original account does not have Super Admin role");
  }

  await admin
    .from("impersonation_sessions")
    .update({ ended_at: new Date().toISOString(), end_reason: "manual_return" })
    .eq("id", payload.sessionId)
    .is("ended_at", null);

  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: payload.adminEmail,
    actor_role: "super_admin",
    action: "impersonation_ended",
    target_user_id: payload.targetUserId,
    target_name: payload.targetAccountLabel,
    metadata: { session_id: payload.sessionId },
  });

  return { restored: true };
}

export async function getImpersonatedWorkspace(
  callerUserId: string,
): Promise<{ workspace: CloudWorkspaceData; impersonation: ImpersonationState }> {
  const imp = await verifyImpersonationFromCookie(callerUserId);
  if (!imp.active) {
    throw new Error(
      imp.expired
        ? "Impersonation session expired. Returned to your Super Admin session."
        : "No active impersonation session.",
    );
  }

  const admin = await getAdminClient();
  const data = await loadAllCoreData(admin);
  const targetUserId = imp.active.targetUserId;
  const targetProfile = data.managedUsers.find((u) => u.user_id === targetUserId);
  if (!targetProfile) {
    throw new Error("Impersonated user profile not found");
  }

  const profile: FishReoProfile = {
    user_id: targetProfile.user_id,
    role: targetProfile.role,
    display_name: targetProfile.display_name,
    email: targetProfile.email,
    mobile: targetProfile.mobile,
    address: targetProfile.address,
    boat_name: targetProfile.boat_name,
    boat_license_number: targetProfile.boat_license_number,
    owner_name: targetProfile.owner_name,
    buyer_company_name: targetProfile.buyer_company_name,
    buyer_name: targetProfile.buyer_name,
    created_at: targetProfile.created_at,
  };

  const myBidAuctionIds = new Set(
    data.allBids.filter((b) => b.bidder_id === targetUserId).map((b) => b.auction_id),
  );
  const auctions: AuctionRecord[] = data.globalAuctions.filter(
    (a) =>
      a.status === "active" ||
      a.boat_user_id === targetUserId ||
      a.winner_user_id === targetUserId ||
      myBidAuctionIds.has(a.id),
  );

  const visibleAuctionIds = new Set(auctions.map((a) => a.id));
  const ownBoatAuctionIds = new Set(
    auctions.filter((a) => a.boat_user_id === targetUserId).map((a) => a.id),
  );
  const bids = data.allBids.filter(
    (b) =>
      ownBoatAuctionIds.has(b.auction_id) ||
      b.bidder_id === targetUserId ||
      (targetProfile.role === "buyer" && visibleAuctionIds.has(b.auction_id)),
  );

  const fishermen = data.fishermen.filter((f) => f.owner_user_id === targetUserId);
  const buyerDirectory: BuyerDirectoryEntry[] = data.managedUsers
    .filter((u) => u.role === "buyer" && u.buyer_company_name && u.buyer_name)
    .map((u) => ({
      user_id: u.user_id,
      buyer_company_name: u.buyer_company_name!,
      buyer_name: u.buyer_name!,
      mobile: u.mobile,
    }));

  const transactionBuyerSummaries = data.buyerSummaries.filter(
    (tb) => tb.owner_user_id === targetUserId || tb.buyer_user_id === targetUserId,
  );
  const visibleTxIds = new Set(transactionBuyerSummaries.map((tb) => tb.transaction_id));
  const transactionSummaries: TransactionSummary[] = data.txSummaries.filter(
    (t) => t.owner_user_id === targetUserId || visibleTxIds.has(t.transaction_id),
  );
  const visibleTbIds = new Set(transactionBuyerSummaries.map((tb) => tb.transaction_buyer_id));
  const payments = data.payments.filter((p) => visibleTbIds.has(p.transaction_buyer_id));

  return {
    workspace: {
      profile,
      auctions,
      bids,
      fishermen,
      buyerDirectory,
      transactionSummaries,
      transactionBuyerSummaries,
      payments,
    },
    impersonation: toImpersonationState(imp.active),
  };
}

export type ImpersonatedMutation =
  | { type: "createAuction"; input: CreateAuctionInput }
  | { type: "placeBid"; auctionId: string; amount: number }
  | { type: "confirmAuction"; auctionId: string }
  | { type: "cancelAuction"; auctionId: string }
  | { type: "createTransaction"; input: CreateTransactionInput }
  | { type: "recordPayment"; input: RecordPaymentInput }
  | { type: "upsertFisherman"; input: UpsertFishermanInput }
  | { type: "deleteFisherman"; fishermanId: string }
  | { type: "updateProfile"; input: UpdateProfileInput };

export async function runImpersonatedMutation(
  callerUserId: string,
  mutation: ImpersonatedMutation,
): Promise<{ id?: string }> {
  const imp = await verifyImpersonationFromCookie(callerUserId);
  if (!imp.active) {
    throw new Error(
      imp.expired ? "Impersonation session expired." : "No active impersonation session.",
    );
  }
  const admin = await getAdminClient();
  const targetUserId = imp.active.targetUserId;
  const targetRole = imp.active.targetRole;

  switch (mutation.type) {
    case "createAuction": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can create auctions");
      const { input } = mutation;
      const { data, error } = await admin
        .from("auctions")
        .insert({
          boat_user_id: targetUserId,
          auction_name: input.auction_name?.trim() || null,
          fish_name: input.fish_name.trim(),
          estimated_quantity_kg: input.estimated_quantity_kg,
          starting_price: input.starting_price,
          minimum_bid_increment: input.minimum_bid_increment,
          description: input.description?.trim() || null,
          ends_at: new Date(input.ends_at).toISOString(),
          status: input.publish ? "active" : "draft",
        })
        .select("id")
        .single();
      if (error) throw normalizeDatabaseError(error);
      return { id: (data as { id: string }).id };
    }
    case "placeBid": {
      if (targetRole !== "buyer") throw new Error("Only buyer accounts can bid");
      const { data: auc, error: aucErr } = await admin
        .from("auctions")
        .select("*")
        .eq("id", mutation.auctionId)
        .single();
      if (aucErr || !auc) throw new Error("Auction not found");
      const rawAuc = auc as RawAuctionRow;
      if (rawAuc.status !== "active" || new Date(rawAuc.ends_at).getTime() <= Date.now()) {
        throw new Error("This auction is no longer accepting bids");
      }
      if (rawAuc.boat_user_id === targetUserId) {
        throw new Error("You cannot bid on your own auction");
      }
      const { data: topBidRows } = await admin
        .from("auction_bids")
        .select("amount")
        .eq("auction_id", mutation.auctionId)
        .order("amount", { ascending: false })
        .limit(1);
      const topAmt = (topBidRows as Array<{ amount: number }> | null)?.[0]?.amount ?? null;
      const minAllowed =
        topAmt === null
          ? Number(rawAuc.starting_price)
          : Number(topAmt) + Number(rawAuc.minimum_bid_increment);
      if (mutation.amount < minAllowed) {
        throw new Error(`Your bid must be at least ${minAllowed}`);
      }
      const { data: prof } = await admin
        .from("profiles")
        .select("display_name")
        .eq("user_id", targetUserId)
        .single();
      const { data: bidRes, error: bidErr } = await admin
        .from("auction_bids")
        .insert({
          auction_id: mutation.auctionId,
          bidder_id: targetUserId,
          bidder_name: (prof as { display_name: string } | null)?.display_name ?? "Buyer",
          amount: mutation.amount,
        })
        .select("id")
        .single();
      if (bidErr) throw normalizeDatabaseError(bidErr);
      return { id: (bidRes as { id: string }).id };
    }
    case "confirmAuction": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can confirm auctions");
      const { data: auc } = await admin
        .from("auctions")
        .select("*")
        .eq("id", mutation.auctionId)
        .single();
      const rawAuc = auc as RawAuctionRow | null;
      if (!rawAuc || rawAuc.boat_user_id !== targetUserId) throw new Error("Auction not found");
      if (rawAuc.status !== "active" || new Date(rawAuc.ends_at).getTime() > Date.now()) {
        throw new Error("The auction is still running");
      }
      const { data: topBid } = await admin
        .from("auction_bids")
        .select("bidder_id, amount")
        .eq("auction_id", mutation.auctionId)
        .order("amount", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const winner = topBid as { bidder_id: string; amount: number } | null;
      const { error } = await admin
        .from("auctions")
        .update({
          status: "completed",
          winner_user_id: winner?.bidder_id ?? null,
          winning_price: winner?.amount ?? null,
        })
        .eq("id", mutation.auctionId);
      if (error) throw normalizeDatabaseError(error);
      return {};
    }
    case "cancelAuction": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can cancel auctions");
      const { data: auc } = await admin
        .from("auctions")
        .select("*")
        .eq("id", mutation.auctionId)
        .single();
      const rawAuc = auc as RawAuctionRow | null;
      if (!rawAuc || rawAuc.boat_user_id !== targetUserId) throw new Error("Auction not found");
      if (rawAuc.status !== "draft" && rawAuc.status !== "active") {
        throw new Error("This auction cannot be cancelled");
      }
      const { count } = await admin
        .from("auction_bids")
        .select("id", { count: "exact", head: true })
        .eq("auction_id", mutation.auctionId);
      if ((count ?? 0) > 0) throw new Error("An auction with bids cannot be cancelled");
      const { error } = await admin
        .from("auctions")
        .update({ status: "cancelled" })
        .eq("id", mutation.auctionId);
      if (error) throw normalizeDatabaseError(error);
      return {};
    }
    case "createTransaction": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can create sales");
      const { input } = mutation;
      const soldKg = input.buyer_allocations.reduce((s, a) => s + a.purchased_kg, 0);
      if (soldKg <= 0 || soldKg > input.total_kg) {
        throw new Error("Buyer quantities cannot exceed the available catch");
      }
      const { data: txRow, error: txErr } = await admin
        .from("direct_transactions")
        .insert({
          owner_user_id: targetUserId,
          transaction_name: input.transaction_name.trim(),
          fish_name: input.fish_name.trim(),
          total_kg: input.total_kg,
          base_price_per_kg: input.base_price_per_kg,
        })
        .select("id")
        .single();
      if (txErr || !txRow) throw normalizeDatabaseError(txErr ?? { message: "Insert failed" });
      const txId = (txRow as { id: string }).id;

      for (const alloc of input.buyer_allocations) {
        let buyerCompany = alloc.buyer_company_name?.trim() ?? "";
        let buyerName = alloc.buyer_name?.trim() ?? "";
        let mobile = alloc.mobile?.trim() ?? "";
        if (alloc.buyer_user_id) {
          const { data: bp } = await admin
            .from("profiles")
            .select("buyer_company_name, buyer_name, mobile")
            .eq("user_id", alloc.buyer_user_id)
            .single();
          const b = bp as { buyer_company_name: string; buyer_name: string; mobile: string } | null;
          if (!b) throw new Error("Choose a registered buyer account");
          buyerCompany = b.buyer_company_name;
          buyerName = b.buyer_name;
          mobile = b.mobile;
        }
        const { error: tbErr } = await admin.from("transaction_buyers").insert({
          transaction_id: txId,
          buyer_user_id: alloc.buyer_user_id ?? null,
          buyer_company_name: buyerCompany,
          buyer_name: buyerName,
          mobile,
          purchased_kg: alloc.purchased_kg,
          price_per_kg: alloc.price_per_kg || input.base_price_per_kg,
        });
        if (tbErr) throw normalizeDatabaseError(tbErr);
      }

      if (input.fishermen.length > 0) {
        const { error: fErr } = await admin.from("fishermen").insert(
          input.fishermen.map((f) => ({
            owner_user_id: targetUserId,
            transaction_id: txId,
            name: f.name.trim(),
            mobile: f.mobile.trim(),
            address: f.address?.trim() || null,
            catch_details: f.catch_details?.trim() || null,
            kg_contributed: f.kg_contributed ?? null,
            notes: f.notes?.trim() || null,
          })),
        );
        if (fErr) throw normalizeDatabaseError(fErr);
      }
      return { id: txId };
    }
    case "recordPayment": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can record payments");
      const { input } = mutation;
      const { data: tb } = await admin
        .from("transaction_buyers")
        .select("*")
        .eq("id", input.transaction_buyer_id)
        .single();
      const rawTb = tb as RawTransactionBuyerRow | null;
      if (!rawTb) throw new Error("Buyer transaction not found");
      const { data: tx } = await admin
        .from("direct_transactions")
        .select("owner_user_id")
        .eq("id", rawTb.transaction_id)
        .single();
      if ((tx as { owner_user_id: string } | null)?.owner_user_id !== targetUserId) {
        throw new Error("You cannot record payment for this transaction");
      }
      const due = Number(rawTb.purchased_kg) * Number(rawTb.price_per_kg);
      const { data: existingPays } = await admin
        .from("payments")
        .select("amount")
        .eq("transaction_buyer_id", input.transaction_buyer_id);
      const alreadyPaid =
        (existingPays as Array<{ amount: number }> | null)?.reduce(
          (s, p) => s + Number(p.amount),
          0,
        ) ?? 0;
      if (input.amount <= 0 || input.amount > Number((due - alreadyPaid).toFixed(2))) {
        throw new Error("Payment exceeds the outstanding balance");
      }
      const { data: payRow, error } = await admin
        .from("payments")
        .insert({
          transaction_buyer_id: input.transaction_buyer_id,
          amount: input.amount,
          payment_mode: input.payment_mode,
          reference_number: input.reference_number?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .select("id")
        .single();
      if (error) throw normalizeDatabaseError(error);
      return { id: (payRow as { id: string }).id };
    }
    case "upsertFisherman": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can manage fishermen");
      const { input } = mutation;
      const payload = {
        owner_user_id: targetUserId,
        auction_id: input.auction_id || null,
        transaction_id: input.transaction_id || null,
        name: input.name.trim(),
        mobile: input.mobile.trim(),
        address: input.address?.trim() || null,
        catch_details: input.catch_details?.trim() || null,
        kg_contributed:
          input.kg_contributed && input.kg_contributed > 0 ? input.kg_contributed : null,
        notes: input.notes?.trim() || null,
      };
      if (input.id) {
        const { error } = await admin
          .from("fishermen")
          .update(payload)
          .eq("id", input.id)
          .eq("owner_user_id", targetUserId);
        if (error) throw normalizeDatabaseError(error);
      } else {
        const { error } = await admin.from("fishermen").insert(payload);
        if (error) throw normalizeDatabaseError(error);
      }
      return {};
    }
    case "deleteFisherman": {
      if (targetRole !== "boat") throw new Error("Only boat accounts can manage fishermen");
      const { error } = await admin
        .from("fishermen")
        .delete()
        .eq("id", mutation.fishermanId)
        .eq("owner_user_id", targetUserId);
      if (error) throw normalizeDatabaseError(error);
      return {};
    }
    case "updateProfile": {
      const { input } = mutation;
      const payload =
        targetRole === "boat"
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
      const { error } = await admin.from("profiles").update(payload).eq("user_id", targetUserId);
      if (error) throw normalizeDatabaseError(error);
      return {};
    }
  }
}

export async function listGlobalAuctions(
  callerUserId: string,
  query: ListGlobalAuctionsQuery,
): Promise<PaginatedResult<GlobalAuctionRow>> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  let rows = data.globalAuctions;

  if (query.status && query.status !== "all") {
    rows = rows.filter((a) => a.status === query.status);
  }
  if (query.boatName?.trim()) {
    const q = query.boatName.trim().toLowerCase();
    rows = rows.filter((a) => a.boat_name.toLowerCase().includes(q));
  }
  if (query.fishName?.trim()) {
    const q = query.fishName.trim().toLowerCase();
    rows = rows.filter((a) => a.fish_name.toLowerCase().includes(q));
  }
  if (query.buyerName?.trim()) {
    const q = query.buyerName.trim().toLowerCase();
    rows = rows.filter((a) => {
      const bids = data.bidsByAuction.get(a.id) ?? [];
      return (
        (a.winner_name ?? "").toLowerCase().includes(q) ||
        bids.some((b) => b.bidder_name.toLowerCase().includes(q))
      );
    });
  }
  if (query.dateFrom) {
    const fromMs = new Date(query.dateFrom).getTime();
    if (!Number.isNaN(fromMs)) {
      rows = rows.filter((a) => new Date(a.starts_at).getTime() >= fromMs);
    }
  }
  if (query.dateTo) {
    const toMs = new Date(query.dateTo).getTime() + 86_400_000;
    if (!Number.isNaN(toMs)) {
      rows = rows.filter((a) => new Date(a.starts_at).getTime() <= toMs);
    }
  }
  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    rows = rows.filter((a) =>
      `${a.id} ${a.boat_name} ${a.fish_name} ${a.auction_name ?? ""} ${a.highest_bidder_name ?? ""} ${a.winner_name ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }

  return paginate(rows, query.page, query.pageSize);
}

export async function getGlobalAuctionDetail(
  callerUserId: string,
  auctionId: string,
): Promise<GlobalAuctionDetailPayload> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const auction = data.globalAuctions.find((a) => a.id === auctionId);
  if (!auction) throw new Error("Auction not found");

  const bids = (data.bidsByAuction.get(auctionId) ?? []).sort(
    (a, b) =>
      b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  const pricing = getAuctionPricingSummary(auction, bids);
  const lotPayments = data.auctionPayments.filter((p) => p.auction_id === auctionId);

  const activityList: UserActivityEntry[] = [
    {
      id: `created-${auction.id}`,
      type: "auction",
      title: `Auction Created by ${auction.boat_name}`,
      description: `${auction.fish_name} · Exp ${auction.estimated_quantity_kg} kg${
        pricing.actualKg !== null ? ` · Real Accepted ${pricing.actualKg} kg` : ""
      } · Starting ${formatCurrency(auction.starting_price)}/kg`,
      timestamp: auction.created_at,
    },
    ...bids.map((b) => ({
      id: `bid-${b.id}`,
      type: "bid" as const,
      title: `Bid ${formatCurrency(b.amount)}/kg by ${b.bidder_name}`,
      description: `Est. lot value ${formatCurrency(b.amount * pricing.effectiveKg)} · Bid ID ${b.id.slice(0, 8)}`,
      timestamp: b.created_at,
    })),
  ];
  const activity = activityList.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );

  return { auction, bids, payments: lotPayments, activity };
}

export async function listGlobalTransactions(
  callerUserId: string,
  query: ListGlobalTransactionsQuery,
): Promise<PaginatedResult<GlobalTransactionRow>> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  let rows = data.txSummaries;

  if (query.paymentStatus && query.paymentStatus !== "all") {
    rows = rows.filter((t) => t.payment_status === query.paymentStatus);
  }
  if (query.transactionId?.trim()) {
    const q = query.transactionId.trim().toLowerCase();
    rows = rows.filter((t) => t.transaction_id.toLowerCase().includes(q));
  }
  if (query.boatName?.trim()) {
    const q = query.boatName.trim().toLowerCase();
    rows = rows.filter((t) => t.owner_boat_name.toLowerCase().includes(q));
  }
  if (query.fishName?.trim()) {
    const q = query.fishName.trim().toLowerCase();
    rows = rows.filter((t) => t.fish_name.toLowerCase().includes(q));
  }
  if (query.buyerName?.trim()) {
    const q = query.buyerName.trim().toLowerCase();
    rows = rows.filter((t) => t.buyer_names.some((n) => n.toLowerCase().includes(q)));
  }

  const now = new Date();
  if (query.period && query.period !== "all" && query.period !== "custom") {
    let cutoffMs = 0;
    if (query.period === "daily") {
      cutoffMs = now.getTime() - 86_400_000;
    } else if (query.period === "weekly") {
      cutoffMs = now.getTime() - 7 * 86_400_000;
    } else if (query.period === "monthly") {
      cutoffMs = now.getTime() - 30 * 86_400_000;
    } else if (query.period === "yearly") {
      cutoffMs = now.getTime() - 365 * 86_400_000;
    }
    rows = rows.filter((t) => new Date(t.created_at).getTime() >= cutoffMs);
  } else {
    if (query.dateFrom) {
      const fromMs = new Date(query.dateFrom).getTime();
      if (!Number.isNaN(fromMs)) {
        rows = rows.filter((t) => new Date(t.created_at).getTime() >= fromMs);
      }
    }
    if (query.dateTo) {
      const toMs = new Date(query.dateTo).getTime() + 86_400_000;
      if (!Number.isNaN(toMs)) {
        rows = rows.filter((t) => new Date(t.created_at).getTime() <= toMs);
      }
    }
  }

  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    rows = rows.filter((t) =>
      `${t.transaction_id} ${t.transaction_name} ${t.owner_boat_name} ${t.fish_name} ${t.buyer_names.join(" ")}`
        .toLowerCase()
        .includes(q),
    );
  }

  return paginate(rows, query.page, query.pageSize);
}

export async function getGlobalTransactionDetail(
  callerUserId: string,
  transactionId: string,
): Promise<GlobalTransactionDetailPayload> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const transaction = data.txSummaries.find((t) => t.transaction_id === transactionId);
  if (!transaction) throw new Error("Transaction not found");

  const buyers = data.buyerSummaries.filter((b) => b.transaction_id === transactionId);
  const tbIds = new Set(buyers.map((b) => b.transaction_buyer_id));
  const payments = data.payments.filter((p) => tbIds.has(p.transaction_buyer_id));
  const fishermen = data.fishermen.filter((f) => f.transaction_id === transactionId);

  return { transaction, buyers, payments, fishermen };
}

export async function listGlobalPayments(
  callerUserId: string,
  query: {
    mode?: "all" | PaymentMode | undefined;
    status?: "all" | PaymentStatus | undefined;
    search?: string | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  },
): Promise<{
  payments: PaginatedResult<GlobalPaymentRow>;
  outstandingAllocations: TransactionBuyerSummary[];
  totals: { totalCollected: number; totalOutstanding: number; totalBilled: number };
}> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const tbMap = new Map(data.buyerSummaries.map((b) => [b.transaction_buyer_id, b]));
  let rows: GlobalPaymentRow[] = data.payments.map((p) => {
    const tb = tbMap.get(p.transaction_buyer_id);
    return {
      ...p,
      transaction_id: tb?.transaction_id ?? "",
      transaction_name: tb?.transaction_name ?? "Direct Sale",
      fish_name: tb?.fish_name ?? "Seafood",
      boat_name: tb?.owner_boat_name ?? "Harbour Boat",
      buyer_company_name: tb?.buyer_company_name ?? "Buyer",
      buyer_name: tb?.buyer_name ?? "",
      payment_status: tb?.payment_status ?? "not_paid",
    };
  });

  if (query.mode && query.mode !== "all") {
    rows = rows.filter((p) => p.payment_mode === query.mode);
  }
  if (query.status && query.status !== "all") {
    rows = rows.filter((p) => p.payment_status === query.status);
  }
  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    rows = rows.filter((p) =>
      `${p.boat_name} ${p.buyer_company_name} ${p.buyer_name} ${p.transaction_name} ${p.fish_name} ${p.reference_number ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }

  const totalBilled = Number(
    data.buyerSummaries.reduce((s, b) => s + b.total_amount, 0).toFixed(2),
  );
  const totalCollected = Number(
    data.buyerSummaries.reduce((s, b) => s + b.total_paid, 0).toFixed(2),
  );
  const totalOutstanding = Number(
    data.buyerSummaries.reduce((s, b) => s + b.outstanding_amount, 0).toFixed(2),
  );

  return {
    payments: paginate(rows, query.page, query.pageSize),
    outstandingAllocations: data.buyerSummaries.filter((b) => b.payment_status !== "fully_paid"),
    totals: { totalCollected, totalOutstanding, totalBilled },
  };
}

export async function getSuperAdminReports(
  callerUserId: string,
  query: { dateFrom?: string | undefined; dateTo?: string | undefined },
): Promise<SuperAdminReportsPayload> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);
  const data = await loadAllCoreData(admin);

  const fromMs = query.dateFrom ? new Date(query.dateFrom).getTime() : null;
  const toMs = query.dateTo ? new Date(query.dateTo).getTime() + 86_400_000 : null;
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    if (fromMs && !Number.isNaN(fromMs) && t < fromMs) return false;
    if (toMs && !Number.isNaN(toMs) && t > toMs) return false;
    return true;
  };

  const users = data.managedUsers.filter((u) => inRange(u.created_at));
  const auctions = data.globalAuctions.filter((a) => inRange(a.created_at));
  const txSummaries = data.txSummaries.filter((t) => inRange(t.created_at));
  const buyerSummaries = data.buyerSummaries.filter((b) => inRange(b.created_at));
  const payments = data.payments.filter((p) => inRange(p.created_at));

  const boatUsers = data.managedUsers.filter((u) => u.role === "boat");
  const buyerUsers = data.managedUsers.filter((u) => u.role === "buyer");

  const boatAuctionReport = boatUsers.map((boat) => {
    const boatAucs = auctions.filter((a) => a.boat_user_id === boat.user_id);
    return {
      boat_user_id: boat.user_id,
      boat_name: boat.boat_name ?? boat.display_name,
      total_auctions: boatAucs.length,
      active_auctions: boatAucs.filter((a) => a.status === "active").length,
      completed_auctions: boatAucs.filter((a) => a.status === "completed").length,
      cancelled_auctions: boatAucs.filter((a) => a.status === "cancelled").length,
      total_winning_value: Number(
        boatAucs
          .reduce(
            (s, a) =>
              s +
              (a.status === "completed" && a.winner_user_id
                ? getAuctionPricingSummary(a, data.bidsByAuction.get(a.id)).displayTotal
                : 0),
            0,
          )
          .toFixed(2),
      ),
    };
  });

  const buyerAuctionReport = buyerUsers.map((buyer) => {
    const aucIds = new Set(
      data.allBids
        .filter((b) => b.bidder_id === buyer.user_id && inRange(b.created_at))
        .map((b) => b.auction_id),
    );
    const bidsPlaced = data.allBids.filter(
      (b) => b.bidder_id === buyer.user_id && inRange(b.created_at),
    ).length;
    const won = auctions.filter(
      (a) => a.status === "completed" && a.winner_user_id === buyer.user_id,
    );
    return {
      buyer_user_id: buyer.user_id,
      buyer_company_name: buyer.buyer_company_name ?? buyer.display_name,
      buyer_name: buyer.buyer_name ?? buyer.display_name,
      bids_placed: bidsPlaced,
      auctions_participated: aucIds.size,
      auctions_won: won.length,
      total_won_value: Number(
        won
          .reduce(
            (s, a) => s + getAuctionPricingSummary(a, data.bidsByAuction.get(a.id)).displayTotal,
            0,
          )
          .toFixed(2),
      ),
    };
  });

  const boatTransactionReport = boatUsers.map((boat) => {
    const boatTxs = txSummaries.filter((t) => t.owner_user_id === boat.user_id);
    return {
      boat_user_id: boat.user_id,
      boat_name: boat.boat_name ?? boat.display_name,
      transactions_count: boatTxs.length,
      total_kg: Number(boatTxs.reduce((s, t) => s + t.total_kg, 0).toFixed(2)),
      sold_kg: Number(boatTxs.reduce((s, t) => s + t.sold_kg, 0).toFixed(2)),
      total_amount: Number(boatTxs.reduce((s, t) => s + t.total_amount, 0).toFixed(2)),
      paid_amount: Number(boatTxs.reduce((s, t) => s + t.total_paid, 0).toFixed(2)),
      outstanding_amount: Number(boatTxs.reduce((s, t) => s + t.outstanding_amount, 0).toFixed(2)),
    };
  });

  const buyerPurchaseMap = new Map<
    string,
    {
      buyer_key: string;
      buyer_company_name: string;
      buyer_name: string;
      allocations_count: number;
      purchased_kg: number;
      total_amount: number;
      paid_amount: number;
      outstanding_amount: number;
    }
  >();
  for (const tb of buyerSummaries) {
    const key = tb.buyer_user_id ?? `ext:${tb.buyer_company_name}:${tb.mobile}`;
    const cur = buyerPurchaseMap.get(key) ?? {
      buyer_key: key,
      buyer_company_name: tb.buyer_company_name,
      buyer_name: tb.buyer_name,
      allocations_count: 0,
      purchased_kg: 0,
      total_amount: 0,
      paid_amount: 0,
      outstanding_amount: 0,
    };
    cur.allocations_count += 1;
    cur.purchased_kg = Number((cur.purchased_kg + tb.purchased_kg).toFixed(2));
    cur.total_amount = Number((cur.total_amount + tb.total_amount).toFixed(2));
    cur.paid_amount = Number((cur.paid_amount + tb.total_paid).toFixed(2));
    cur.outstanding_amount = Number((cur.outstanding_amount + tb.outstanding_amount).toFixed(2));
    buyerPurchaseMap.set(key, cur);
  }

  const modeMap = new Map<
    PaymentMode,
    { payment_mode: PaymentMode; payments_count: number; total_collected: number }
  >();
  for (const p of payments) {
    const cur = modeMap.get(p.payment_mode) ?? {
      payment_mode: p.payment_mode,
      payments_count: 0,
      total_collected: 0,
    };
    cur.payments_count += 1;
    cur.total_collected = Number((cur.total_collected + p.amount).toFixed(2));
    modeMap.set(p.payment_mode, cur);
  }

  const monthlyMap = new Map<
    string,
    {
      month: string;
      registrations: number;
      auctions: number;
      transactions: number;
      gross_value: number;
      collected_amount: number;
    }
  >();
  const ensureMonth = (iso: string) => {
    const m = formatMonthBucket(iso);
    const existing = monthlyMap.get(m) ?? {
      month: m,
      registrations: 0,
      auctions: 0,
      transactions: 0,
      gross_value: 0,
      collected_amount: 0,
    };
    monthlyMap.set(m, existing);
    return existing;
  };
  for (const u of [...users].reverse()) ensureMonth(u.created_at).registrations += 1;
  for (const a of [...auctions].reverse()) {
    const row = ensureMonth(a.created_at);
    row.auctions += 1;
    if (a.status === "completed" && a.winner_user_id) {
      const lotTotal = getAuctionPricingSummary(a, data.bidsByAuction.get(a.id)).displayTotal;
      const lotPaid = data.auctionPayments
        .filter((p) => p.auction_id === a.id)
        .reduce((s, p) => s + p.amount, 0);
      row.gross_value = Number((row.gross_value + lotTotal).toFixed(2));
      row.collected_amount = Number((row.collected_amount + lotPaid).toFixed(2));
    }
  }
  for (const t of [...txSummaries].reverse()) {
    const row = ensureMonth(t.created_at);
    row.transactions += 1;
    row.gross_value = Number((row.gross_value + t.total_amount).toFixed(2));
    row.collected_amount = Number((row.collected_amount + t.total_paid).toFixed(2));
  }

  return {
    summary: {
      totalBoatUsers: boatUsers.length,
      totalBuyerUsers: buyerUsers.length,
      totalAuctions: auctions.length,
      totalTransactions: txSummaries.length,
      totalCollected: Number(txSummaries.reduce((s, t) => s + t.total_paid, 0).toFixed(2)),
      totalOutstanding: Number(
        txSummaries.reduce((s, t) => s + t.outstanding_amount, 0).toFixed(2),
      ),
    },
    userRegistrations: users,
    boatAuctionReport,
    buyerAuctionReport,
    boatTransactionReport,
    buyerPurchaseReport: Array.from(buyerPurchaseMap.values()),
    paymentCollectionReport: Array.from(modeMap.values()),
    outstandingPaymentsReport: buyerSummaries.filter((b) => b.payment_status !== "fully_paid"),
    monthlyBusinessPerformance: Array.from(monthlyMap.values()),
  };
}

export async function listAuditLogs(
  callerUserId: string,
  query: {
    action?: string | undefined;
    search?: string | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  },
): Promise<{
  logs: PaginatedResult<AuditLogRecord>;
  impersonationSessions: RawImpersonationSessionRow[];
}> {
  const { admin } = await requireVerifiedSuperAdmin(callerUserId);

  const [logsRes, sessRes] = await Promise.all([
    admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500),
    admin
      .from("impersonation_sessions")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(100),
  ]);

  if (logsRes.error) throw normalizeDatabaseError(logsRes.error);
  if (sessRes.error) throw normalizeDatabaseError(sessRes.error);

  let rows = (logsRes.data ?? []) as AuditLogRecord[];
  if (query.action && query.action !== "all") {
    rows = rows.filter((l) => l.action === query.action);
  }
  if (query.search?.trim()) {
    const q = query.search.trim().toLowerCase();
    rows = rows.filter((l) =>
      `${l.action} ${l.actor_email} ${l.target_email ?? ""} ${l.target_name ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }

  return {
    logs: paginate(rows, query.page, query.pageSize),
    impersonationSessions: (sessRes.data ?? []) as RawImpersonationSessionRow[],
  };
}

export async function getSuperAdminSettings(
  callerUserId: string,
): Promise<{ profile: RawProfileRow; settings: SuperAdminSettingsPayload }> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);
  let settings = DEFAULT_ADMIN_SETTINGS;
  try {
    const { data } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "super_admin")
      .maybeSingle();
    const val = (data as { value?: Partial<SuperAdminSettingsPayload> } | null)?.value;
    if (val) {
      settings = { ...DEFAULT_ADMIN_SETTINGS, ...val };
    }
  } catch {
    // Fallback to defaults if app_settings table is not yet provisioned
  }
  return { profile: adminProfile, settings };
}

export async function saveSuperAdminSettings(
  callerUserId: string,
  settings: SuperAdminSettingsPayload,
): Promise<SuperAdminSettingsPayload> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);
  const { error } = await admin.from("app_settings").upsert({
    key: "super_admin",
    value: settings,
    updated_at: new Date().toISOString(),
  });
  if (error) throw normalizeDatabaseError(error);

  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "settings_updated",
    metadata: { ...settings } as Json,
  });
  return settings;
}

export async function updateSuperAdminProfile(
  callerUserId: string,
  input: { display_name: string; mobile: string; address?: string | undefined },
): Promise<RawProfileRow> {
  const { admin, adminProfile } = await requireVerifiedSuperAdmin(callerUserId);
  const { data, error } = await admin
    .from("profiles")
    .update({
      display_name: input.display_name.trim(),
      mobile: input.mobile.trim(),
      address: input.address?.trim() || null,
    })
    .eq("user_id", callerUserId)
    .select("*")
    .single();
  if (error || !data) throw normalizeDatabaseError(error ?? { message: "Update failed" });

  await safeWriteAuditLog(admin, {
    actor_user_id: callerUserId,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "super_admin_profile_updated",
    target_user_id: callerUserId,
    target_name: input.display_name.trim(),
  });

  return data as RawProfileRow;
}
