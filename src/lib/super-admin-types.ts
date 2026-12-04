import type { Json } from "@/integrations/supabase/types";
import type {
  AuctionBidRecord,
  AuctionPaymentRecord,
  AuctionRecord,
  FishermanRecord,
  FishReoProfile,
  PaymentMode,
  PaymentRecord,
  PaymentStatus,
  TransactionBuyerSummary,
  TransactionSummary,
} from "./fishreo-types";

export type ExtendedAccountRole = "boat" | "buyer" | "super_admin";
export type AccountStatus = "active" | "inactive";

export interface ManagedUserRecord {
  user_id: string;
  role: "boat" | "buyer";
  display_name: string;
  email: string;
  mobile: string;
  address: string | null;
  boat_name: string | null;
  boat_license_number: string | null;
  owner_name: string | null;
  buyer_company_name: string | null;
  buyer_name: string | null;
  account_status: AccountStatus;
  last_login_at: string | null;
  created_at: string;
}

export interface ImpersonationState {
  sessionId: string;
  adminUserId: string;
  adminEmail: string;
  adminName: string;
  targetUserId: string;
  targetRole: "boat" | "buyer";
  targetDisplayName: string;
  targetAccountLabel: string;
  startedAt: string;
  expiresAt: string;
}

export interface SessionContextPayload {
  authenticated: boolean;
  role: ExtendedAccountRole | null;
  profile: FishReoProfile | null;
  accountStatus: AccountStatus;
  impersonation: ImpersonationState | null;
  impersonationExpired: boolean;
}

