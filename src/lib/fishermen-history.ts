import {
  getAuctionPricingSummary,
  type AuctionRecord,
  type FishermanRecord,
  type TransactionSummary,
} from "./fishreo-types";

export interface UniqueFishermanOption {
  key: string;
  name: string;
  mobile: string;
  address: string | null;
}

export interface FishermanHistoryActivity {
  record: FishermanRecord;
  sourceType: "auction" | "transaction" | "roster";
  lotTitle: string;
  species: string | null;
  lotStatus: string;
  lotValue: number | null;
  lotTimestamp: string;
  auction: AuctionRecord | null;
  transaction: TransactionSummary | null;
}

export interface FishermanProfileSummary {
  key: string;
  name: string;
  mobile: string;
  address: string | null;
  records: FishermanRecord[];
  activities: FishermanHistoryActivity[];
  auctionCount: number;
  transactionCount: number;
  rosterCount: number;
  totalKgContributed: number;
  lastActivityAt: string;
}

/**
 * Normalizes a fisherman's identity across vessel roster entries, auctions, and direct sales.
 * Matches primarily by stripped phone digits (>= 7 digits), falling back to normalized name.
 */
export function normalizeFishermanIdentityKey(name: string, mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length >= 10) {
    return `tel:${digits.slice(-10)}`;
  }
  if (digits.length >= 7) {
    return `tel:${digits}`;
  }
  return `name:${name.trim().toLowerCase()}`;
}

/**
 * Returns unique fishermen from a vessel's crew records for quick autofill when attaching crew.
 */
export function buildUniqueFishermanRoster(fishermen: FishermanRecord[]): UniqueFishermanOption[] {
  const map = new Map<string, UniqueFishermanOption>();
  for (const row of fishermen) {
    const key = normalizeFishermanIdentityKey(row.name, row.mobile);
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: row.name,
        mobile: row.mobile,
        address: row.address,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Aggregates complete per-fisherman catch history across auctions, direct sales, and vessel roster.
 */
export function buildFishermanHistories(
  fishermen: FishermanRecord[],
  auctions: AuctionRecord[],
  transactionSummaries: TransactionSummary[],
): FishermanProfileSummary[] {
  const auctionMap = new Map(auctions.map((a) => [a.id, a]));
  const txMap = new Map(transactionSummaries.map((t) => [t.transaction_id, t]));
  const grouped = new Map<string, FishermanRecord[]>();

  for (const row of fishermen) {
    const key = normalizeFishermanIdentityKey(row.name, row.mobile);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }

  const summaries: FishermanProfileSummary[] = [];

  for (const [key, groupRows] of grouped.entries()) {
    const sortedRows = [...groupRows].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const primary = sortedRows[0]!;
    const address = sortedRows.find((r) => Boolean(r.address))?.address ?? null;

    let auctionCount = 0;
    let transactionCount = 0;
    let rosterCount = 0;
    let totalKgContributed = 0;

    const activities: FishermanHistoryActivity[] = sortedRows.map((record) => {
      totalKgContributed = Number((totalKgContributed + (record.kg_contributed ?? 0)).toFixed(2));

      if (record.auction_id) {
        auctionCount += 1;
        const auction = auctionMap.get(record.auction_id) ?? null;
        return {
          record,
          sourceType: "auction",
          lotTitle: auction
            ? `${auction.fish_name}${auction.auction_name ? ` (${auction.auction_name})` : ""}`
            : "Linked Auction Lot",
          species: auction?.fish_name ?? null,
          lotStatus: auction
            ? auction.status === "completed"
              ? auction.winner_name
                ? `Completed · Winner: ${auction.winner_name}`
                : "Completed (No Bids)"
              : auction.status.toUpperCase()
            : "Auction",
          lotValue: auction ? getAuctionPricingSummary(auction).displayTotal : null,
          lotTimestamp: auction?.created_at ?? record.created_at,
          auction,
          transaction: null,
        };
      }

      if (record.transaction_id) {
        transactionCount += 1;
        const tx = txMap.get(record.transaction_id) ?? null;
        return {
          record,
          sourceType: "transaction",
          lotTitle: tx ? tx.transaction_name : "Linked Direct Sale",
          species: tx?.fish_name ?? null,
          lotStatus: tx ? `Direct Sale · ${tx.payment_status.replaceAll("_", " ")}` : "Direct Sale",
          lotValue: tx ? tx.total_amount : null,
          lotTimestamp: tx?.created_at ?? record.created_at,
          auction: null,
          transaction: tx,
        };
      }

      rosterCount += 1;
      return {
        record,
        sourceType: "roster",
        lotTitle: "Vessel Crew Roster",
        species: record.catch_details,
        lotStatus: "Registered Crew",
        lotValue: null,
        lotTimestamp: record.created_at,
        auction: null,
        transaction: null,
      };
    });

    activities.sort(
      (a, b) => new Date(b.lotTimestamp).getTime() - new Date(a.lotTimestamp).getTime(),
    );

    summaries.push({
      key,
      name: primary.name,
      mobile: primary.mobile,
      address,
      records: sortedRows,
      activities,
      auctionCount,
      transactionCount,
      rosterCount,
      totalKgContributed,
      lastActivityAt: activities[0]?.lotTimestamp ?? primary.created_at,
    });
  }

  return summaries.sort(
    (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime(),
  );
}

/**
 * Finds the matching FishermanProfileSummary for a URL query string (mobile digits, name, or id).
 */
export function findFishermanProfileByQuery(
  profiles: FishermanProfileSummary[],
  query: string | undefined,
): FishermanProfileSummary | null {
  if (!query?.trim()) return null;
  const trimmed = query.trim();
  const normalizedDigits = trimmed.replace(/\D/g, "");
  const lower = trimmed.toLowerCase();

  return (
    profiles.find((p) => {
      if (p.records.some((r) => r.id === trimmed)) return true;
      if (p.key === `tel:${normalizedDigits.slice(-10)}` && normalizedDigits.length >= 7) {
        return true;
      }
      if (p.mobile.toLowerCase() === lower || p.name.toLowerCase() === lower) return true;
      return false;
    }) ?? null
  );
}
