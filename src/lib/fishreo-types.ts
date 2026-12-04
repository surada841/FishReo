import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export type AccountRole = Database["public"]["Enums"]["account_role"]; // "boat" | "buyer"
export type AuctionStatus = Database["public"]["Enums"]["auction_status"]; // "draft" | "active" | "completed" | "cancelled"
export type PaymentMode = Database["public"]["Enums"]["payment_mode"]; // "cash" | "upi" | "bank_transfer" | "other"
export type PaymentStatus = "not_paid" | "partially_paid" | "fully_paid";
export type AuthMode = "demo" | "cloud";

export interface FishReoProfile {
  user_id: string;
  role: AccountRole;
  display_name: string;
  email: string;
  mobile: string;
  address: string | null;
  boat_name: string | null;
  boat_license_number: string | null;
  owner_name: string | null;
  buyer_company_name: string | null;
  buyer_name: string | null;
  account_status?: "active" | "inactive" | undefined;
  last_login_at?: string | null | undefined;
  created_at: string;
}

export interface DemoSuperAdminProfile {
  user_id: string;
  username: string;
  display_name: string;
  email: string;
  mobile: string;
  address: string | null;
  created_at: string;
}

export interface DemoAuditLogRecord {
  id: string;
  actor_user_id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  target_user_id: string | null;
  target_email: string | null;
  target_name: string | null;
  metadata: Record<string, string | number | boolean | null> | null;
  created_at: string;
}

export interface DemoImpersonationSessionRow {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  started_at: string;
  expires_at: string;
  ended_at: string | null;
  end_reason: string | null;
}

export interface DemoSuperAdminSettings {
  impersonationTtlMinutes: number;
  requireConfirmationForImpersonation: boolean;
  auditRetentionDays: number;
  maintenanceBanner: string;
}

export interface DemoAccountPreset {
  profile: FishReoProfile;
  badge: string;
  tagline: string;
  harbour: string;
  highlights: string[];
}

export type AuctionWeightStatus =
  "not_started" | "awaiting_buyer" | "pending_boat_approval" | "accepted";

export interface AuctionRecord {
  id: string;
  boat_user_id: string;
  boat_name: string;
  owner_name: string;
  auction_name: string | null;
  fish_name: string;
  /** Expected weight at auction creation before harbour weighment */
  estimated_quantity_kg: number;
  /** Reserve rate per kg (INR/kg) */
  starting_price: number;
  /** Minimum bid step per kg (INR/kg) */
  minimum_bid_increment: number;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: AuctionStatus;
  winner_user_id: string | null;
  winner_name: string | null;
  /** Winning rate per kg (INR/kg) confirmed when auction closes */
  winning_price: number | null;
  winning_rate_per_kg?: number | null | undefined;
  /** Real weighed kg proposed by the winning buyer, awaiting boat owner approval */
  proposed_weight_kg?: number | null | undefined;
  /** Finalized real kg approved by the boat owner */
  actual_weight_kg?: number | null | undefined;
  weight_status?: AuctionWeightStatus | undefined;
  weight_note?: string | null | undefined;
  weight_submitted_at?: string | null | undefined;
  weight_accepted_at?: string | null | undefined;
  /** Final calculated lot price (actual_weight_kg * rate_per_kg) once accepted by boat owner */
  final_total_price?: number | null | undefined;
  created_at: string;
}

