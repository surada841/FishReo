import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Fish, Gavel, History, ReceiptText, Search, Wallet } from "lucide-react";
import { AuctionStatusBadge, PaymentStatusBadge } from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFishReo } from "@/context/FishReoContext";
import {
  formatCurrency,
  formatDateTime,
  formatKg,
  formatPaymentMode,
  getAuctionPricingSummary,
} from "@/lib/fishreo-types";
import {
  buildAuctionPaymentReceipt,
  buildAuctionSettlementReceipt,
  buildDirectSaleAllocationReceipt,
  buildDirectSalePaymentReceipt,
  buildDirectTransactionSummaryReceipt,
} from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/history")({
  head: () => ({
    meta: [{ title: "History — FishReo" }],
  }),
  component: HistoryPage,
});

interface TimelineItem {
  id: string;
  category: "auction" | "sale" | "payment";
  timestamp: string;
  title: string;
  subtitle: string;
  amount: number;
  weightKg?: number | undefined;
  badge: React.ReactNode;
  linkTo?: { to: "/auctions/$auctionId"; params: { auctionId: string } } | undefined;
  receipt?: PrintableReceiptData | undefined;
}

function HistoryPage() {
  const {
    currentUser,
    auctions,
    bids,
    transactionSummaries,
    transactionBuyerSummaries,
    payments,
    auctionPayments,
  } = useFishReo();

  const [category, setCategory] = useState<"all" | "auction" | "sale" | "payment">("all");
  const [query, setQuery] = useState("");
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  const isBoat = currentUser?.role === "boat";

  const items = useMemo<TimelineItem[]>(() => {
    if (!currentUser) return [];
    const list: TimelineItem[] = [];
    const auctionMap = new Map(auctions.map((a) => [a.id, a]));

    // Auctions (Boat: own auctions; Buyer: participated or won auctions)
    for (const a of auctions) {
      const participated = bids.some(
        (b) => b.auction_id === a.id && b.bidder_id === currentUser.user_id,
      );
      if (isBoat && a.boat_user_id !== currentUser.user_id) continue;
      if (!isBoat && !participated && a.winner_user_id !== currentUser.user_id) continue;

      const myTopBid = bids
        .filter((b) => b.auction_id === a.id && b.bidder_id === currentUser.user_id)
        .reduce((max, b) => Math.max(max, b.amount), 0);
      const pricing = getAuctionPricingSummary(a, bids);
      const weightNote = pricing.isFinalized
        ? `Real ${formatKg(pricing.effectiveKg)}`
        : pricing.proposedKg !== null
          ? `Pending ${formatKg(pricing.proposedKg)}`
          : `Exp ${formatKg(pricing.expectedKg)}`;
      const wonAmount =
        a.winner_user_id === currentUser.user_id || !myTopBid
          ? pricing.displayTotal
          : Number((myTopBid * pricing.effectiveKg).toFixed(2));

      list.push({
        id: `auc-${a.id}`,
        category: "auction",
        timestamp: a.created_at,
        title: `${a.fish_name} (${a.auction_name ?? "Auction"})`,
        subtitle: isBoat
          ? `${a.boat_name} · ${formatCurrency(pricing.ratePerKg)}/kg · ${weightNote} · ${
              a.winner_name ? `Won by ${a.winner_name}` : "No winner recorded"
            }`
          : `${a.boat_name} · ${
              a.winner_user_id === currentUser.user_id
                ? `Won @ ${formatCurrency(pricing.ratePerKg)}/kg (${weightNote})`
                : `Your bid ${formatCurrency(myTopBid)}/kg`
            }`,
        amount: wonAmount,
        weightKg: pricing.effectiveKg,
        badge: <AuctionStatusBadge status={a.status} endsAt={a.ends_at} />,
        linkTo: { to: "/auctions/$auctionId", params: { auctionId: a.id } },
        receipt:
          a.status === "completed" && a.winner_user_id
            ? buildAuctionSettlementReceipt(a, auctionPayments, bids)
            : undefined,
      });
    }

    // Direct sales / purchases
    if (isBoat) {
      for (const tx of transactionSummaries) {
        const txBuyers = transactionBuyerSummaries.filter(
          (tb) => tb.transaction_id === tx.transaction_id,
        );
        list.push({
          id: `sale-${tx.transaction_id}`,
          category: "sale",
          timestamp: tx.created_at,
          title: `${tx.transaction_name} · ${tx.fish_name}`,
          subtitle: `Direct split · ${formatKg(tx.sold_kg)} sold of ${formatKg(tx.total_kg)}`,
          amount: tx.total_amount,
          weightKg: tx.sold_kg,
          badge: <PaymentStatusBadge status={tx.payment_status} />,
          receipt: buildDirectTransactionSummaryReceipt(tx, txBuyers, payments),
        });
      }
    } else {
      for (const tb of transactionBuyerSummaries) {
        list.push({
          id: `buy-${tb.transaction_buyer_id}`,
          category: "sale",
          timestamp: tb.created_at,
          title: `${tb.transaction_name} · ${tb.fish_name}`,
          subtitle: `Purchased from ${tb.owner_boat_name} @ ${formatCurrency(tb.price_per_kg)}/kg`,
          amount: tb.total_amount,
          weightKg: tb.purchased_kg,
          badge: <PaymentStatusBadge status={tb.payment_status} />,
          receipt: buildDirectSaleAllocationReceipt(tb, payments),
        });
      }
    }

    // Payments (Direct Sales + Auction Settlements)
    const buyerMap = new Map(transactionBuyerSummaries.map((tb) => [tb.transaction_buyer_id, tb]));
    for (const p of payments) {
      const parent = buyerMap.get(p.transaction_buyer_id);
      list.push({
        id: `pay-${p.id}`,
        category: "payment",
        timestamp: p.created_at,
        title: `${formatPaymentMode(p.payment_mode)} Settlement${p.reference_number ? ` · ${p.reference_number}` : ""}`,
        subtitle: parent
          ? `${isBoat ? parent.buyer_company_name : parent.owner_boat_name} — ${parent.fish_name}`
          : "Payment receipt",
        amount: p.amount,
        badge: <Badge variant="secondary">{formatPaymentMode(p.payment_mode)}</Badge>,
        receipt: parent ? buildDirectSalePaymentReceipt(p, parent) : undefined,
      });
    }

    for (const ap of auctionPayments) {
      const auc = auctionMap.get(ap.auction_id);
      if (!auc) continue;
      if (isBoat && auc.boat_user_id !== currentUser.user_id) continue;
      if (!isBoat && auc.winner_user_id !== currentUser.user_id) continue;
      list.push({
        id: `apay-${ap.id}`,
        category: "payment",
        timestamp: ap.created_at,
        title: `Auction ${formatPaymentMode(ap.payment_mode)} Settlement${
          ap.reference_number ? ` · ${ap.reference_number}` : ""
        }`,
        subtitle: `${isBoat ? (auc.winner_name ?? "Buyer") : auc.boat_name} — ${auc.fish_name}`,
        amount: ap.amount,
        badge: <Badge variant="secondary">{formatPaymentMode(ap.payment_mode)}</Badge>,
        linkTo: { to: "/auctions/$auctionId", params: { auctionId: auc.id } },
        receipt: buildAuctionPaymentReceipt(ap, auc, auctionPayments),
      });
    }

    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [
    auctionPayments,
    auctions,
    bids,
    currentUser,
    isBoat,
    payments,
    transactionBuyerSummaries,
    transactionSummaries,
  ]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        if (!`${item.title} ${item.subtitle}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [category, items, query]);

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          {isBoat ? "Sales & Settlement History" : "Purchase & Bid History"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Complete chronological audit log across auctions, direct catch allocations, and payment
          receipts.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={category}
          onValueChange={(v) => setCategory(v as "all" | "auction" | "sale" | "payment")}
        >
          <TabsList className="flex flex-wrap h-auto w-full sm:w-auto">
            <TabsTrigger value="all">All ({items.length})</TabsTrigger>
            <TabsTrigger value="auction">
              Auctions ({items.filter((i) => i.category === "auction").length})
            </TabsTrigger>
            <TabsTrigger value="sale">
              {isBoat ? "Direct Sales" : "Direct Buys"} (
              {items.filter((i) => i.category === "sale").length})
            </TabsTrigger>
            <TabsTrigger value="payment">
              Payments ({items.filter((i) => i.category === "payment").length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search history…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Timeline ({filtered.length})</CardTitle>
          <CardDescription>Newest harbour events appear first.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {filtered.map((item) => {
            const Icon =
              item.category === "auction" ? Gavel : item.category === "sale" ? Fish : Wallet;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-sm">{item.title}</p>
                      {item.badge}
                    </div>
                    <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(item.timestamp)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-base font-bold">{formatCurrency(item.amount)}</p>
                    {item.weightKg !== undefined && (
                      <p className="text-xs text-muted-foreground">{formatKg(item.weightKg)}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.receipt && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveReceipt(item.receipt!)}
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Receipt
                      </Button>
                    )}
                    {item.linkTo && (
                      <Button size="sm" variant="outline" asChild>
                        <Link to={item.linkTo.to} params={item.linkTo.params}>
                          Inspect
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {filtered.length === 0 && (
            <div className="py-10 text-center text-muted-foreground">
              <History className="mx-auto mb-2 h-8 w-8 opacity-50" />
              <p className="text-sm">No historical events match this filter.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <FishReoReceiptDialog
        receipt={activeReceipt}
        open={Boolean(activeReceipt)}
        onOpenChange={(open) => !open && setActiveReceipt(null)}
      />
    </div>
  );
}
