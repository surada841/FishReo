import { useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { useFishReo } from "@/context/FishReoContext";
import {
  downloadCsv,
  formatCurrency,
  formatKg,
  formatPaymentMode,
  getAuctionPricingSummary,
  type PaymentMode,
} from "@/lib/fishreo-types";

export const Route = createFileRoute("/_app/reports")({
  head: () => ({
    meta: [{ title: "Reports & Analytics — FishReo" }],
  }),
  component: ReportsPage,
});

const speciesChartConfig = {
  value: { label: "Value (₹)", color: "var(--chart-1)" },
  weight: { label: "Weight (kg)", color: "var(--chart-2)" },
} satisfies ChartConfig;

const modeChartConfig = {
  amount: { label: "Settled (₹)", color: "var(--chart-1)" },
} satisfies ChartConfig;

const PIE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function ReportsPage() {
  const {
    currentUser,
    auctions,
    bids,
    transactionSummaries,
    transactionBuyerSummaries,
    payments,
    auctionPayments,
  } = useFishReo();

  const isBoat = currentUser?.role === "boat";

  const userCompletedAuctions = useMemo(() => {
    if (!currentUser) return [];
    return auctions.filter((a) =>
      isBoat
        ? a.boat_user_id === currentUser.user_id &&
          a.status === "completed" &&
          Boolean(a.winner_user_id)
        : a.status === "completed" && a.winner_user_id === currentUser.user_id,
    );
  }, [auctions, currentUser, isBoat]);

  const speciesBreakdown = useMemo(() => {
    if (!currentUser) return [];
    const map = new Map<string, { species: string; value: number; weight: number }>();

    const addEntry = (species: string, value: number, weight: number) => {
      const key = species.split("(")[0]?.trim() || species;
      const existing = map.get(key) ?? { species: key, value: 0, weight: 0 };
      existing.value += value;
      existing.weight += weight;
      map.set(key, existing);
    };

    for (const a of userCompletedAuctions) {
      const pricing = getAuctionPricingSummary(a, bids);
      addEntry(a.fish_name, pricing.displayTotal, pricing.effectiveKg);
    }

    if (isBoat) {
      for (const tx of transactionSummaries) {
        addEntry(tx.fish_name, tx.total_amount, tx.sold_kg);
      }
    } else {
      for (const tb of transactionBuyerSummaries) {
        addEntry(tb.fish_name, tb.total_amount, tb.purchased_kg);
      }
    }

    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  }, [
    bids,
    currentUser,
    isBoat,
    transactionBuyerSummaries,
    transactionSummaries,
    userCompletedAuctions,
  ]);

  const paymentModeBreakdown = useMemo(() => {
    const map = new Map<PaymentMode, number>();
    for (const p of payments) {
      map.set(p.payment_mode, (map.get(p.payment_mode) ?? 0) + p.amount);
    }
    const visibleAuctionIds = new Set(userCompletedAuctions.map((a) => a.id));
    for (const ap of auctionPayments) {
      if (visibleAuctionIds.has(ap.auction_id)) {
        map.set(ap.payment_mode, (map.get(ap.payment_mode) ?? 0) + ap.amount);
      }
    }
    return Array.from(map.entries()).map(([mode, amount]) => ({
      mode: formatPaymentMode(mode),
      amount,
    }));
  }, [auctionPayments, payments, userCompletedAuctions]);

  if (!currentUser) return null;

  const auctionRevenue = userCompletedAuctions.reduce(
    (sum, a) => sum + getAuctionPricingSummary(a, bids).displayTotal,
    0,
  );
  const visibleAuctionIds = new Set(userCompletedAuctions.map((a) => a.id));
  const auctionPaidTotal = auctionPayments
    .filter((ap) => visibleAuctionIds.has(ap.auction_id))
    .reduce((sum, ap) => sum + ap.amount, 0);

  const directTotal = transactionBuyerSummaries.reduce((sum, tb) => sum + tb.total_amount, 0);
  const directPaid = transactionBuyerSummaries.reduce((sum, tb) => sum + tb.total_paid, 0);
  const directOutstanding = transactionBuyerSummaries.reduce(
    (sum, tb) => sum + tb.outstanding_amount,
    0,
  );
  const totalVolumeKg = speciesBreakdown.reduce((sum, s) => sum + s.weight, 0);

  const handleExportCsv = () => {
    downloadCsv(
      `fishreo-${currentUser.role}-report.csv`,
      [
        "Category",
        "Counterparty / Lot",
        "Fish Species",
        "Weight (kg)",
        "Total (INR)",
        "Paid (INR)",
        "Outstanding (INR)",
        "Status",
      ],
      [
        ...transactionBuyerSummaries.map((tb) => [
          "Direct Sale",
          isBoat ? tb.buyer_company_name : tb.owner_boat_name,
          tb.fish_name,
          tb.purchased_kg,
          tb.total_amount,
          tb.total_paid,
          tb.outstanding_amount,
          tb.payment_status,
        ]),
        ...userCompletedAuctions.map((a) => {
          const pricing = getAuctionPricingSummary(a, bids);
          const paid = auctionPayments
            .filter((ap) => ap.auction_id === a.id)
            .reduce((s, ap) => s + ap.amount, 0);
          const due = Math.max(pricing.displayTotal - paid, 0);
          return [
            "Auction",
            isBoat ? (a.winner_name ?? "No winner") : a.boat_name,
            a.fish_name,
            pricing.effectiveKg,
            pricing.displayTotal,
            paid,
            due,
            pricing.isFinalized ? "real_weight_accepted" : pricing.weightStatus,
          ];
        }),
      ],
    );
    toast.success("CSV report exported");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {isBoat ? "Vessel Sales & Catch Analytics" : "Buyer Procurement Analytics"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isBoat
              ? "Compare auction vs direct harbour revenue, species breakdown, and payment channels."
              : "Review spend across seafood species, auction wins vs direct splits, and settlement modes."}
          </p>
        </div>
        <Button variant="outline" onClick={handleExportCsv}>
          <Download className="h-4 w-4" />
          Export CSV Report
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{isBoat ? "Gross Sales Value" : "Total Procurement"}</CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatCurrency(auctionRevenue + directTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Volume Traded</CardDescription>
            <CardTitle className="text-2xl">{formatKg(totalVolumeKg)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Settled (Direct + Auctions)</CardDescription>
            <CardTitle className="font-mono text-2xl text-emerald-700 dark:text-emerald-400">
              {formatCurrency(directPaid + auctionPaidTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Settlement</CardDescription>
            <CardTitle className="font-mono text-2xl text-amber-700 dark:text-amber-400">
              {formatCurrency(directOutstanding + Math.max(auctionRevenue - auctionPaidTotal, 0))}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Value by Seafood Species
            </CardTitle>
            <CardDescription>Combined auction wins and direct harbour transactions</CardDescription>
          </CardHeader>
          <CardContent>
            {speciesBreakdown.length > 0 ? (
              <ChartContainer config={speciesChartConfig} className="h-[280px] w-full">
                <BarChart data={speciesBreakdown}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="species" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="value" fill="var(--color-value)" radius={6} />
                </BarChart>
              </ChartContainer>
            ) : (
              <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                Complete an auction or direct transaction to generate species analytics.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader>
            <CardTitle>Settlement Mode Mix</CardTitle>
            <CardDescription>Distribution across UPI, Bank Transfer, and Cash</CardDescription>
          </CardHeader>
          <CardContent>
            {paymentModeBreakdown.length > 0 ? (
              <div className="space-y-4">
                <ChartContainer config={modeChartConfig} className="h-[210px] w-full">
                  <PieChart>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Pie
                      data={paymentModeBreakdown}
                      dataKey="amount"
                      nameKey="mode"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {paymentModeBreakdown.map((entry, idx) => (
                        <Cell key={entry.mode} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="space-y-1.5 text-xs">
                  {paymentModeBreakdown.map((entry, idx) => (
                    <div key={entry.mode} className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        {entry.mode}
                      </span>
                      <span className="font-mono font-semibold">
                        {formatCurrency(entry.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground">
                No payment settlements logged yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