export interface AuctionPaymentRecord {
  id: string;
  auction_id: string;
  payer_user_id: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface AuctionBidRecord {
  id: string;
  auction_id: string;
  bidder_id: string;
  bidder_name: string;
  amount: number;
  created_at: string;
}

export interface FishermanRecord {
  id: string;
  owner_user_id: string;
  auction_id: string | null;
  transaction_id: string | null;
  name: string;
  mobile: string;
  address: string | null;
  catch_details: string | null;
  kg_contributed: number | null;
  notes: string | null;
  created_at: string;
}

export interface DirectTransactionRecord {
  id: string;
  owner_user_id: string;
  owner_boat_name?: string | undefined;
  transaction_name: string;
  fish_name: string;
  total_kg: number;
  base_price_per_kg: number;
  created_at: string;
}

export interface TransactionBuyerRecord {
  id: string;
  transaction_id: string;
  buyer_user_id: string | null;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
  purchased_kg: number;
  price_per_kg: number;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  transaction_buyer_id: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number: string | null;
  notes: string | null;
  created_at: string;
}

export interface TransactionBuyerSummary {
  transaction_buyer_id: string;
  transaction_id: string;
  transaction_name: string;
  fish_name: string;
  owner_user_id: string;
  owner_boat_name: string;
  buyer_user_id: string | null;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
  purchased_kg: number;
  price_per_kg: number;
  total_amount: number;
  total_paid: number;
  outstanding_amount: number;
  payment_status: PaymentStatus;
  created_at: string;
}

export interface TransactionSummary {
  transaction_id: string;
  owner_user_id: string;
  owner_boat_name: string;
  transaction_name: string;
  fish_name: string;
  total_kg: number;
  base_price_per_kg: number;
  sold_kg: number;
  remaining_kg: number;
  total_amount: number;
  total_paid: number;
  outstanding_amount: number;
  payment_status: PaymentStatus;
  created_at: string;
}

export interface BuyerDirectoryEntry {
  user_id: string;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
}

export interface DemoDatabaseState {
  version: number;
  profiles: FishReoProfile[];
  auctions: AuctionRecord[];
  auction_bids: AuctionBidRecord[];
  auction_payments?: AuctionPaymentRecord[] | undefined;
  fishermen: FishermanRecord[];
  direct_transactions: DirectTransactionRecord[];
  transaction_buyers: TransactionBuyerRecord[];
  payments: PaymentRecord[];
  super_admin_profile?: DemoSuperAdminProfile | undefined;
  audit_logs?: DemoAuditLogRecord[] | undefined;
  impersonation_sessions?: DemoImpersonationSessionRow[] | undefined;
  super_admin_settings?: DemoSuperAdminSettings | undefined;
}

export interface CreateAuctionInput {
  auction_name?: string | undefined;
  fish_name: string;
  estimated_quantity_kg: number;
  starting_price: number;
  minimum_bid_increment: number;
  description?: string | undefined;
  ends_at: string;
  publish: boolean;
}

export interface CreateTransactionBuyerInput {
  buyer_user_id?: string | null | undefined;
  buyer_company_name?: string | undefined;
  buyer_name?: string | undefined;
  mobile?: string | undefined;
  purchased_kg: number;
  price_per_kg: number;
}

export interface AddTransactionBuyerInput extends CreateTransactionBuyerInput {
  transaction_id: string;
  expand_lot_if_needed?: boolean | undefined;
}

export interface WalkInBuyerContact {
  key: string;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
}

export interface CreateTransactionFishermanInput {
  name: string;
  mobile: string;
  address?: string | undefined;
  catch_details?: string | undefined;
  kg_contributed?: number | null | undefined;
  notes?: string | undefined;
}

export interface CreateTransactionInput {
  transaction_name: string;
  fish_name: string;
  total_kg: number;
  base_price_per_kg: number;
  buyer_allocations: CreateTransactionBuyerInput[];
  fishermen: CreateTransactionFishermanInput[];
}

export interface RecordPaymentInput {
  transaction_buyer_id: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string | undefined;
  notes?: string | undefined;
}

export interface RecordAuctionPaymentInput {
  auction_id: string;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string | undefined;
  notes?: string | undefined;
}

export interface AuctionPricingSummary {
  expectedKg: number;
  proposedKg: number | null;
  actualKg: number | null;
  effectiveKg: number;
  weightStatus: AuctionWeightStatus;
  ratePerKg: number;
  hasBids: boolean;
  bidCount: number;
  expectedTotal: number;
  proposedTotal: number | null;
  finalTotal: number | null;
  displayTotal: number;
  isFinalized: boolean;
}

/**
 * Computes consistent per-kg rate, expected vs buyer-proposed vs boater-accepted weight,
 * and total lot value for an auction across buyer, boater, reports, and Super Admin views.
 */
export function getAuctionPricingSummary(
  auction: AuctionRecord,
  bids?: AuctionBidRecord[],
): AuctionPricingSummary {
  const matchingBids = bids ? bids.filter((b) => b.auction_id === auction.id) : [];
  const topBid =
    matchingBids.length > 0
      ? matchingBids.reduce(
          (best, cur) => (cur.amount > best.amount ? cur : best),
          matchingBids[0]!,
        )
      : null;

  const ratePerKg =
    auction.winning_rate_per_kg ??
    auction.winning_price ??
    topBid?.amount ??
    auction.starting_price;

  const weightStatus: AuctionWeightStatus =
    auction.weight_status ??
    (auction.actual_weight_kg
      ? "accepted"
      : auction.proposed_weight_kg
        ? "pending_boat_approval"
        : auction.status === "completed" && auction.winner_user_id
          ? "awaiting_buyer"
          : "not_started");

  const expectedKg = auction.estimated_quantity_kg;
  const proposedKg = auction.proposed_weight_kg ?? null;
  const actualKg = weightStatus === "accepted" ? (auction.actual_weight_kg ?? null) : null;
  const effectiveKg = actualKg ?? expectedKg;

  const expectedTotal = Number((expectedKg * ratePerKg).toFixed(2));
  const proposedTotal = proposedKg !== null ? Number((proposedKg * ratePerKg).toFixed(2)) : null;
  const finalTotal =
    weightStatus === "accepted" && actualKg !== null
      ? Number((auction.final_total_price ?? actualKg * ratePerKg).toFixed(2))
      : null;

  return {
    expectedKg,
    proposedKg,
    actualKg,
    effectiveKg,
    weightStatus,
    ratePerKg,
    hasBids: matchingBids.length > 0 || auction.winning_price !== null,
    bidCount: matchingBids.length,
    expectedTotal,
    proposedTotal,
    finalTotal,
    displayTotal: finalTotal ?? expectedTotal,
    isFinalized: weightStatus === "accepted" && finalTotal !== null,
  };
}

export interface UpsertFishermanInput {
  id?: string | undefined;
  auction_id?: string | null | undefined;
  transaction_id?: string | null | undefined;
  name: string;
  mobile: string;
  address?: string | undefined;
  catch_details?: string | undefined;
  kg_contributed?: number | null | undefined;
  notes?: string | undefined;
}

export interface RegisterAccountInput {
  role: AccountRole;
  email: string;
  password: string;
  mobile: string;
  address?: string | undefined;
  boat_name?: string | undefined;
  boat_license_number?: string | undefined;
  owner_name?: string | undefined;
  buyer_company_name?: string | undefined;
  buyer_name?: string | undefined;
}

export interface UpdateProfileInput {
  display_name: string;
  mobile: string;
  address?: string | undefined;
  boat_name?: string | undefined;
  boat_license_number?: string | undefined;
  owner_name?: string | undefined;
  buyer_company_name?: string | undefined;
  buyer_name?: string | undefined;
}

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const createAuctionSchema = z.object({
  auction_name: z.string().trim().max(100, "Auction name is too long").optional(),
  fish_name: z.string().trim().min(2, "Enter the fish species or lot name"),
  estimated_quantity_kg: z.coerce
    .number()
    .positive("Quantity must be greater than 0 kg")
    .max(100000, "Quantity seems too large"),
  starting_price: z.coerce.number().positive("Starting price must be greater than 0"),
  minimum_bid_increment: z.coerce.number().positive("Minimum bid increment must be greater than 0"),
  description: z.string().trim().max(600, "Description must be under 600 characters").optional(),
  ends_at: z.string().min(1, "Select an auction end time"),
  publish: z.boolean(),
});

export const fishermanSchema = z.object({
  name: z.string().trim().min(2, "Enter fisherman name"),
  mobile: z
    .string()
    .trim()
    .min(8, "Enter a valid mobile number")
    .max(20, "Mobile number is too long"),
  address: z.string().trim().optional(),
  catch_details: z.string().trim().optional(),
  kg_contributed: z
    .union([z.coerce.number().positive("Weight must be greater than 0"), z.literal("")])
    .optional(),
  notes: z.string().trim().optional(),
  auction_id: z.string().optional(),
  transaction_id: z.string().optional(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  payment_mode: z.enum(["cash", "upi", "bank_transfer", "other"]),
  reference_number: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatKg(kg: number): string {
  return `${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(kg)} kg`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
  }).format(date);
}

export function getTimeRemaining(
  endsAtIso: string,
  nowMs: number = Date.now(),
): {
  isEnded: boolean;
  label: string;
  msRemaining: number;
} {
  const target = new Date(endsAtIso).getTime();
  const diff = target - nowMs;
  if (Number.isNaN(target) || diff <= 0) {
    return { isEnded: true, label: "Ended", msRemaining: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return {
      isEnded: false,
      label: `${days}d ${hours}h ${minutes}m`,
      msRemaining: diff,
    };
  }
  if (hours > 0) {
    return {
      isEnded: false,
      label: `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`,
      msRemaining: diff,
    };
  }
  return {
    isEnded: false,
    label: `${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`,
    msRemaining: diff,
  };
}

export function formatPaymentMode(mode: PaymentMode): string {
  switch (mode) {
    case "upi":
      return "UPI";
    case "bank_transfer":
      return "Bank Transfer";
    case "cash":
      return "Cash";
    case "other":
      return "Other";
  }
}

export function formatPaymentStatus(status: PaymentStatus): string {
  switch (status) {
    case "fully_paid":
      return "Fully Paid";
    case "partially_paid":
      return "Partially Paid";
    case "not_paid":
      return "Not Paid";
  }
}

export function extractWalkInBuyerContacts(
  summaries: TransactionBuyerSummary[],
): WalkInBuyerContact[] {
  const map = new Map<string, WalkInBuyerContact>();
  for (const s of summaries) {
    if (s.buyer_user_id) continue;
    const company = s.buyer_company_name.trim();
    const name = s.buyer_name.trim();
    const mobile = s.mobile.trim();
    if (!company || !mobile) continue;
    const digits = mobile.replace(/\D/g, "");
    const key =
      digits.length >= 7
        ? `tel:${digits.slice(-10)}`
        : `${company.toLowerCase()}::${name.toLowerCase()}`;
    if (!map.has(key)) {
      map.set(key, { key, buyer_company_name: company, buyer_name: name, mobile });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    a.buyer_company_name.localeCompare(b.buyer_company_name),
  );
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join(
    "\n",
  );
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
