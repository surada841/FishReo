import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileSpreadsheet, Printer } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { PaymentStatusBadge, RoleBadge } from "@/components/fishreo/FishReoBadges";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { downloadExcelReport, exportCsvReport, printPdfReport } from "@/lib/export-reports";
import { formatCurrency, formatDateTime, formatKg, formatPaymentMode } from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin/reports")({
  head: () => ({
    meta: [{ title: "Global Reports — FishReo Super Admin" }],
  }),
  component: SuperAdminReportsPage,
});

const monthlyConfig = {
  gross_value: { label: "Gross Value (₹)", color: "var(--chart-1)" },
  collected_amount: { label: "Collected (₹)", color: "var(--chart-2)" },
} satisfies ChartConfig;

type ReportKey =
  | "registrations"
  | "boat-auctions"
  | "buyer-auctions"
  | "boat-transactions"
  | "buyer-purchases"
  | "payment-collection"
  | "outstanding"
  | "monthly";

function SuperAdminReportsPage() {
  const adminApi = useSuperAdminApi();
  const [activeTab, setActiveTab] = useState<ReportKey>("registrations");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "reports", dateFrom, dateTo],
    queryFn: () =>
      adminApi.getReports({ dateFrom: dateFrom || undefined, dateTo: dateTo || undefined }),
  });

  const getExportDataset = (): {
    filename: string;
    sheet: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  } | null => {
    if (!data) return null;
    switch (activeTab) {
      case "registrations":
        return {
          filename: "fishreo-user-registrations",
          sheet: "User Registrations",
          headers: [
            "User ID",
            "Role",
            "Account Name",
            "Contact",
            "Email",
            "Mobile",
            "Status",
            "Registered At",
          ],
          rows: data.userRegistrations.map((u) => [
            u.user_id,
            u.role,
            (u.role === "boat" ? u.boat_name : u.buyer_company_name) ?? u.display_name,
            u.display_name,
            u.email,
            u.mobile,
            u.account_status,
            u.created_at,
          ]),
        };
      case "boat-auctions":
        return {
          filename: "fishreo-boat-auction-report",
          sheet: "Boat Auctions",
          headers: [
            "Boat ID",
            "Boat Name",
            "Total Auctions",
            "Active",
            "Completed",
            "Cancelled",
            "Winning Value (INR)",
          ],
          rows: data.boatAuctionReport.map((r) => [
            r.boat_user_id,
            r.boat_name,
            r.total_auctions,
            r.active_auctions,
            r.completed_auctions,
            r.cancelled_auctions,
            r.total_winning_value,
          ]),
        };
      case "buyer-auctions":
        return {
          filename: "fishreo-buyer-auction-report",
          sheet: "Buyer Auctions",
          headers: [
            "Buyer ID",
            "Company",
            "Buyer",
            "Bids Placed",
            "Participated",
            "Won",
            "Won Value (INR)",
          ],
          rows: data.buyerAuctionReport.map((r) => [
            r.buyer_user_id,
            r.buyer_company_name,
            r.buyer_name,
            r.bids_placed,
            r.auctions_participated,
            r.auctions_won,
            r.total_won_value,
          ]),
        };
      case "boat-transactions":
        return {
          filename: "fishreo-boat-transaction-report",
          sheet: "Boat Transactions",
          headers: [
            "Boat ID",
            "Boat Name",
            "Transactions",
            "Total KG",
            "Sold KG",
            "Total (INR)",
            "Paid (INR)",
            "Outstanding (INR)",
          ],
          rows: data.boatTransactionReport.map((r) => [
            r.boat_user_id,
            r.boat_name,
            r.transactions_count,
            r.total_kg,
            r.sold_kg,
            r.total_amount,
            r.paid_amount,
            r.outstanding_amount,
          ]),
        };
      case "buyer-purchases":
        return {
          filename: "fishreo-buyer-purchase-report",
          sheet: "Buyer Purchases",
          headers: [
            "Company",
            "Buyer",
            "Allocations",
            "Purchased KG",
            "Total (INR)",
            "Paid (INR)",
            "Outstanding (INR)",
          ],
          rows: data.buyerPurchaseReport.map((r) => [
            r.buyer_company_name,
            r.buyer_name,
            r.allocations_count,
            r.purchased_kg,
            r.total_amount,
            r.paid_amount,
            r.outstanding_amount,
          ]),
        };
      case "payment-collection":
        return {
          filename: "fishreo-payment-collection-report",
          sheet: "Payment Collection",
          headers: ["Payment Mode", "Receipts Count", "Total Collected (INR)"],
          rows: data.paymentCollectionReport.map((r) => [
            formatPaymentMode(r.payment_mode),
            r.payments_count,
            r.total_collected,
          ]),
        };
      case "outstanding":
        return {
          filename: "fishreo-outstanding-payments",
          sheet: "Outstanding Payments",
          headers: [
            "Boat",
            "Buyer",
            "Transaction",
            "Fish",
            "Total (INR)",
            "Paid (INR)",
            "Outstanding (INR)",
            "Status",
          ],
          rows: data.outstandingPaymentsReport.map((r) => [
            r.owner_boat_name,
            r.buyer_company_name,
            r.transaction_name,
            r.fish_name,
            r.total_amount,
            r.total_paid,
            r.outstanding_amount,
            r.payment_status,
          ]),
        };
      case "monthly":
        return {
          filename: "fishreo-monthly-business-performance",
          sheet: "Monthly Performance",
          headers: [
            "Month",
            "New Users",
            "Auctions",
            "Transactions",
            "Gross Value (INR)",
            "Collected (INR)",
          ],
          rows: data.monthlyBusinessPerformance.map((r) => [
            r.month,
            r.registrations,
            r.auctions,
            r.transactions,
            r.gross_value,
            r.collected_amount,
          ]),
        };
    }
  };

  const handleExcelExport = () => {
    const ds = getExportDataset();
    if (!ds) return;
    downloadExcelReport(ds.filename, ds.sheet, ds.headers, ds.rows);
    toast.success("Excel (.xls) report downloaded");
  };

  const handleCsvExport = () => {
    const ds = getExportDataset();
    if (!ds) return;
    exportCsvReport(ds.filename, ds.headers, ds.rows);
    toast.success("CSV report downloaded");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Global Reports &amp; Exports</h1>
          <p className="text-sm text-muted-foreground">
            Platform-wide boat, buyer, auction, transaction, collection, and monthly performance
            reports with Excel/PDF exports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExcelExport} disabled={!data}>
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel (.xls)
          </Button>
          <Button variant="outline" size="sm" onClick={handleCsvExport} disabled={!data}>
            Export CSV
          </Button>
          <Button size="sm" onClick={printPdfReport} disabled={!data}>
            <Printer className="h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Date Range Filters */}
      <Card className="print:hidden">
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <div className="space-y-1">
            <Label className="text-xs">From Date</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">To Date</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
            >
              Clear Date Filter
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      {/* Summary Cards: Total Boat Users & Total Buyer Users + Financials */}
      {data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Boat Users</CardDescription>
              <CardTitle className="text-xl">{data.summary.totalBoatUsers}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Buyer Users</CardDescription>
              <CardTitle className="text-xl">{data.summary.totalBuyerUsers}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Auctions (Filtered)</CardDescription>
              <CardTitle className="text-xl">{data.summary.totalAuctions}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Transactions</CardDescription>
              <CardTitle className="text-xl">{data.summary.totalTransactions}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Collected</CardDescription>
              <CardTitle className="font-mono text-lg text-emerald-700 dark:text-emerald-400">
                {formatCurrency(data.summary.totalCollected)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Outstanding</CardDescription>
              <CardTitle className="font-mono text-lg text-amber-700 dark:text-amber-400">
                {formatCurrency(data.summary.totalOutstanding)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      {isLoading && (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Compiling global reports from backend…
        </Card>
      )}

      {data && (
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ReportKey)}>
          <TabsList className="flex flex-wrap h-auto print:hidden">
            <TabsTrigger value="registrations">User Registration</TabsTrigger>
            <TabsTrigger value="boat-auctions">Boat-wise Auctions</TabsTrigger>
            <TabsTrigger value="buyer-auctions">Buyer-wise Auctions</TabsTrigger>
            <TabsTrigger value="boat-transactions">Boat-wise Sales</TabsTrigger>
            <TabsTrigger value="buyer-purchases">Buyer-wise Purchases</TabsTrigger>
            <TabsTrigger value="payment-collection">Payment Collection</TabsTrigger>
            <TabsTrigger value="outstanding">Outstanding Payments</TabsTrigger>
            <TabsTrigger value="monthly">Monthly Performance</TabsTrigger>
          </TabsList>

          <TabsContent value="registrations">
            <Card>
              <CardHeader>
                <CardTitle>User Registration Report ({data.userRegistrations.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Mobile</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Registered</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.userRegistrations.map((u) => (
                      <TableRow key={u.user_id}>
                        <TableCell className="font-medium">
                          {u.role === "boat" ? u.boat_name : u.buyer_company_name} ({u.display_name}
                          )
                        </TableCell>
                        <TableCell>
                          <RoleBadge role={u.role} />
                        </TableCell>
                        <TableCell className="font-mono text-xs">{u.email}</TableCell>
                        <TableCell className="font-mono text-xs">{u.mobile}</TableCell>
                        <TableCell className="capitalize">{u.account_status}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(u.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="boat-auctions">
            <Card>
              <CardHeader>
                <CardTitle>Boat-wise Auction Report</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Boat Name</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Active</TableHead>
                      <TableHead>Completed</TableHead>
                      <TableHead>Cancelled</TableHead>
                      <TableHead>Winning Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.boatAuctionReport.map((r) => (
                      <TableRow key={r.boat_user_id}>
                        <TableCell className="font-medium">{r.boat_name}</TableCell>
                        <TableCell>{r.total_auctions}</TableCell>
                        <TableCell>{r.active_auctions}</TableCell>
                        <TableCell>{r.completed_auctions}</TableCell>
                        <TableCell>{r.cancelled_auctions}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(r.total_winning_value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="buyer-auctions">
            <Card>
              <CardHeader>
                <CardTitle>Buyer-wise Auction Report</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Company</TableHead>
                      <TableHead>Buyer Name</TableHead>
                      <TableHead>Bids Placed</TableHead>
                      <TableHead>Participated</TableHead>
                      <TableHead>Auctions Won</TableHead>
                      <TableHead>Won Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.buyerAuctionReport.map((r) => (
                      <TableRow key={r.buyer_user_id}>
                        <TableCell className="font-medium">{r.buyer_company_name}</TableCell>
                        <TableCell>{r.buyer_name}</TableCell>
                        <TableCell>{r.bids_placed}</TableCell>
                        <TableCell>{r.auctions_participated}</TableCell>
                        <TableCell>{r.auctions_won}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(r.total_won_value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="boat-transactions">
            <Card>
              <CardHeader>
                <CardTitle>Boat-wise Transaction Report</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Boat Name</TableHead>
                      <TableHead>Sales Count</TableHead>
                      <TableHead>Sold / Total KG</TableHead>
                      <TableHead>Total Amount</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.boatTransactionReport.map((r) => (
                      <TableRow key={r.boat_user_id}>
                        <TableCell className="font-medium">{r.boat_name}</TableCell>
                        <TableCell>{r.transactions_count}</TableCell>
                        <TableCell>
                          {formatKg(r.sold_kg)} / {formatKg(r.total_kg)}
                        </TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(r.total_amount)}
                        </TableCell>
                        <TableCell className="font-mono">{formatCurrency(r.paid_amount)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(r.outstanding_amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="buyer-purchases">
            <Card>
              <CardHeader>
                <CardTitle>Buyer-wise Purchase Report</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Buyer Company</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Allocations</TableHead>
                      <TableHead>Purchased KG</TableHead>
                      <TableHead>Total Value</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.buyerPurchaseReport.map((r) => (
                      <TableRow key={r.buyer_key}>
                        <TableCell className="font-medium">{r.buyer_company_name}</TableCell>
                        <TableCell>{r.buyer_name}</TableCell>
                        <TableCell>{r.allocations_count}</TableCell>
                        <TableCell>{formatKg(r.purchased_kg)}</TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(r.total_amount)}
                        </TableCell>
                        <TableCell className="font-mono">{formatCurrency(r.paid_amount)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(r.outstanding_amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="payment-collection">
            <Card>
              <CardHeader>
                <CardTitle>Global Payment Collection Report</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Payment Mode</TableHead>
                      <TableHead>Receipts Count</TableHead>
                      <TableHead>Total Collected</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.paymentCollectionReport.map((r) => (
                      <TableRow key={r.payment_mode}>
                        <TableCell>
                          <Badge variant="secondary">{formatPaymentMode(r.payment_mode)}</Badge>
                        </TableCell>
                        <TableCell>{r.payments_count}</TableCell>
                        <TableCell className="font-mono font-bold">
                          {formatCurrency(r.total_collected)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="outstanding">
            <Card>
              <CardHeader>
                <CardTitle>
                  Outstanding Payment Report ({data.outstandingPaymentsReport.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Boat</TableHead>
                      <TableHead>Buyer</TableHead>
                      <TableHead>Lot</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.outstandingPaymentsReport.map((r) => (
                      <TableRow key={r.transaction_buyer_id}>
                        <TableCell>{r.owner_boat_name}</TableCell>
                        <TableCell>{r.buyer_company_name}</TableCell>
                        <TableCell>{r.transaction_name}</TableCell>
                        <TableCell className="font-mono">
                          {formatCurrency(r.total_amount)}
                        </TableCell>
                        <TableCell className="font-mono">{formatCurrency(r.total_paid)}</TableCell>
                        <TableCell className="font-mono font-bold text-amber-700 dark:text-amber-400">
                          {formatCurrency(r.outstanding_amount)}
                        </TableCell>
                        <TableCell>
                          <PaymentStatusBadge status={r.payment_status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="monthly" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Monthly Business Performance</CardTitle>
                <CardDescription>
                  Gross auction &amp; direct sales value vs collected revenue
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={monthlyConfig} className="h-[280px] w-full">
                  <BarChart data={data.monthlyBusinessPerformance}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={60} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="gross_value" fill="var(--color-gross_value)" radius={4} />
                    <Bar
                      dataKey="collected_amount"
                      fill="var(--color-collected_amount)"
                      radius={4}
                    />
                  </BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead>Registrations</TableHead>
                      <TableHead>Auctions</TableHead>
                      <TableHead>Direct Transactions</TableHead>
                      <TableHead>Gross Value</TableHead>
                      <TableHead>Collected</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.monthlyBusinessPerformance.map((m) => (
                      <TableRow key={m.month}>
                        <TableCell className="font-medium">{m.month}</TableCell>
                        <TableCell>{m.registrations}</TableCell>
                        <TableCell>{m.auctions}</TableCell>
                        <TableCell>{m.transactions}</TableCell>
                        <TableCell className="font-mono">{formatCurrency(m.gross_value)}</TableCell>
                        <TableCell className="font-mono font-semibold">
                          {formatCurrency(m.collected_amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
