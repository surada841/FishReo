import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Fish,
  Gavel,
  Plus,
  ReceiptText,
  Scale,
  Ship,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  AuctionCountdown,
  AuctionStatusBadge,
  PaymentStatusBadge,
} from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useFishReo } from "@/context/FishReoContext";
import { formatCurrency, formatKg, getAuctionPricingSummary } from "@/lib/fishreo-types";
import { buildAuctionSettlementReceipt } from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [{ title: "Dashboard — FishReo" }],
  }),
  component: DashboardPage,
});

const chartConfig = {
  revenue: {
    label: "Revenue (₹)",
    color: "var(--chart-1)",
  },
  collected: {
    label: "Collected (₹)",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

function DashboardPage() {
  const { currentUser } = useFishReo();
  if (!currentUser) return null;

  return currentUser.role === "boat" ? <BoatDashboard /> : <BuyerDashboard />;
}

function BoatDashboard() {
  const {
    currentUser,
    auctions,
    bids,
    fishermen,
    transactionSummaries,
    transactionBuyerSummaries,
    confirmAuction,
    decideAuctionWeight,
  } = useFishReo();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  if (!currentUser) return null;

  const myAuctions = auctions.filter((a) => a.boat_user_id === currentUser.user_id);
  const nowMs = Date.now();
  const liveAuctions = myAuctions.filter(
    (a) => a.status === "active" && new Date(a.ends_at).getTime() > nowMs,
  );
  const awaitingConfirmation = myAuctions.filter(
    (a) => a.status === "active" && new Date(a.ends_at).getTime() <= nowMs,
  );
  const pendingWeightApprovals = myAuctions.filter(
    (a) =>
      a.status === "completed" &&
      getAuctionPricingSummary(a, bids).weightStatus === "pending_boat_approval",
  );
  const completedAuctionRevenue = myAuctions
    .filter((a) => a.status === "completed" && Boolean(a.winner_user_id))
    .reduce((sum, a) => sum + getAuctionPricingSummary(a, bids).displayTotal, 0);

  const directSoldKg = transactionSummaries.reduce((sum, t) => sum + t.sold_kg, 0);
  const auctionSoldKg = myAuctions
    .filter((a) => a.status === "completed" && a.winner_user_id)
    .reduce((sum, a) => sum + getAuctionPricingSummary(a, bids).effectiveKg, 0);

  const directPaid = transactionSummaries.reduce((sum, t) => sum + t.total_paid, 0);
  const directOutstanding = transactionSummaries.reduce((sum, t) => sum + t.outstanding_amount, 0);
  const totalRevenueCollected = completedAuctionRevenue + directPaid;

  const getHighestBid = (auctionId: string) => {
    const auctionBids = bids.filter((b) => b.auction_id === auctionId);
    if (auctionBids.length === 0) return null;
    return auctionBids.reduce((max, b) => (b.amount > max.amount ? b : max), auctionBids[0]!);
  };

  const handleQuickConfirm = async (auctionId: string) => {
    setConfirmingId(auctionId);
    try {
      await confirmAuction(auctionId);
      toast.success("Auction winner confirmed and closed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not confirm auction");
    } finally {
      setConfirmingId(null);
    }
  };

  const handleQuickAcceptWeight = async (auctionId: string) => {
    setApprovingId(auctionId);
    try {
      await decideAuctionWeight(auctionId, "accept");
      toast.success("Real weighed quantity accepted and final auction price locked");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not accept weighed quantity");
    } finally {
      setApprovingId(null);
    }
  };

  const chartData = transactionSummaries.slice(0, 5).map((tx) => ({
    name: tx.fish_name.split(" ")[0] ?? tx.fish_name,
    revenue: tx.total_amount,
    collected: tx.total_paid,
  }));

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <Ship className="h-3 w-3" />
              {currentUser.boat_license_number ?? "Registered Vessel"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {currentUser.address ?? "Harbour Operations"}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            {currentUser.boat_name ?? currentUser.display_name}
          </h2>
          <p className="text-sm text-muted-foreground">
            Captain / Owner:{" "}
            <span className="font-medium text-foreground">
              {currentUser.owner_name ?? currentUser.display_name}
            </span>{" "}
            · {fishermen.length} crew members registered
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/auctions">
              <Plus className="h-4 w-4" />
              New Auction
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/sales">
              <Fish className="h-4 w-4" />
              New Direct Sale
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/fishermen">
              <Users className="h-4 w-4" />
              Crew Log
            </Link>
          </Button>
        </div>
      </div>

      {/* Action Required Banner */}
      {awaitingConfirmation.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/8">
          <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {awaitingConfirmation.length} auction{awaitingConfirmation.length > 1 ? "s" : ""}{" "}
                  ended and awaiting winner confirmation
                </p>
                <p className="text-xs text-muted-foreground">
                  Review the top bid on{" "}
                  <span className="font-medium text-foreground">
                    {awaitingConfirmation[0]!.fish_name}
                  </span>{" "}
                  and confirm the winning buyer.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => void handleQuickConfirm(awaitingConfirmation[0]!.id)}
                disabled={confirmingId === awaitingConfirmation[0]!.id}
              >
                <CheckCircle2 className="h-4 w-4" />
                {confirmingId === awaitingConfirmation[0]!.id
                  ? "Confirming…"
                  : "Confirm Winner Now"}
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/auctions/$auctionId" params={{ auctionId: awaitingConfirmation[0]!.id }}>
                  Inspect Bids
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Real Weight Pending Boater Acceptance Banner */}
      {pendingWeightApprovals.length > 0 && (
        <Card className="border-sky-500/40 bg-sky-500/8">
          <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            {(() => {
              const target = pendingWeightApprovals[0]!;
              const pricing = getAuctionPricingSummary(target, bids);
              return (
                <>
                  <div className="flex items-start gap-3">
                    <Scale className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {target.winner_name} submitted weighed catch for {target.fish_name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Expected {formatKg(pricing.expectedKg)} → Buyer Weighed{" "}
                        <span className="font-semibold text-foreground">
                          {formatKg(pricing.proposedKg ?? 0)}
                        </span>{" "}
                        @ {formatCurrency(pricing.ratePerKg)}/kg ={" "}
                        <span className="font-mono font-bold text-primary">
                          {formatCurrency(pricing.proposedTotal ?? 0)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => void handleQuickAcceptWeight(target.id)}
                      disabled={approvingId === target.id}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {approvingId === target.id ? "Finalizing…" : "Accept Real Weight"}
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/auctions/$auctionId" params={{ auctionId: target.id }}>
                        Review Lot
                      </Link>
                    </Button>
                  </div>
                </>
              );
            })()}
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Live & Actionable Auctions</CardDescription>
            <Gavel className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {liveAuctions.length + awaitingConfirmation.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {liveAuctions.length} running · {awaitingConfirmation.length} awaiting confirm
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Total Catch Sold</CardDescription>
            <Fish className="h-4 w-4 text-teal-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatKg(directSoldKg + auctionSoldKg)}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatKg(directSoldKg)} direct · {formatKg(auctionSoldKg)} auctioned
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Revenue Realized</CardDescription>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalRevenueCollected)}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatCurrency(completedAuctionRevenue)} auctions + {formatCurrency(directPaid)}{" "}
              direct paid
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Outstanding Receivables</CardDescription>
            <Wallet className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-700 dark:text-amber-400">
              {formatCurrency(directOutstanding)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              <Link to="/payments" className="underline hover:text-foreground">
                {
                  transactionBuyerSummaries.filter((tb) => tb.payment_status !== "fully_paid")
                    .length
                }{" "}
                open buyer invoices
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Active Auctions + Direct Sales Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Your Active & Pending Auctions</CardTitle>
              <CardDescription>Monitor live buyer bids and closing timers</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/auctions">
                View all
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {myAuctions.slice(0, 4).map((auction) => {
              const pricing = getAuctionPricingSummary(auction, bids);
              const bidCount = bids.filter((b) => b.auction_id === auction.id).length;
              return (
                <div
                  key={auction.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <AuctionStatusBadge status={auction.status} endsAt={auction.ends_at} />
                      <AuctionCountdown endsAt={auction.ends_at} status={auction.status} />
                    </div>
                    <p className="truncate font-semibold">{auction.fish_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {auction.auction_name ?? "Standard Lot"} ·{" "}
                      {pricing.isFinalized
                        ? `${formatKg(pricing.effectiveKg)} Real`
                        : `${formatKg(pricing.expectedKg)} Exp.`}{" "}
                      · {bidCount} bid{bidCount === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-muted-foreground uppercase">
                        {pricing.isFinalized
                          ? "Final Price"
                          : pricing.hasBids
                            ? "Rate / kg"
                            : "Reserve / kg"}
                      </p>
                      <p className="font-mono text-base font-bold">
                        {formatCurrency(pricing.ratePerKg)}/kg
                      </p>
                      <p className="text-[11px] text-muted-foreground font-mono">
                        {pricing.isFinalized ? "Final: " : "Est.: "}
                        {formatCurrency(pricing.proposedTotal ?? pricing.displayTotal)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/auctions/$auctionId" params={{ auctionId: auction.id }}>
                        Open Room
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
            {myAuctions.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No auctions created yet. Launch your first catch auction from the Auctions tab.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader>
            <CardTitle>Direct Sales Collections</CardTitle>
            <CardDescription>Billed vs collected amounts across recent landings</CardDescription>
          </CardHeader>
          <CardContent>
            {chartData.length > 0 ? (
              <ChartContainer config={chartConfig} className="h-[210px] w-full sm:h-[240px]">
                <BarChart data={chartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={54} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="revenue" fill="var(--color-revenue)" radius={4} />
                  <Bar dataKey="collected" fill="var(--color-collected)" radius={4} />
                </BarChart>
              </ChartContainer>
            ) : (
              <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                Record a direct sale to see collection analytics.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Buyer Receivables Snapshot */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Buyer Allocations & Payment Status</CardTitle>
            <CardDescription>
              Track jetty splits and record incoming buyer settlements
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/payments">Manage Payments</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Buyer</TableHead>
                <TableHead>Catch Lot</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Balance Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactionBuyerSummaries.slice(0, 5).map((tb) => (
                <TableRow key={tb.transaction_buyer_id}>
                  <TableCell>
                    <p className="font-medium">{tb.buyer_company_name}</p>
                    <p className="text-xs text-muted-foreground">{tb.buyer_name}</p>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">{tb.fish_name}</p>
                    <p className="text-xs text-muted-foreground">{tb.transaction_name}</p>
                  </TableCell>
                  <TableCell>{formatKg(tb.purchased_kg)}</TableCell>
                  <TableCell className="font-mono">{formatCurrency(tb.total_amount)}</TableCell>
                  <TableCell className="font-mono font-semibold">
                    {formatCurrency(tb.outstanding_amount)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={tb.payment_status} />
                  </TableCell>
                </TableRow>
              ))}
              {transactionBuyerSummaries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                    No direct sale allocations recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function BuyerDashboard() {
  const { currentUser, auctions, bids, auctionPayments, transactionBuyerSummaries } = useFishReo();
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  if (!currentUser) return null;

  const nowMs = Date.now();
  const liveAuctions = auctions.filter(
    (a) => a.status === "active" && new Date(a.ends_at).getTime() > nowMs,
  );
  const myBids = bids.filter((b) => b.bidder_id === currentUser.user_id);
  const wonAuctions = auctions.filter(
    (a) => a.status === "completed" && a.winner_user_id === currentUser.user_id,
  );

  const getHighestBid = (auctionId: string) => {
    const auctionBids = bids.filter((b) => b.auction_id === auctionId);
    if (auctionBids.length === 0) return null;
    return auctionBids.reduce((max, b) => (b.amount > max.amount ? b : max), auctionBids[0]!);
  };

  const leadingAuctions = liveAuctions.filter((a) => {
    const top = getHighestBid(a.id);
    return top?.bidder_id === currentUser.user_id;
  });

  const outbidAuctions = liveAuctions.filter((a) => {
    const top = getHighestBid(a.id);
    const participated = myBids.some((b) => b.auction_id === a.id);
    return participated && top && top.bidder_id !== currentUser.user_id;
  });

  const totalDirectKg = transactionBuyerSummaries.reduce((sum, tb) => sum + tb.purchased_kg, 0);
  const totalAuctionKg = wonAuctions.reduce(
    (sum, a) => sum + getAuctionPricingSummary(a, bids).effectiveKg,
    0,
  );
  const totalOutstanding = transactionBuyerSummaries.reduce(
    (sum, tb) => sum + tb.outstanding_amount,
    0,
  );

  return (
    <div className="space-y-6">
      {/* Buyer Hero */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="gap-1 border-teal-500/30 bg-teal-500/12 text-teal-700 dark:text-teal-300">
              <ShoppingBag className="h-3 w-3" />
              Verified Seafood Buyer
            </Badge>
            <span className="text-xs text-muted-foreground">
              {currentUser.address ?? "Cold Chain Logistics"}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">
            {currentUser.buyer_company_name ?? currentUser.display_name}
          </h2>
          <p className="text-sm text-muted-foreground">
            Buyer Representative:{" "}
            <span className="font-medium text-foreground">
              {currentUser.buyer_name ?? currentUser.display_name}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link to="/auctions">
              <Gavel className="h-4 w-4" />
              Browse Live Auctions
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/payments">
              <Wallet className="h-4 w-4" />
              Payment Dues
            </Link>
          </Button>
        </div>
      </div>

      {/* Outbid Alert */}
      {outbidAuctions.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/8">
          <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-semibold">
                  You have been outbid on {outbidAuctions.length} live catch lot
                  {outbidAuctions.length > 1 ? "s" : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {outbidAuctions[0]!.fish_name} currently has a higher bid — enter the bid room to
                  reclaim the lead.
                </p>
              </div>
            </div>
            <Button size="sm" asChild>
              <Link to="/auctions/$auctionId" params={{ auctionId: outbidAuctions[0]!.id }}>
                Place Counter-Bid
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Live Auctions Open</CardDescription>
            <Gavel className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{liveAuctions.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {leadingAuctions.length} leading · {outbidAuctions.length} outbid
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Auctions Won</CardDescription>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{wonAuctions.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatKg(totalAuctionKg)} acquired by auction
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Direct Catch Purchased</CardDescription>
            <Fish className="h-4 w-4 text-teal-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatKg(totalDirectKg)}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Across {transactionBuyerSummaries.length} harbour allocations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>Outstanding Balance Due</CardDescription>
            <Wallet className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-700 dark:text-amber-400">
              {formatCurrency(totalOutstanding)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              <Link to="/payments" className="underline hover:text-foreground">
                View supplier invoices
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Live Marketplace Lots */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Live Catch Auctions Accepting Bids</CardTitle>
            <CardDescription>
              Fresh vessel landings open across registered harbour boats
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/auctions">
              All auctions
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {liveAuctions.map((auction) => {
            const topBid = getHighestBid(auction.id);
            const pricing = getAuctionPricingSummary(auction, bids);
            const myOwnBids = myBids.filter((b) => b.auction_id === auction.id);
            const isLeading = topBid?.bidder_id === currentUser.user_id;
            const isOutbid = myOwnBids.length > 0 && topBid && !isLeading;
            const nextMin = topBid
              ? topBid.amount + auction.minimum_bid_increment
              : auction.starting_price;

            return (
              <div
                key={auction.id}
                className="flex flex-col justify-between gap-4 rounded-xl border p-4 transition-all hover:border-primary/40 hover:shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AuctionStatusBadge status={auction.status} endsAt={auction.ends_at} />
                      {isLeading && (
                        <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                          You Lead
                        </Badge>
                      )}
                      {isOutbid && (
                        <Badge className="bg-amber-600 text-white hover:bg-amber-600">Outbid</Badge>
                      )}
                    </div>
                    <AuctionCountdown endsAt={auction.ends_at} status={auction.status} />
                  </div>
                  <div>
                    <h3 className="font-semibold">{auction.fish_name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {auction.boat_name} · Expected {formatKg(pricing.expectedKg)} ·{" "}
                      {auction.auction_name ?? "Harbour Lot"}
                    </p>
                  </div>
                </div>

                <div className="flex items-end justify-between gap-3 border-t pt-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground uppercase">
                      {topBid ? "High Bid Rate / kg" : "Reserve Rate / kg"}
                    </p>
                    <p className="font-mono text-lg font-bold">
                      {formatCurrency(pricing.ratePerKg)}/kg
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Next min: {formatCurrency(nextMin)}/kg · Est.{" "}
                      {formatCurrency(pricing.expectedTotal)}
                    </p>
                  </div>
                  <Button size="sm" asChild>
                    <Link to="/auctions/$auctionId" params={{ auctionId: auction.id }}>
                      Place Bid
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
          {liveAuctions.length === 0 && (
            <div className="col-span-full py-8 text-center text-sm text-muted-foreground">
              No live auctions are currently running. Check back soon for fresh vessel landings.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Won Auctions: Weighment & Receipts */}
      {wonAuctions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-primary" />
              Won Auction Lots — Weighment &amp; Final Price ({wonAuctions.length})
            </CardTitle>
            <CardDescription>
              Submit actual weighed kgs after weighing fish; totals finalize once the boat owner
              accepts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {wonAuctions.map((auction) => {
              const pricing = getAuctionPricingSummary(auction, bids);
              return (
                <div
                  key={auction.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{auction.fish_name}</span>
                      <Badge
                        variant="outline"
                        className={
                          pricing.isFinalized
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                            : pricing.weightStatus === "pending_boat_approval"
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : ""
                        }
                      >
                        {pricing.isFinalized
                          ? "Real Weight Accepted"
                          : pricing.weightStatus === "pending_boat_approval"
                            ? "Pending Boat Approval"
                            : "Action: Weigh & Update Real KG"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {auction.boat_name} · Rate {formatCurrency(pricing.ratePerKg)}/kg · Expected{" "}
                      {formatKg(pricing.expectedKg)}
                      {pricing.proposedKg !== null &&
                        ` · Submitted Real: ${formatKg(pricing.proposedKg)}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="mr-2 text-right">
                      <p className="text-[11px] text-muted-foreground uppercase">
                        {pricing.isFinalized ? "Final Price" : "Est. Total"}
                      </p>
                      <p className="font-mono text-sm font-bold">
                        {formatCurrency(pricing.proposedTotal ?? pricing.displayTotal)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={pricing.weightStatus === "awaiting_buyer" ? "default" : "outline"}
                      asChild
                    >
                      <Link to="/auctions/$auctionId" params={{ auctionId: auction.id }}>
                        {pricing.weightStatus === "awaiting_buyer"
                          ? "Update Real KG"
                          : "Inspect Lot"}
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setActiveReceipt(
                          buildAuctionSettlementReceipt(auction, auctionPayments, bids),
                        )
                      }
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      Receipt
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Direct Purchase Allocations */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Your Direct Catch Allocations</CardTitle>
            <CardDescription>Harbour purchases assigned directly by boat owners</CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/sales">Full Ledger</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lot / Boat</TableHead>
                <TableHead>Species</TableHead>
                <TableHead>Purchased</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Balance Due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactionBuyerSummaries.map((tb) => (
                <TableRow key={tb.transaction_buyer_id}>
                  <TableCell>
                    <p className="font-medium">{tb.transaction_name}</p>
                    <p className="text-xs text-muted-foreground">{tb.owner_boat_name}</p>
                  </TableCell>
                  <TableCell>{tb.fish_name}</TableCell>
                  <TableCell>
                    {formatKg(tb.purchased_kg)} @ {formatCurrency(tb.price_per_kg)}/kg
                  </TableCell>
                  <TableCell className="font-mono">{formatCurrency(tb.total_amount)}</TableCell>
                  <TableCell className="font-mono font-semibold">
                    {formatCurrency(tb.outstanding_amount)}
                  </TableCell>
                  <TableCell>
                    <PaymentStatusBadge status={tb.payment_status} />
                  </TableCell>
                </TableRow>
              ))}
              {transactionBuyerSummaries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                    No direct purchase allocations yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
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
