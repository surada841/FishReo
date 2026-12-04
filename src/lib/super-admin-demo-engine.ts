import {
  getBuyerDirectory,
  getTransactionBuyerSummaries,
  getTransactionSummaries,
  saveDemoDatabase,
} from "./fishreo-demo-engine";
import { DEMO_SUPER_ADMIN_PROFILE } from "./fishreo-sample-data";
import {
  formatCurrency,
  getAuctionPricingSummary,
  type AuctionBidRecord,
  type DemoAuditLogRecord,
  type DemoDatabaseState,
  type DemoImpersonationSessionRow,
  type DemoSuperAdminProfile,
  type FishReoProfile,
  type PaymentMode,
  type PaymentStatus,
  type TransactionBuyerSummary,
} from "./fishreo-types";
import type {
  AccountStatus,
  AuditLogRecord,
  BoatDetailPayload,
  BuyerDetailPayload,
  GlobalAuctionDetailPayload,
  GlobalAuctionRow,
  GlobalPaymentRow,
  GlobalTransactionDetailPayload,
  GlobalTransactionRow,
  ListGlobalAuctionsQuery,
  ListGlobalTransactionsQuery,
  ListUsersQuery,
  ManagedUserRecord,
  PaginatedResult,
  SuperAdminDashboardStats,
  SuperAdminReportsPayload,
  SuperAdminSettingsPayload,
  UpdateManagedUserInput,
  UserActivityEntry,
} from "./super-admin-types";

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatMonthBucket(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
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

function toManagedUser(p: FishReoProfile): ManagedUserRecord {
  return {
    user_id: p.user_id,
    role: p.role,
    display_name: p.display_name,
    email: p.email,
    mobile: p.mobile,
    address: p.address,
    boat_name: p.boat_name,
    boat_license_number: p.boat_license_number,
    owner_name: p.owner_name,
    buyer_company_name: p.buyer_company_name,
    buyer_name: p.buyer_name,
    account_status: p.account_status === "inactive" ? "inactive" : "active",
    last_login_at: p.last_login_at ?? null,
    created_at: p.created_at,
  };
}

export function getDemoSuperAdminProfile(db: DemoDatabaseState): DemoSuperAdminProfile {
  return db.super_admin_profile ?? DEMO_SUPER_ADMIN_PROFILE;
}

export function getDemoSuperAdminSettings(db: DemoDatabaseState): SuperAdminSettingsPayload {
  return (
    db.super_admin_settings ?? {
      impersonationTtlMinutes: 30,
      requireConfirmationForImpersonation: true,
      auditRetentionDays: 365,
      maintenanceBanner: "",
    }
  );
}

export function appendDemoAuditLog(
  db: DemoDatabaseState,
  entry: Omit<DemoAuditLogRecord, "id" | "created_at">,
): DemoDatabaseState {
  const nextLog: DemoAuditLogRecord = {
    id: makeId("audit"),
    ...entry,
    created_at: new Date().toISOString(),
  };
  return {
    ...db,
    audit_logs: [nextLog, ...(db.audit_logs ?? [])],
  };
}

function buildGlobalData(db: DemoDatabaseState) {
  const managedUsers = db.profiles.map(toManagedUser);
  const profileMap = new Map(db.profiles.map((p) => [p.user_id, p]));

  const txBuyerSummariesAll: TransactionBuyerSummary[] = [];
  const txSummariesAll: GlobalTransactionRow[] = [];

  // Aggregate per-owner and combine across all boats
  const seenTxIds = new Set<string>();
  for (const tx of db.direct_transactions) {
    if (seenTxIds.has(tx.id)) continue;
    seenTxIds.add(tx.id);
    const ownerTxs = getTransactionSummaries(db, tx.owner_user_id);
    const ownerBuyerAllocs = getTransactionBuyerSummaries(db, tx.owner_user_id);
    for (const s of ownerTxs) {
      if (s.transaction_id === tx.id) {
        const allocs = ownerBuyerAllocs.filter((b) => b.transaction_id === tx.id);
        txSummariesAll.push({
          ...s,
          buyer_count: allocs.length,
          buyer_names: allocs.map((a) => `${a.buyer_company_name} (${a.buyer_name})`),
        });
        txBuyerSummariesAll.push(...allocs);
      }
    }
  }

  txSummariesAll.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const bidsByAuction = new Map<string, AuctionBidRecord[]>();
  for (const b of db.auction_bids) {
    const arr = bidsByAuction.get(b.auction_id) ?? [];
    arr.push(b);
    bidsByAuction.set(b.auction_id, arr);
  }

  const globalAuctions: GlobalAuctionRow[] = db.auctions
    .map((a) => {
      const aucBids = [...(bidsByAuction.get(a.id) ?? [])].sort(
        (x, y) =>
          y.amount - x.amount ||
          new Date(x.created_at).getTime() - new Date(y.created_at).getTime(),
      );
      const top = aucBids[0] ?? null;
      const winnerProf = a.winner_user_id ? profileMap.get(a.winner_user_id) : undefined;
      return {
        ...a,
        winner_name: winnerProf
          ? (winnerProf.buyer_company_name ?? winnerProf.display_name)
          : a.winner_name,
        highest_bid: top ? top.amount : null,
        highest_bidder_name: top ? top.bidder_name : null,
        bid_count: aucBids.length,
        auction_payments: (db.auction_payments ?? []).filter((p) => p.auction_id === a.id),
      };
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  // Ensure buyerDirectory kept referenced
  void getBuyerDirectory;

  return {
    managedUsers,
    profileMap,
    txSummaries: txSummariesAll,
    buyerSummaries: txBuyerSummariesAll,
    globalAuctions,
    bidsByAuction,
  };
}

export function getDemoSuperAdminDashboard(db: DemoDatabaseState): SuperAdminDashboardStats {
  const data = buildGlobalData(db);
  const boatUsers = data.managedUsers.filter((u) => u.role === "boat");
  const buyerUsers = data.managedUsers.filter((u) => u.role === "buyer");
  const activeBoats = boatUsers.filter((u) => u.account_status === "active").length;
  const activeBuyers = buyerUsers.filter((u) => u.account_status === "active").length;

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

  const regMap = new Map<string, { month: string; boats: number; buyers: number; total: number }>();
  for (const u of [...data.managedUsers].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )) {
    const m = formatMonthBucket(u.created_at);
    const cur = regMap.get(m) ?? { month: m, boats: 0, buyers: 0, total: 0 };
    if (u.role === "boat") cur.boats += 1;
    else cur.buyers += 1;
    cur.total += 1;
    regMap.set(m, cur);
  }

  const aucMap = new Map<string, { month: string; auctions: number; completed: number }>();
  for (const a of [...data.globalAuctions].reverse()) {
    const m = formatMonthBucket(a.created_at);
    const cur = aucMap.get(m) ?? { month: m, auctions: 0, completed: 0 };
    cur.auctions += 1;
    if (a.status === "completed") cur.completed += 1;
    aucMap.set(m, cur);
  }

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

  const recentUsers = [...data.managedUsers]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 8);

  return {
    userStats: {
      totalRegisteredUsers: data.managedUsers.length,
      totalBoatUsers: boatUsers.length,
      totalBuyerUsers: buyerUsers.length,
      activeBoatUsers: activeBoats,
      inactiveBoatUsers: boatUsers.length - activeBoats,
      activeBuyerUsers: activeBuyers,
      inactiveBuyerUsers: buyerUsers.length - activeBuyers,
      recentlyRegisteredUsers: recentUsers,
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
          inactive: boatUsers.length - activeBoats,
        },
        {
          role: "Buyer Users",
          count: buyerUsers.length,
          active: activeBuyers,
          inactive: buyerUsers.length - activeBuyers,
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

export function listDemoManagedUsers(
  db: DemoDatabaseState,
  query: ListUsersQuery,
): PaginatedResult<ManagedUserRecord> {
  const data = buildGlobalData(db);
  let rows = data.managedUsers;

  if (query.tab === "boat") rows = rows.filter((u) => u.role === "boat");
  else if (query.tab === "buyer") rows = rows.filter((u) => u.role === "buyer");
  else if (query.tab === "recent") {
    const cutoff = Date.now() - 30 * 86_400_000;
    rows = rows.filter((u) => new Date(u.created_at).getTime() >= cutoff);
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
    if (sortBy === "status") return a.account_status.localeCompare(b.account_status) * dir;
    if (sortBy === "last_login") {
      const aMs = a.last_login_at ? new Date(a.last_login_at).getTime() : 0;
      const bMs = b.last_login_at ? new Date(b.last_login_at).getTime() : 0;
      return (aMs - bMs) * dir;
    }
    return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
  });

  return paginate(rows, query.page, query.pageSize);
}

export function getDemoManagedUserDetail(
  db: DemoDatabaseState,
  targetUserId: string,
): { kind: "boat"; boat: BoatDetailPayload } | { kind: "buyer"; buyer: BuyerDetailPayload } {
  const data = buildGlobalData(db);
  const user = data.managedUsers.find((u) => u.user_id === targetUserId);
  if (!user) throw new Error("User account not found");

  const userLogs = (db.audit_logs ?? []).filter(
    (l) => l.target_user_id === targetUserId || l.actor_user_id === targetUserId,
  );

  if (user.role === "boat") {
    const auctions = data.globalAuctions.filter((a) => a.boat_user_id === targetUserId);
    const auctionIds = new Set(auctions.map((a) => a.id));
    const bidsOnAuctions = db.auction_bids.filter((b) => auctionIds.has(b.auction_id));
    const transactions = data.txSummaries.filter((t) => t.owner_user_id === targetUserId);
    const txIds = new Set(transactions.map((t) => t.transaction_id));
    const buyerAllocations = data.buyerSummaries.filter((b) => txIds.has(b.transaction_id));
    const tbIds = new Set(buyerAllocations.map((b) => b.transaction_buyer_id));
    const payments = db.payments.filter((p) => tbIds.has(p.transaction_buyer_id));
    const fishermen = db.fishermen.filter((f) => f.owner_user_id === targetUserId);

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
    for (const l of userLogs) {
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

  const buyerBids = db.auction_bids.filter((b) => b.bidder_id === targetUserId);
  const aucMap = new Map(data.globalAuctions.map((a) => [a.id, a]));
  const participatedIds = new Set(buyerBids.map((b) => b.auction_id));

  const activeBids = buyerBids
    .filter((b) => aucMap.get(b.auction_id)?.status === "active")
    .map((b) => {
      const a = aucMap.get(b.auction_id)!;
      return { ...b, fish_name: a.fish_name, boat_name: a.boat_name, ends_at: a.ends_at };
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
  const payments = db.payments.filter((p) => tbIds.has(p.transaction_buyer_id));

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
  for (const l of userLogs) {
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

export function updateDemoManagedUserInDb(
  db: DemoDatabaseState,
  input: UpdateManagedUserInput,
): { db: DemoDatabaseState; user: ManagedUserRecord } {
  const existing = db.profiles.find((p) => p.user_id === input.user_id);
  if (!existing) throw new Error("Target user profile not found");
  const adminProfile = getDemoSuperAdminProfile(db);

  const updatedProfile: FishReoProfile =
    existing.role === "boat"
      ? {
          ...existing,
          display_name: input.display_name.trim(),
          mobile: input.mobile.trim(),
          address: input.address?.trim() || null,
          boat_name: input.boat_name?.trim() || existing.boat_name,
          boat_license_number: input.boat_license_number?.trim() || existing.boat_license_number,
          owner_name: input.owner_name?.trim() || existing.owner_name,
        }
      : {
          ...existing,
          display_name: input.display_name.trim(),
          mobile: input.mobile.trim(),
          address: input.address?.trim() || null,
          buyer_company_name: input.buyer_company_name?.trim() || existing.buyer_company_name,
          buyer_name: input.buyer_name?.trim() || existing.buyer_name,
        };

  let nextDb: DemoDatabaseState = {
    ...db,
    profiles: db.profiles.map((p) => (p.user_id === input.user_id ? updatedProfile : p)),
    auctions: db.auctions.map((a) =>
      a.boat_user_id === input.user_id
        ? {
            ...a,
            boat_name: updatedProfile.boat_name ?? a.boat_name,
            owner_name: updatedProfile.owner_name ?? a.owner_name,
          }
        : a,
    ),
  };

  nextDb = appendDemoAuditLog(nextDb, {
    actor_user_id: adminProfile.user_id,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "user_profile_updated",
    target_user_id: updatedProfile.user_id,
    target_email: updatedProfile.email,
    target_name: updatedProfile.display_name,
    metadata: { role: updatedProfile.role },
  });
  saveDemoDatabase(nextDb);
  return { db: nextDb, user: toManagedUser(updatedProfile) };
}

export function setDemoManagedUserStatusInDb(
  db: DemoDatabaseState,
  targetUserId: string,
  accountStatus: AccountStatus,
): { db: DemoDatabaseState; user: ManagedUserRecord } {
  const existing = db.profiles.find((p) => p.user_id === targetUserId);
  if (!existing) throw new Error("Target user profile not found");
  const adminProfile = getDemoSuperAdminProfile(db);

  const updatedProfile: FishReoProfile = {
    ...existing,
    account_status: accountStatus,
  };

  let nextDb: DemoDatabaseState = {
    ...db,
    profiles: db.profiles.map((p) => (p.user_id === targetUserId ? updatedProfile : p)),
  };
  nextDb = appendDemoAuditLog(nextDb, {
    actor_user_id: adminProfile.user_id,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: accountStatus === "active" ? "user_activated" : "user_deactivated",
    target_user_id: updatedProfile.user_id,
    target_email: updatedProfile.email,
    target_name: updatedProfile.display_name,
    metadata: { account_status: accountStatus, target_role: updatedProfile.role },
  });
  saveDemoDatabase(nextDb);
  return { db: nextDb, user: toManagedUser(updatedProfile) };
}

export function listDemoGlobalAuctions(
  db: DemoDatabaseState,
  query: ListGlobalAuctionsQuery,
): PaginatedResult<GlobalAuctionRow> {
  const data = buildGlobalData(db);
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

export function getDemoGlobalAuctionDetail(
  db: DemoDatabaseState,
  auctionId: string,
): GlobalAuctionDetailPayload {
  const data = buildGlobalData(db);
  const auction = data.globalAuctions.find((a) => a.id === auctionId);
  if (!auction) throw new Error("Auction not found");

  const bids = [...(data.bidsByAuction.get(auctionId) ?? [])].sort(
    (a, b) =>
      b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  const pricing = getAuctionPricingSummary(auction, bids);
  const lotPayments = (db.auction_payments ?? []).filter((p) => p.auction_id === auctionId);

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
      description: `Est. lot value ${formatCurrency(b.amount * pricing.effectiveKg)} · Bid ID ${b.id}`,
      timestamp: b.created_at,
    })),
  ];

  const activity = activityList.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
  return { auction, bids, payments: lotPayments, activity };
}

export function listDemoGlobalTransactions(
  db: DemoDatabaseState,
  query: ListGlobalTransactionsQuery,
): PaginatedResult<GlobalTransactionRow> {
  const data = buildGlobalData(db);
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

  const nowMs = Date.now();
  if (query.period && query.period !== "all" && query.period !== "custom") {
    const days =
      query.period === "daily"
        ? 1
        : query.period === "weekly"
          ? 7
          : query.period === "monthly"
            ? 30
            : 365;
    const cutoff = nowMs - days * 86_400_000;
    rows = rows.filter((t) => new Date(t.created_at).getTime() >= cutoff);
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

export function getDemoGlobalTransactionDetail(
  db: DemoDatabaseState,
  transactionId: string,
): GlobalTransactionDetailPayload {
  const data = buildGlobalData(db);
  const transaction = data.txSummaries.find((t) => t.transaction_id === transactionId);
  if (!transaction) throw new Error("Transaction not found");

  const buyers = data.buyerSummaries.filter((b) => b.transaction_id === transactionId);
  const tbIds = new Set(buyers.map((b) => b.transaction_buyer_id));
  const payments = db.payments.filter((p) => tbIds.has(p.transaction_buyer_id));
  const fishermen = db.fishermen.filter((f) => f.transaction_id === transactionId);

  return { transaction, buyers, payments, fishermen };
}

export function listDemoGlobalPayments(
  db: DemoDatabaseState,
  query: {
    mode?: "all" | PaymentMode | undefined;
    status?: "all" | PaymentStatus | undefined;
    search?: string | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  },
): {
  payments: PaginatedResult<GlobalPaymentRow>;
  outstandingAllocations: TransactionBuyerSummary[];
  totals: { totalCollected: number; totalOutstanding: number; totalBilled: number };
} {
  const data = buildGlobalData(db);
  const tbMap = new Map(data.buyerSummaries.map((b) => [b.transaction_buyer_id, b]));
  let rows: GlobalPaymentRow[] = db.payments.map((p) => {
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

export function getDemoSuperAdminReports(
  db: DemoDatabaseState,
  query: { dateFrom?: string | undefined; dateTo?: string | undefined },
): SuperAdminReportsPayload {
  const data = buildGlobalData(db);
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
  const payments = db.payments.filter((p) => inRange(p.created_at));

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
                ? getAuctionPricingSummary(a, db.auction_bids).displayTotal
                : 0),
            0,
          )
          .toFixed(2),
      ),
    };
  });

  const buyerAuctionReport = buyerUsers.map((buyer) => {
    const bidsInRange = db.auction_bids.filter(
      (b) => b.bidder_id === buyer.user_id && inRange(b.created_at),
    );
    const aucIds = new Set(bidsInRange.map((b) => b.auction_id));
    const won = auctions.filter(
      (a) => a.status === "completed" && a.winner_user_id === buyer.user_id,
    );
    return {
      buyer_user_id: buyer.user_id,
      buyer_company_name: buyer.buyer_company_name ?? buyer.display_name,
      buyer_name: buyer.buyer_name ?? buyer.display_name,
      bids_placed: bidsInRange.length,
      auctions_participated: aucIds.size,
      auctions_won: won.length,
      total_won_value: Number(
        won
          .reduce((s, a) => s + getAuctionPricingSummary(a, db.auction_bids).displayTotal, 0)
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
      const lotTotal = getAuctionPricingSummary(a, db.auction_bids).displayTotal;
      const lotPaid = (db.auction_payments ?? [])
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

export function listDemoAuditLogs(
  db: DemoDatabaseState,
  query: {
    action?: string | undefined;
    search?: string | undefined;
    page?: number | undefined;
    pageSize?: number | undefined;
  },
): {
  logs: PaginatedResult<AuditLogRecord>;
  impersonationSessions: DemoImpersonationSessionRow[];
} {
  let rows: AuditLogRecord[] = (db.audit_logs ?? []).map((l) => ({ ...l }));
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
    impersonationSessions: db.impersonation_sessions ?? [],
  };
}

export function saveDemoSuperAdminSettingsInDb(
  db: DemoDatabaseState,
  settings: SuperAdminSettingsPayload,
): { db: DemoDatabaseState; settings: SuperAdminSettingsPayload } {
  const adminProfile = getDemoSuperAdminProfile(db);
  let nextDb: DemoDatabaseState = {
    ...db,
    super_admin_settings: { ...settings },
  };
  nextDb = appendDemoAuditLog(nextDb, {
    actor_user_id: adminProfile.user_id,
    actor_email: adminProfile.email,
    actor_role: "super_admin",
    action: "settings_updated",
    target_user_id: null,
    target_email: null,
    target_name: "Platform Settings",
    metadata: { ...settings },
  });
  saveDemoDatabase(nextDb);
  return { db: nextDb, settings: { ...settings } };
}

export function updateDemoSuperAdminProfileInDb(
  db: DemoDatabaseState,
  input: { display_name: string; mobile: string; address?: string | undefined },
): { db: DemoDatabaseState; profile: DemoSuperAdminProfile } {
  const existing = getDemoSuperAdminProfile(db);
  const updated: DemoSuperAdminProfile = {
    ...existing,
    display_name: input.display_name.trim(),
    mobile: input.mobile.trim(),
    address: input.address?.trim() || null,
  };
  let nextDb: DemoDatabaseState = {
    ...db,
    super_admin_profile: updated,
  };
  nextDb = appendDemoAuditLog(nextDb, {
    actor_user_id: updated.user_id,
    actor_email: updated.email,
    actor_role: "super_admin",
    action: "super_admin_profile_updated",
    target_user_id: updated.user_id,
    target_email: updated.email,
    target_name: updated.display_name,
    metadata: { display_name: updated.display_name },
  });
  saveDemoDatabase(nextDb);
  return { db: nextDb, profile: updated };
}
