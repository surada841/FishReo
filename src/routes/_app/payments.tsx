import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, CreditCard, Gavel, ReceiptText, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import { PaymentStatusBadge } from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useFishReo } from "@/context/FishReoContext";
import {
  formatCurrency,
  formatDateTime,
  formatKg,
  formatPaymentMode,
  getAuctionPricingSummary,
  recordPaymentSchema,
  type AuctionRecord,
  type PaymentMode,
  type TransactionBuyerSummary,
} from "@/lib/fishreo-types";
import {
  buildAuctionPaymentReceipt,
  buildAuctionSettlementReceipt,
  buildDirectSaleAllocationReceipt,
  buildDirectSalePaymentReceipt,
} from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/payments")({
  head: () => ({
    meta: [{ title: "Payments & Settlements — FishReo" }],
  }),
  component: PaymentsPage,
});

function PaymentsPage() {
  const {
    currentUser,
    auctions,
    bids,
    transactionBuyerSummaries,
    payments,
    auctionPayments,
    recordPayment,
    recordAuctionPayment,
  } = useFishReo();

  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "paid">("all");
  const [query, setQuery] = useState("");
  const [selectedBuyer, setSelectedBuyer] = useState<TransactionBuyerSummary | null>(null);
  const [selectedAuction, setSelectedAuction] = useState<{
    auction: AuctionRecord;
    billed: number;
    paid: number;
    due: number;
  } | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PaymentMode>("upi");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isBoat = currentUser?.role === "boat";

  const auctionMap = useMemo(() => new Map(auctions.map((a) => [a.id, a])), [auctions]);

  const wonAuctionRows = useMemo(() => {
    if (!currentUser) return [];
    return auctions
      .filter((a) => {
        if (a.status !== "completed" || !a.winner_user_id) return false;
        return isBoat
          ? a.boat_user_id === currentUser.user_id
          : a.winner_user_id === currentUser.user_id;
      })
      .map((auction) => {
        const pricing = getAuctionPricingSummary(auction, bids);
        const lotPayments = auctionPayments.filter((p) => p.auction_id === auction.id);
        const paid = Number(lotPayments.reduce((s, p) => s + p.amount, 0).toFixed(2));
        const billed = pricing.displayTotal;
        const due = Number(Math.max(billed - paid, 0).toFixed(2));
        const isPaid = pricing.isFinalized && due <= 0;
        return { auction, pricing, paid, billed, due, isPaid };
      })
      .filter((row) => {
        if (statusFilter === "open" && row.isPaid) return false;
        if (statusFilter === "paid" && !row.isPaid) return false;
        if (query.trim()) {
          const q = query.trim().toLowerCase();
          const hay = `${row.auction.fish_name} ${row.auction.auction_name ?? ""} ${
            row.auction.boat_name
          } ${row.auction.winner_name ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [auctionPayments, auctions, bids, currentUser, isBoat, query, statusFilter]);

  const buyerSummaryMap = useMemo(
    () => new Map(transactionBuyerSummaries.map((tb) => [tb.transaction_buyer_id, tb])),
    [transactionBuyerSummaries],
  );

  const combinedReceipts = useMemo(() => {
    const directEntries = payments.map((p) => {
      const parent = buyerSummaryMap.get(p.transaction_buyer_id);
      return {
        key: `dir-${p.id}`,
        created_at: p.created_at,
        sourceType: "Direct Sale" as const,
        partyTitle: isBoat
          ? (parent?.buyer_company_name ?? "Buyer")
          : (parent?.owner_boat_name ?? "Harbour Boat"),
        lotSubtitle: parent?.fish_name ?? "Direct Lot",
        payment_mode: p.payment_mode,
        reference_number: p.reference_number,
        amount: p.amount,
        notes: p.notes,
        receipt: parent ? buildDirectSalePaymentReceipt(p, parent) : null,
      };
    });

    const auctionEntries = auctionPayments
      .filter((ap) => {
        const auc = auctionMap.get(ap.auction_id);
        if (!auc || !currentUser) return false;
        return isBoat
          ? auc.boat_user_id === currentUser.user_id
          : auc.winner_user_id === currentUser.user_id;
      })
      .map((ap) => {
        const auc = auctionMap.get(ap.auction_id);
        return {
          key: `auc-${ap.id}`,
          created_at: ap.created_at,
          sourceType: "Auction Lot" as const,
          partyTitle: isBoat
            ? (auc?.winner_name ?? "Winning Buyer")
            : (auc?.boat_name ?? "Harbour Vessel"),
          lotSubtitle: auc ? `${auc.fish_name} · ${auc.auction_name ?? "Auction"}` : "Auction Lot",
          payment_mode: ap.payment_mode,
          reference_number: ap.reference_number,
          amount: ap.amount,
          notes: ap.notes,
          receipt: auc ? buildAuctionPaymentReceipt(ap, auc, auctionPayments) : null,
        };
      });

    return [...auctionEntries, ...directEntries].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }, [auctionMap, auctionPayments, buyerSummaryMap, currentUser, isBoat, payments]);

  const filteredBalances = useMemo(() => {
    return transactionBuyerSummaries.filter((tb) => {
      if (statusFilter === "open" && tb.payment_status === "fully_paid") return false;
      if (statusFilter === "paid" && tb.payment_status !== "fully_paid") return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay =
          `${tb.buyer_company_name} ${tb.buyer_name} ${tb.transaction_name} ${tb.fish_name} ${tb.owner_boat_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [query, statusFilter, transactionBuyerSummaries]);

  if (!currentUser) return null;

  const finalizedAuctions = auctions.filter((a) => {
    if (a.status !== "completed" || !a.winner_user_id) return false;
    const owned = isBoat
      ? a.boat_user_id === currentUser.user_id
      : a.winner_user_id === currentUser.user_id;
    return owned && getAuctionPricingSummary(a, bids).isFinalized;
  });
  const auctionBilled = finalizedAuctions.reduce(
    (sum, a) => sum + getAuctionPricingSummary(a, bids).displayTotal,
    0,
  );
  const finalizedAuctionIds = new Set(finalizedAuctions.map((a) => a.id));
  const auctionPaid = auctionPayments
    .filter((p) => finalizedAuctionIds.has(p.auction_id))
    .reduce((sum, p) => sum + p.amount, 0);
  const auctionOutstanding = Math.max(auctionBilled - auctionPaid, 0);

  const totalBilled =
    transactionBuyerSummaries.reduce((sum, tb) => sum + tb.total_amount, 0) + auctionBilled;
  const totalPaid =
    transactionBuyerSummaries.reduce((sum, tb) => sum + tb.total_paid, 0) + auctionPaid;
  const totalOutstanding =
    transactionBuyerSummaries.reduce((sum, tb) => sum + tb.outstanding_amount, 0) +
    auctionOutstanding;
  const collectionPct = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;

  const openPaymentModal = (tb: TransactionBuyerSummary) => {
    setSelectedAuction(null);
    setSelectedBuyer(tb);
    setAmount(String(tb.outstanding_amount));
    setMode("upi");
    setReference("");
    setNotes("");
  };

  const openAuctionPaymentModal = (row: {
    auction: AuctionRecord;
    billed: number;
    paid: number;
    due: number;
  }) => {
    setSelectedBuyer(null);
    setSelectedAuction(row);
    setAmount(String(row.due));
    setMode("upi");
    setReference("");
    setNotes("");
  };

  const handleRecordAuctionPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAuction) return;

    const parsed = recordPaymentSchema.safeParse({
      amount,
      payment_mode: mode,
      reference_number: reference || undefined,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check payment input");
      return;
    }
    if (Number(parsed.data.amount.toFixed(2)) > Number(selectedAuction.due.toFixed(2))) {
      toast.error(`Amount cannot exceed balance due (${formatCurrency(selectedAuction.due)})`);
      return;
    }

    setSubmitting(true);
    try {
      await recordAuctionPayment({
        auction_id: selectedAuction.auction.id,
        amount: parsed.data.amount,
        payment_mode: parsed.data.payment_mode,
        reference_number: parsed.data.reference_number,
        notes: parsed.data.notes,
      });
      toast.success(
        `Recorded ${formatCurrency(parsed.data.amount)} via ${formatPaymentMode(parsed.data.payment_mode)}`,
      );
      setSelectedAuction(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record auction payment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuyer) return;

    const parsed = recordPaymentSchema.safeParse({
      amount,
      payment_mode: mode,
      reference_number: reference || undefined,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check payment input");
      return;
    }
    if (
      Number(parsed.data.amount.toFixed(2)) > Number(selectedBuyer.outstanding_amount.toFixed(2))
    ) {
      toast.error(
        `Amount cannot exceed outstanding balance (${formatCurrency(selectedBuyer.outstanding_amount)})`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await recordPayment({
        transaction_buyer_id: selectedBuyer.transaction_buyer_id,
        amount: parsed.data.amount,
        payment_mode: parsed.data.payment_mode,
        reference_number: parsed.data.reference_number,
        notes: parsed.data.notes,
      });
      toast.success(
        `Recorded ${formatCurrency(parsed.data.amount)} via ${formatPaymentMode(parsed.data.payment_mode)}`,
      );
      setSelectedBuyer(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record payment");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          {isBoat ? "Buyer Receivables & Payments" : "Invoices & Payment Receipts"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isBoat
            ? "Record cash, UPI, or bank transfers against buyer catch allocations with automatic balance checks."
            : "Review your supplier invoice totals, paid receipts, and outstanding balances."}
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{isBoat ? "Total Billed" : "Total Purchases"}</CardDescription>
            <CardTitle className="font-mono text-2xl">{formatCurrency(totalBilled)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{isBoat ? "Total Collected" : "Total Paid"}</CardDescription>
            <CardTitle className="font-mono text-2xl text-emerald-700 dark:text-emerald-400">
              {formatCurrency(totalPaid)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {isBoat ? "Outstanding Receivable" : "Balance Payable"}
            </CardDescription>
            <CardTitle className="font-mono text-2xl text-amber-700 dark:text-amber-400">
              {formatCurrency(totalOutstanding)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Settlement Rate</CardDescription>
            <CardTitle className="text-2xl">{collectionPct}%</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as "all" | "open" | "paid")}
        >
          <TabsList className="flex flex-wrap h-auto w-full sm:w-auto">
            <TabsTrigger value="all">All ({transactionBuyerSummaries.length})</TabsTrigger>
            <TabsTrigger value="open">
              Open Dues (
              {transactionBuyerSummaries.filter((tb) => tb.payment_status !== "fully_paid").length})
            </TabsTrigger>
            <TabsTrigger value="paid">
              Settled (
              {transactionBuyerSummaries.filter((tb) => tb.payment_status === "fully_paid").length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search buyer, boat, species…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {/* Allocation Balances Table */}
      <Card>
        <CardHeader>
          <CardTitle>Allocation Ledger</CardTitle>
          <CardDescription>
            {isBoat
              ? "Click Record Payment on any unpaid or partially paid allocation."
              : "Direct harbour purchases grouped per landing lot."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isBoat ? "Buyer" : "Boat / Lot"}</TableHead>
                <TableHead>Catch Lot</TableHead>
                <TableHead>Weight</TableHead>
                <TableHead>Billed</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBalances.map((tb) => (
                <TableRow key={tb.transaction_buyer_id}>
                  <TableCell>
                    {isBoat ? (
                      <>
                        <p className="font-medium">{tb.buyer_company_name}</p>
                        <p className="text-xs text-muted-foreground">{tb.buyer_name}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-medium">{tb.owner_boat_name}</p>
                        <p className="text-xs text-muted-foreground">{tb.transaction_name}</p>
                      </>
                    )}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{tb.fish_name}</p>
                    <p className="text-xs text-muted-foreground">{tb.transaction_name}</p>
                  </TableCell>
                  <TableCell>{formatKg(tb.purchased_kg)}</TableCell>
                  <TableCell className="font-mono">{formatCurrency(tb.total_amount)}</TableCell>
                  <TableCell className="font-mono">{formatCurrency(tb.total_paid)}</TableCell>
                  <TableCell className="font-mono font-semibold">
                    {formatCurrency(tb.outstanding_amount)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={tb.payment_status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setActiveReceipt(buildDirectSaleAllocationReceipt(tb, payments))
                        }
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Receipt
                      </Button>
                      {isBoat &&
                        (tb.outstanding_amount > 0 ? (
                          <Button size="sm" onClick={() => openPaymentModal(tb)}>
                            <CreditCard className="h-3.5 w-3.5" />
                            Record Payment
                          </Button>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 text-emerald-700 dark:text-emerald-400"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Settled
                          </Badge>
                        ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filteredBalances.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No matching payment balances found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Auction Settlements (Real Weighed KG × Winning Rate/kg) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-primary" />
            Won Auction Settlements ({wonAuctionRows.length})
          </CardTitle>
          <CardDescription>
            Final auction prices calculate automatically once weighed Real KG is accepted by the
            boater.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isBoat ? "Winning Buyer" : "Boat / Lot"}</TableHead>
                <TableHead>Species & Weight</TableHead>
                <TableHead>Rate / kg</TableHead>
                <TableHead>Auction Total</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Weighment</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {wonAuctionRows.map((row) => {
                const { auction, pricing, paid, billed, due } = row;
                return (
                  <TableRow key={auction.id}>
                    <TableCell>
                      <p className="font-medium">
                        {isBoat ? (auction.winner_name ?? "Buyer") : auction.boat_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {auction.auction_name ?? auction.fish_name}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{auction.fish_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {pricing.actualKg !== null
                          ? `Real ${formatKg(pricing.actualKg)} (Exp ${formatKg(pricing.expectedKg)})`
                          : pricing.proposedKg !== null
                            ? `Pending ${formatKg(pricing.proposedKg)} (Exp ${formatKg(pricing.expectedKg)})`
                            : `Exp ${formatKg(pricing.expectedKg)}`}
                      </p>
                    </TableCell>
                    <TableCell className="font-mono">
                      {formatCurrency(pricing.ratePerKg)}/kg
                    </TableCell>
                    <TableCell className="font-mono font-semibold">
                      {formatCurrency(billed)}
                      {!pricing.isFinalized && (
                        <span className="block text-[10px] font-normal text-muted-foreground">
                          Est.
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono">{formatCurrency(paid)}</TableCell>
                    <TableCell className="font-mono font-semibold">{formatCurrency(due)}</TableCell>
                    <TableCell>
                      {pricing.isFinalized ? (
                        due <= 0 ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          >
                            Settled
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Finalized · Open Due</Badge>
                        )
                      ) : (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        >
                          {pricing.weightStatus === "pending_boat_approval"
                            ? "Pending Boat Approval"
                            : "Awaiting Weighment"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setActiveReceipt(
                              buildAuctionSettlementReceipt(auction, auctionPayments, bids),
                            )
                          }
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Lot Receipt
                        </Button>
                        {isBoat && pricing.isFinalized && due > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => openAuctionPaymentModal({ auction, billed, paid, due })}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Collect
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {wonAuctionRows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No won auction lots match your filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Payment Receipts Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            Payment Receipts ({combinedReceipts.length})
          </CardTitle>
          <CardDescription>
            Verified incoming and outgoing settlement entries across direct sales and auctions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>{isBoat ? "Buyer" : "Boat / Lot"}</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead className="text-right">Receipt</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {combinedReceipts.map((entry) => (
                <TableRow key={entry.key}>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(entry.created_at)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{entry.sourceType}</Badge>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{entry.partyTitle}</p>
                    <p className="text-xs text-muted-foreground">{entry.lotSubtitle}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{formatPaymentMode(entry.payment_mode)}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {entry.reference_number ?? "—"}
                  </TableCell>
                  <TableCell className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(entry.amount)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {entry.notes ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {entry.receipt && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveReceipt(entry.receipt)}
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Receipt
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {combinedReceipts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No payment receipts logged yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Record Payment Modal */}
      <Dialog
        open={Boolean(selectedBuyer)}
        onOpenChange={(open) => !open && setSelectedBuyer(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Buyer Payment</DialogTitle>
            <DialogDescription>
              {selectedBuyer?.buyer_company_name} · {selectedBuyer?.transaction_name}
            </DialogDescription>
          </DialogHeader>

          {selectedBuyer && (
            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Total Billed</p>
                  <p className="font-mono font-semibold">
                    {formatCurrency(selectedBuyer.total_amount)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Paid</p>
                  <p className="font-mono font-semibold">
                    {formatCurrency(selectedBuyer.total_paid)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Remaining</p>
                  <p className="font-mono font-bold text-amber-700 dark:text-amber-400">
                    {formatCurrency(selectedBuyer.outstanding_amount)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pay-amount">Payment Amount (₹) *</Label>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() =>
                        setAmount(String(Math.round(selectedBuyer.outstanding_amount / 2)))
                      }
                    >
                      50%
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setAmount(String(selectedBuyer.outstanding_amount))}
                    >
                      Full
                    </Button>
                  </div>
                </div>
                <Input
                  id="pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  max={selectedBuyer.outstanding_amount}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="font-mono font-semibold"
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Payment Mode *</Label>
                  <Select value={mode} onValueChange={(v) => setMode(v as PaymentMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pay-ref">Reference / UTR #</Label>
                  <Input
                    id="pay-ref"
                    placeholder="UTR / Receipt #"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pay-notes">Notes</Label>
                <Textarea
                  id="pay-notes"
                  rows={2}
                  placeholder="Optional dockside receipt notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSelectedBuyer(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Recording…" : "Confirm Payment"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Record Won Auction Payment Modal */}
      <Dialog
        open={Boolean(selectedAuction)}
        onOpenChange={(open) => !open && setSelectedAuction(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Auction Payment</DialogTitle>
            <DialogDescription>
              {selectedAuction?.auction.winner_name ?? "Winning Buyer"} ·{" "}
              {selectedAuction?.auction.fish_name}
            </DialogDescription>
          </DialogHeader>

          {selectedAuction && (
            <form onSubmit={handleRecordAuctionPayment} className="space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Final Total</p>
                  <p className="font-mono font-semibold">
                    {formatCurrency(selectedAuction.billed)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Paid</p>
                  <p className="font-mono font-semibold">{formatCurrency(selectedAuction.paid)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Remaining</p>
                  <p className="font-mono font-bold text-amber-700 dark:text-amber-400">
                    {formatCurrency(selectedAuction.due)}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="auc-pay-amount">Payment Amount (₹) *</Label>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setAmount(String(Math.round(selectedAuction.due / 2)))}
                    >
                      50%
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setAmount(String(selectedAuction.due))}
                    >
                      Full
                    </Button>
                  </div>
                </div>
                <Input
                  id="auc-pay-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  max={selectedAuction.due}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="font-mono font-semibold"
                  required
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Payment Mode *</Label>
                  <Select value={mode} onValueChange={(v) => setMode(v as PaymentMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="auc-pay-ref">Reference / UTR #</Label>
                  <Input
                    id="auc-pay-ref"
                    placeholder="UTR / Receipt #"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auc-pay-notes">Notes</Label>
                <Textarea
                  id="auc-pay-notes"
                  rows={2}
                  placeholder="Optional auction receipt notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSelectedAuction(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Recording…" : "Confirm Payment"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <FishReoReceiptDialog
        receipt={activeReceipt}
        open={Boolean(activeReceipt)}
        onOpenChange={(open) => !open && setActiveReceipt(null)}
      />
    </div>
  );
}
