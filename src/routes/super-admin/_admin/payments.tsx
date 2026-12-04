import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Search, Wallet } from "lucide-react";
import { PaymentStatusBadge } from "@/components/fishreo/FishReoBadges";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import {
  formatCurrency,
  formatDateTime,
  formatPaymentMode,
  type PaymentMode,
  type PaymentStatus,
} from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin/payments")({
  head: () => ({
    meta: [{ title: "Payment Management — FishReo Super Admin" }],
  }),
  component: SuperAdminPaymentsPage,
});

function SuperAdminPaymentsPage() {
  const adminApi = useSuperAdminApi();
  const [mode, setMode] = useState<"all" | PaymentMode>("all");
  const [status, setStatus] = useState<"all" | PaymentStatus>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const queryParams = {
    mode,
    status,
    search: search || undefined,
    page,
    pageSize: 10,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "payments", queryParams],
    queryFn: () => adminApi.listGlobalPayments(queryParams),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Global Payment Management</h1>
        <p className="text-sm text-muted-foreground">
          Audit every buyer settlement receipt across all vessels and monitor platform-wide
          outstanding balances.
        </p>
      </div>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      {data && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Billed Across Direct Sales</CardDescription>
              <CardTitle className="font-mono text-2xl">
                {formatCurrency(data.totals.totalBilled)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Collected</CardDescription>
              <CardTitle className="font-mono text-2xl text-emerald-700 dark:text-emerald-400">
                {formatCurrency(data.totals.totalCollected)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Global Outstanding</CardDescription>
              <CardTitle className="font-mono text-2xl text-amber-700 dark:text-amber-400">
                {formatCurrency(data.totals.totalOutstanding)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      {/* Filter Bar */}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search boat, buyer, reference…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Select
            value={mode}
            onValueChange={(v) => {
              setMode(v as "all" | PaymentMode);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Payment Mode" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Payment Modes</SelectItem>
              <SelectItem value="upi">UPI</SelectItem>
              <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
              <SelectItem value="cash">Cash</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as "all" | PaymentStatus);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Invoice Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Invoice Statuses</SelectItem>
              <SelectItem value="fully_paid">Fully Paid</SelectItem>
              <SelectItem value="partially_paid">Partially Paid</SelectItem>
              <SelectItem value="not_paid">Not Paid</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Global Payment Receipts */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            Payment Receipts Ledger
          </CardTitle>
          <CardDescription>
            {data ? `${data.payments.total} payment receipts` : "Loading…"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Boat</TableHead>
                <TableHead>Buyer</TableHead>
                <TableHead>Transaction</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Reference</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Invoice Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    Loading payment receipts…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                (data?.payments.items ?? []).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(p.created_at)}
                    </TableCell>
                    <TableCell className="font-medium">{p.boat_name}</TableCell>
                    <TableCell>
                      <p className="font-medium">{p.buyer_company_name}</p>
                      <p className="text-xs text-muted-foreground">{p.buyer_name}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{p.transaction_name}</p>
                      <p className="text-xs text-muted-foreground">{p.fish_name}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{formatPaymentMode(p.payment_mode)}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{p.reference_number ?? "—"}</TableCell>
                    <TableCell className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(p.amount)}
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={p.payment_status} />
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>

          {data && data.payments.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
              <span>
                Page {data.payments.page} of {data.payments.totalPages}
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
                  disabled={page >= data.payments.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Open Outstanding Allocations */}
      {data && data.outstandingAllocations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Open Outstanding Balances ({data.outstandingAllocations.length})</CardTitle>
            <CardDescription>
              Unpaid and partially paid buyer allocations across boats
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Boat</TableHead>
                  <TableHead>Buyer</TableHead>
                  <TableHead>Transaction</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Outstanding</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.outstandingAllocations.map((tb) => (
                  <TableRow key={tb.transaction_buyer_id}>
                    <TableCell>{tb.owner_boat_name}</TableCell>
                    <TableCell>{tb.buyer_company_name}</TableCell>
                    <TableCell>{tb.transaction_name}</TableCell>
                    <TableCell className="font-mono">{formatCurrency(tb.total_amount)}</TableCell>
                    <TableCell className="font-mono">{formatCurrency(tb.total_paid)}</TableCell>
                    <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(tb.outstanding_amount)}
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={tb.payment_status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