export interface SuperAdminDashboardStats {
  userStats: {
    totalRegisteredUsers: number;
    totalBoatUsers: number;
    totalBuyerUsers: number;
    activeBoatUsers: number;
    inactiveBoatUsers: number;
    activeBuyerUsers: number;
    inactiveBuyerUsers: number;
    recentlyRegisteredUsers: ManagedUserRecord[];
  };
  appStats: {
    totalAuctions: number;
    activeAuctions: number;
    completedAuctions: number;
    cancelledAuctions: number;
    draftAuctions: number;
    totalTransactions: number;
    totalTransactionValue: number;
    totalAmountReceived: number;
    totalOutstandingPayments: number;
    fullyPaidTransactions: number;
    partiallyPaidTransactions: number;
    notPaidTransactions: number;
  };
  charts: {
    roleBreakdown: Array<{ role: string; count: number; active: number; inactive: number }>;
    monthlyRegistrations: Array<{ month: string; boats: number; buyers: number; total: number }>;
    monthlyAuctions: Array<{ month: string; auctions: number; completed: number }>;
    monthlyTransactions: Array<{ month: string; count: number; value: number; collected: number }>;
    paymentCollection: Array<{ status: string; count: number; amount: number }>;
  };
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ListUsersQuery {
  tab: "all" | "boat" | "buyer" | "recent";
  search?: string | undefined;
  status?: "all" | AccountStatus | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  sortBy?: "created_at" | "name" | "status" | "last_login" | undefined;
  sortDir?: "asc" | "desc" | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export interface UpdateManagedUserInput {
  user_id: string;
  display_name: string;
  mobile: string;
  address?: string | undefined;
  boat_name?: string | undefined;
  boat_license_number?: string | undefined;
  owner_name?: string | undefined;
  buyer_company_name?: string | undefined;
  buyer_name?: string | undefined;
}

export interface AuditLogRecord {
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

export interface UserActivityEntry {
  id: string;
  type: "login" | "auction" | "bid" | "transaction" | "payment" | "admin";
  title: string;
  description: string;
  timestamp: string;
}

export interface BoatDetailPayload {
  user: ManagedUserRecord;
  auctions: AuctionRecord[];
  bidsOnAuctions: AuctionBidRecord[];
  transactions: TransactionSummary[];
  buyerAllocations: TransactionBuyerSummary[];
  payments: PaymentRecord[];
  fishermen: FishermanRecord[];
  totals: {
    totalTransactionAmount: number;
    totalPaymentsReceived: number;
    outstandingPayments: number;
    activeAuctionsCount: number;
    completedAuctionsCount: number;
  };
  activityHistory: UserActivityEntry[];
}

export interface BuyerDetailPayload {
  user: ManagedUserRecord;
  activeBids: Array<AuctionBidRecord & { fish_name: string; boat_name: string; ends_at: string }>;
  bidHistory: Array<
    AuctionBidRecord & {
      fish_name: string;
      boat_name: string;
      auction_status: string;
      won: boolean;
    }
  >;
  auctionsWon: AuctionRecord[];
  auctionsLost: AuctionRecord[];
  purchases: TransactionBuyerSummary[];
  payments: PaymentRecord[];
  totals: {
    totalPurchasedKg: number;
    totalPurchaseValue: number;
    totalPaid: number;
    outstandingAmount: number;
  };
  activityHistory: UserActivityEntry[];
}

export interface GlobalAuctionRow extends AuctionRecord {
  highest_bid: number | null;
  highest_bidder_name: string | null;
  bid_count: number;
  auction_payments?: AuctionPaymentRecord[] | undefined;
}

export interface GlobalAuctionDetailPayload {
  auction: GlobalAuctionRow;
  bids: AuctionBidRecord[];
  payments?: AuctionPaymentRecord[] | undefined;
  activity: UserActivityEntry[];
}

export interface ListGlobalAuctionsQuery {
  status?: "all" | "active" | "completed" | "cancelled" | "draft" | undefined;
  boatName?: string | undefined;
  buyerName?: string | undefined;
  fishName?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export interface GlobalTransactionRow extends TransactionSummary {
  buyer_count: number;
  buyer_names: string[];
}

export interface GlobalTransactionDetailPayload {
  transaction: GlobalTransactionRow;
  buyers: TransactionBuyerSummary[];
  payments: PaymentRecord[];
  fishermen: FishermanRecord[];
}

export interface ListGlobalTransactionsQuery {
  paymentStatus?: "all" | PaymentStatus | undefined;
  period?: "all" | "daily" | "weekly" | "monthly" | "yearly" | "custom" | undefined;
  boatName?: string | undefined;
  buyerName?: string | undefined;
  fishName?: string | undefined;
  transactionId?: string | undefined;
  dateFrom?: string | undefined;
  dateTo?: string | undefined;
  search?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export interface GlobalPaymentRow extends PaymentRecord {
  transaction_id: string;
  transaction_name: string;
  fish_name: string;
  boat_name: string;
  buyer_company_name: string;
  buyer_name: string;
  payment_status: PaymentStatus;
}

export interface SuperAdminReportsPayload {
  summary: {
    totalBoatUsers: number;
    totalBuyerUsers: number;
    totalAuctions: number;
    totalTransactions: number;
    totalCollected: number;
    totalOutstanding: number;
  };
  userRegistrations: ManagedUserRecord[];
  boatAuctionReport: Array<{
    boat_user_id: string;
    boat_name: string;
    total_auctions: number;
    active_auctions: number;
    completed_auctions: number;
    cancelled_auctions: number;
    total_winning_value: number;
  }>;
  buyerAuctionReport: Array<{
    buyer_user_id: string;
    buyer_company_name: string;
    buyer_name: string;
    bids_placed: number;
    auctions_participated: number;
    auctions_won: number;
    total_won_value: number;
  }>;
  boatTransactionReport: Array<{
    boat_user_id: string;
    boat_name: string;
    transactions_count: number;
    total_kg: number;
    sold_kg: number;
    total_amount: number;
    paid_amount: number;
    outstanding_amount: number;
  }>;
  buyerPurchaseReport: Array<{
    buyer_key: string;
    buyer_company_name: string;
    buyer_name: string;
    allocations_count: number;
    purchased_kg: number;
    total_amount: number;
    paid_amount: number;
    outstanding_amount: number;
  }>;
  paymentCollectionReport: Array<{
    payment_mode: PaymentMode;
    payments_count: number;
    total_collected: number;
  }>;
  outstandingPaymentsReport: TransactionBuyerSummary[];
  monthlyBusinessPerformance: Array<{
    month: string;
    registrations: number;
    auctions: number;
    transactions: number;
    gross_value: number;
    collected_amount: number;
  }>;
}

export interface SuperAdminSettingsPayload {
  impersonationTtlMinutes: number;
  requireConfirmationForImpersonation: boolean;
  auditRetentionDays: number;
  maintenanceBanner: string;
}
