import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, Receipt, Search } from "lucide-react";
import { PaymentStatusBadge } from "@/components/fishreo/FishReoBadges";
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
  formatPaymentMode,
  type PaymentStatus,
} from "@/lib/fishreo-types";

type TxStatusFilter = "all" | PaymentStatus;
type PeriodFilter = "all" | "daily" | "weekly" | "monthly" | "yearly" | "custom";

export const Route = createFileRoute("/super-admin/_admin/transactions")({
  validateSearch: (search: Record<string, unknown>): { status?: TxStatusFilter | undefined } => {
    const raw = search["status"];
    if (raw === "fully_paid" || raw === "partially_paid" || raw === "not_paid" || raw === "all") {
      return { status: raw };
    }
    return { status: "all" };
  },
  head: () => ({
    meta: [{ title: "Global Transactions — FishReo Super Admin" }],
  }),
  component: SuperAdminTransactionsPage,
});

function SuperAdminTransactionsPage() {
  const navigate = useNavigate();
  const adminApi = useSuperAdminApi();
  const { status = "all" } = Route.useSearch();

  const [boatName, setBoatName] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [fishName, setFishName] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [inspectTxId, setInspectTxId] = useState<string | null>(null);

  const queryParams = {
    paymentStatus: status,
    period,
    boatName: boatName || undefined,
    buyerName: buyerName || undefined,
    fishName: fishName || undefined,
    transactionId: transactionId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    search: search || undefined,
    page,
    pageSize: 10,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "transactions", queryParams],
    queryFn: () => adminApi.listGlobalTransactions(queryParams),
  });

  const detailQuery = useQuery({
    queryKey: [
      "super-admin",
      adminApi.isDemoAdmin ? "demo" : "cloud",
      "transaction-detail",
      inspectTxId,
    ],
    queryFn: () => adminApi.getGlobalTransactionDetail(inspectTxId!),
    enabled: Boolean(inspectTxId),
  });

  const setStatusTab = (next: string) => {
    setPage(1);
    void navigate({
      to: "/super-admin/transactions",
      search: { status: next as TxStatusFilter },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Global Transaction Management</h1>
        <p className="text-sm text-muted-foreground">
          Inspect all direct harbour catch splits across boats and buyers, filter by payment status
          or time period, and drill into buyer/payment receipts.
        </p>
      </div>

      <Tabs value={status} onValueChange={setStatusTab}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="all">All Transactions</TabsTrigger>
          <TabsTrigger value="fully_paid">Fully Paid</TabsTrigger>
          <TabsTrigger value="partially_paid">Partially Paid</TabsTrigger>
          <TabsTrigger value="not_paid">Not Paid</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search global…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Input
            placeholder="Transaction ID"
            value={transactionId}
            onChange={(e) => {
              setTransactionId(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Boat Name"
            value={boatName}
            onChange={(e) => {
              setBoatName(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Buyer Name"
            value={buyerName}
            onChange={(e) => {
              setBuyerName(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Fish Name"
            value={fishName}
            onChange={(e) => {
              setFishName(e.target.value);
              setPage(1);
            }}
          />
          <Select
            value={period}
            onValueChange={(v) => {
              setPeriod(v as PeriodFilter);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Date Period" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="daily">Daily (Last 24h)</SelectItem>
              <SelectItem value="weekly">Weekly (7 Days)</SelectItem>
              <SelectItem value="monthly">Monthly (30 Days)</SelectItem>
              <SelectItem value="yearly">Yearly (365 Days)</SelectItem>
              <SelectItem value="custom">Custom Date Range</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="date"
            aria-label="Date From"
            value={dateFrom}
            onChange={(e) => {
              setPeriod("custom");
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="Date To"
            value={dateTo}
            onChange={(e) => {
              setPeriod("custom");
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" />
            All Direct Transactions
          </CardTitle>
          <CardDescription>
            {data ? `${data.total} transaction${data.total === 1 ? "" : "s"} matched` : "Loading…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Transaction ID</TableHead>
                <TableHead>Transaction Name</TableHead>
                <TableHead>Boat Name</TableHead>
                <TableHead>Fish Name</TableHead>
                <TableHead>Total KG</TableHead>
                <TableHead>Buyers</TableHead>
                <TableHead>Total Amount</TableHead>
                <TableHead>Paid Amount</TableHead>
                <TableHead>Outstanding</TableHead>
                <TableHead>Date &amp; Time</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={12} className="py-8 text-center text-muted-foreground">
                    Loading transactions…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                (data?.items ?? []).map((t) => (
                  <TableRow key={t.transaction_id}>
                    <TableCell className="font-mono text-xs" title={t.transaction_id}>
                      {t.transaction_id.slice(0, 8)}…
                    </TableCell>
                    <TableCell className="font-medium">{t.transaction_name}</TableCell>
                    <TableCell>{t.owner_boat_name}</TableCell>
                    <TableCell>{t.fish_name}</TableCell>
                    <TableCell>{formatKg(t.total_kg)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{t.buyer_count}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">{formatCurrency(t.total_amount)}</TableCell>
                    <TableCell className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(t.total_paid)}
                    </TableCell>
                    <TableCell className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {formatCurrency(t.outstanding_amount)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(t.created_at)}
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={t.payment_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setInspectTxId(t.transaction_id)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && (data?.items.length ?? 0) === 0 && (
                <TableRow>
                  <TableCell colSpan={12} className="py-8 text-center text-muted-foreground">
                    No transactions match the active filters.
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

      {/* Buyer-wise & Payment-wise Transaction Modal */}
      <Dialog open={Boolean(inspectTxId)} onOpenChange={(o) => !o && setInspectTxId(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailQuery.data?.transaction.transaction_name ?? "Transaction Details"}
            </DialogTitle>
            <DialogDescription>
              {detailQuery.data?.transaction.owner_boat_name} ·{" "}
              {detailQuery.data?.transaction.fish_name} · ID {inspectTxId}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Loading buyer &amp; payment details…
            </p>
          )}
          {detailQuery.error && <SuperAdminErrorState error={detailQuery.error} />}

          {detailQuery.data && (
            <div className="space-y-6">
              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  Buyer-Wise Allocations ({detailQuery.data.buyers.length})
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Buyer</TableHead>
                      <TableHead>Purchased</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detailQuery.data.buyers.map((b) => (
                      <TableRow key={b.transaction_buyer_id}>
                        <TableCell>
                          <p className="font-medium">{b.buyer_company_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {b.buyer_name} · {b.mobile}
                          </p>
                        </TableCell>
                        <TableCell>{formatKg(b.purchased_kg)}</TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(b.price_per_kg)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(b.total_amount)}
                        </TableCell>
                        <TableCell className="font-mono">{formatCurrency(b.total_paid)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(b.outstanding_amount)}
                        </TableCell>
                        <TableCell>
                          <PaymentStatusBadge status={b.payment_status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold">
                  Payment Receipts ({detailQuery.data.payments.length})
                </h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detailQuery.data.payments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(p.created_at)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{formatPaymentMode(p.payment_mode)}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {p.reference_number ?? "—"}
                        </TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(p.amount)}
                        </TableCell>
                        <TableCell className="text-xs">{p.notes ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                    {detailQuery.data.payments.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="py-4 text-center text-muted-foreground">
                          No payments recorded yet for this transaction.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
