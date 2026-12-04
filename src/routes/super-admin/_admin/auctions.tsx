import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, Gavel, ReceiptText, Search } from "lucide-react";
import { AuctionStatusBadge } from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import {
  formatCurrency,
  formatDateTime,
  formatKg,
  getAuctionPricingSummary,
} from "@/lib/fishreo-types";
import { buildAuctionSettlementReceipt } from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

type AuctionStatusFilter = "all" | "active" | "completed" | "cancelled" | "draft";

export const Route = createFileRoute("/super-admin/_admin/auctions")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { status?: AuctionStatusFilter | undefined } => {
    const raw = search["status"];
    if (
      raw === "active" ||
      raw === "completed" ||
      raw === "cancelled" ||
      raw === "draft" ||
      raw === "all"
    ) {
      return { status: raw };
    }
    return { status: "all" };
  },
  head: () => ({
    meta: [{ title: "Global Auctions — FishReo Super Admin" }],
  }),
  component: SuperAdminAuctionsPage,
});

function SuperAdminAuctionsPage() {
  const navigate = useNavigate();
  const adminApi = useSuperAdminApi();
  const { status = "all" } = Route.useSearch();

  const [boatName, setBoatName] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [fishName, setFishName] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [inspectAuctionId, setInspectAuctionId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  const queryParams = {
    status,
    boatName: boatName || undefined,
    buyerName: buyerName || undefined,
    fishName: fishName || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    search: search || undefined,
    page,
    pageSize: 10,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "auctions", queryParams],
    queryFn: () => adminApi.listGlobalAuctions(queryParams),
  });

  const detailQuery = useQuery({
    queryKey: [
      "super-admin",
      adminApi.isDemoAdmin ? "demo" : "cloud",
      "auction-detail",
      inspectAuctionId,
    ],
    queryFn: () => adminApi.getGlobalAuctionDetail(inspectAuctionId!),
    enabled: Boolean(inspectAuctionId),
  });

  const setStatusTab = (next: string) => {
    setPage(1);
    void navigate({
      to: "/super-admin/auctions",
      search: { status: next as AuctionStatusFilter },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Global Auction Management</h1>
        <p className="text-sm text-muted-foreground">
          Monitor every catch auction across all vessels, filter by boat/buyer/fish/date, and
          inspect full bid histories.
        </p>
      </div>

      <Tabs value={status} onValueChange={setStatusTab}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="all">All Auctions</TabsTrigger>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
          <TabsTrigger value="draft">Draft</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Multi-Criteria Filter Bar */}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search ID / lot…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Input
            placeholder="Filter Boat Name"
            value={boatName}
            onChange={(e) => {
              setBoatName(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter Buyer Name"
            value={buyerName}
            onChange={(e) => {
              setBuyerName(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter Fish Name"
            value={fishName}
            onChange={(e) => {
              setFishName(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="Start Date From"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <div className="flex gap-2">
            <Input
              type="date"
              aria-label="Start Date To"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
            <Select value={status} onValueChange={setStatusTab}>
              <SelectTrigger className="hidden">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-primary" />
            All Vessel Auctions
          </CardTitle>
          <CardDescription>
            {data ? `${data.total} auction${data.total === 1 ? "" : "s"} found` : "Loading…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Auction ID</TableHead>
                <TableHead>Boat Name</TableHead>
                <TableHead>Fish Name</TableHead>
                <TableHead>Weight (Exp / Real)</TableHead>
                <TableHead>Start Rate</TableHead>
                <TableHead>Top Bid / Total</TableHead>
                <TableHead>Highest Bidder</TableHead>
                <TableHead>Start Time</TableHead>
                <TableHead>End Time</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Winner</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={12} className="py-8 text-center text-muted-foreground">
                    Loading global auctions…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                (data?.items ?? []).map((a) => {
                  const pricing = getAuctionPricingSummary(a);
                  const topRate = a.highest_bid ?? pricing.ratePerKg;
                  const topTotal = Number((topRate * pricing.effectiveKg).toFixed(2));
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono text-xs" title={a.id}>
                        {a.id.slice(0, 8)}…
                      </TableCell>
                      <TableCell className="font-medium">{a.boat_name}</TableCell>
                      <TableCell>{a.fish_name}</TableCell>
                      <TableCell>
                        <p className="font-medium">
                          {pricing.actualKg !== null
                            ? `Real ${formatKg(pricing.actualKg)}`
                            : `Exp ${formatKg(a.estimated_quantity_kg)}`}
                        </p>
                        {pricing.actualKg !== null && (
                          <p className="text-[11px] text-muted-foreground">
                            Exp {formatKg(a.estimated_quantity_kg)}
                          </p>
                        )}
                        {pricing.actualKg === null && pricing.proposedKg !== null && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Pending {formatKg(pricing.proposedKg)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="font-mono">
                        {formatCurrency(a.starting_price)}/kg
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {a.highest_bid ? (
                          <div>
                            <p>{formatCurrency(a.highest_bid)}/kg</p>
                            <p className="text-[11px] font-normal text-muted-foreground">
                              {pricing.isFinalized ? "Final" : "Est."}{" "}
                              {formatCurrency(
                                pricing.isFinalized ? pricing.displayTotal : topTotal,
                              )}
                            </p>
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{a.highest_bidder_name ?? "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(a.starts_at)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(a.ends_at)}
                      </TableCell>
                      <TableCell>
                        <AuctionStatusBadge status={a.status} endsAt={a.ends_at} />
                      </TableCell>
                      <TableCell>
                        {a.winner_name ? (
                          <Badge variant="outline">{a.winner_name}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setInspectAuctionId(a.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Bids ({a.bid_count})
                          </Button>
                          {a.status === "completed" && a.winner_user_id && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setActiveReceipt(
                                  buildAuctionSettlementReceipt(a, a.auction_payments ?? []),
                                )
                              }
                            >
                              <ReceiptText className="h-3.5 w-3.5" />
                              Receipt
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              {!isLoading && (data?.items.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={12} className="py-8 text-center text-muted-foreground">
                    No auctions match the selected filters.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {data && data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
              <span>
                Page {data.page} of {data.totalPages} ({data.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Auction Bid History & Activity Modal */}
      <Dialog
        open={Boolean(inspectAuctionId)}
        onOpenChange={(o) => !o && setInspectAuctionId(null)}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle>
                  {detailQuery.data?.auction.fish_name ?? "Auction Bid History"}
                </DialogTitle>
                <DialogDescription>
                  {detailQuery.data?.auction.boat_name} · ID {inspectAuctionId}
                </DialogDescription>
              </div>
              {detailQuery.data &&
                detailQuery.data.auction.status === "completed" &&
                detailQuery.data.auction.winner_user_id && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setActiveReceipt(
                        buildAuctionSettlementReceipt(
                          detailQuery.data.auction,
                          detailQuery.data.payments ??
                            detailQuery.data.auction.auction_payments ??
                            [],
                          detailQuery.data.bids,
                        ),
                      )
                    }
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    Lot Receipt
                  </Button>
                )}
            </div>
          </DialogHeader>

          {detailQuery.isLoading && (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading bid history…</p>
          )}
          {detailQuery.error && <SuperAdminErrorState error={detailQuery.error} />}

          {detailQuery.data && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">
                  Bid History ({detailQuery.data.bids.length})
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Bidder</TableHead>
                      <TableHead>Rate / kg</TableHead>
                      <TableHead>Timestamp</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detailQuery.data.bids.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="font-medium">{b.bidder_name}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(b.amount)}/kg
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(b.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {detailQuery.data.bids.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={3} className="py-4 text-center text-muted-foreground">
                          No bids placed on this auction.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Auction Activity Log</h3>
                <div className="space-y-2">
                  {detailQuery.data.activity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between rounded-lg border p-2.5 text-xs"
                    >
                      <div>
                        <p className="font-medium">{act.title}</p>
                        <p className="text-muted-foreground">{act.description}</p>
                      </div>
                      <span className="text-muted-foreground">{formatDateTime(act.timestamp)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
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
