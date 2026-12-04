import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Gavel, Receipt, Ship, ShoppingBag, Users, Wallet } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import { RoleBadge } from "@/components/fishreo/FishReoBadges";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { formatCurrency, formatDateTime } from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin/dashboard")({
  head: () => ({
    meta: [{ title: "Super Admin Dashboard — FishReo" }],
  }),
  component: SuperAdminDashboardPage,
});

const roleChartConfig = {
  active: { label: "Active", color: "var(--chart-2)" },
  inactive: { label: "Inactive", color: "var(--chart-5)" },
} satisfies ChartConfig;

const registrationChartConfig = {
  boats: { label: "Boat Users", color: "var(--chart-1)" },
  buyers: { label: "Buyer Users", color: "var(--chart-2)" },
} satisfies ChartConfig;

const auctionChartConfig = {
  auctions: { label: "Total Auctions", color: "var(--chart-1)" },
  completed: { label: "Completed", color: "var(--chart-4)" },
} satisfies ChartConfig;

const txChartConfig = {
  value: { label: "Total Value (₹)", color: "var(--chart-1)" },
  collected: { label: "Collected (₹)", color: "var(--chart-2)" },
} satisfies ChartConfig;

const collectionPieConfig = {
  amount: { label: "Amount (₹)", color: "var(--chart-1)" },
} satisfies ChartConfig;

const PIE_COLORS = ["var(--chart-2)", "var(--chart-3)", "var(--chart-5)"];

function SuperAdminDashboardPage() {
  const adminApi = useSuperAdminApi();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "dashboard"],
    queryFn: () => adminApi.getDashboard(),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <Skeleton key={idx} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Super Admin Dashboard</h1>
        <SuperAdminErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const { userStats, appStats, charts } = data;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Global Platform Overview</h1>
          <p className="text-sm text-muted-foreground">
            Real-time backend analytics across all registered Boat Owners, Buyers, Auctions,
            Transactions, and Payments.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link to="/super-admin/users" search={{ tab: "all" }}>
              <Users className="h-4 w-4" />
              Manage Users
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link to="/super-admin/reports">View Global Reports</Link>
          </Button>
        </div>
      </div>

      {/* User Statistics */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          <Users className="h-4 w-4 text-primary" />
          User Statistics
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Registered Users</CardDescription>
              <CardTitle className="text-2xl font-bold">{userStats.totalRegisteredUsers}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Boats + Buyers platform-wide
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Boat Users</CardDescription>
              <Ship className="h-4 w-4 text-sky-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{userStats.totalBoatUsers}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="text-emerald-600 font-medium">
                  {userStats.activeBoatUsers} active
                </span>{" "}
                ·{" "}
                <span className="text-rose-600 font-medium">
                  {userStats.inactiveBoatUsers} inactive
                </span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Buyer Users</CardDescription>
              <ShoppingBag className="h-4 w-4 text-teal-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{userStats.totalBuyerUsers}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="text-emerald-600 font-medium">
                  {userStats.activeBuyerUsers} active
                </span>{" "}
                ·{" "}
                <span className="text-rose-600 font-medium">
                  {userStats.inactiveBuyerUsers} inactive
                </span>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Recently Registered</CardDescription>
              <Activity className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{userStats.recentlyRegisteredUsers.length}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest onboarded boat &amp; buyer accounts
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Application Statistics */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          <Gavel className="h-4 w-4 text-primary" />
          Application Statistics
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Auctions</CardDescription>
              <Gavel className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{appStats.totalAuctions}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {appStats.activeAuctions} active · {appStats.completedAuctions} completed ·{" "}
                {appStats.cancelledAuctions} cancelled
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Transactions</CardDescription>
              <Receipt className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{appStats.totalTransactions}</div>
              <p className="mt-1 text-xs text-muted-foreground">
                {appStats.fullyPaidTransactions} paid · {appStats.partiallyPaidTransactions} partial
                · {appStats.notPaidTransactions} unpaid
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardDescription>Total Transaction Value</CardDescription>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="font-mono text-2xl font-bold">
                {formatCurrency(appStats.totalTransactionValue)}
              </div>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                Received: {formatCurrency(appStats.totalAmountReceived)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Outstanding Payments</CardDescription>
              <CardTitle className="font-mono text-2xl font-bold text-amber-700 dark:text-amber-400">
                {formatCurrency(appStats.totalOutstandingPayments)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Across {appStats.partiallyPaidTransactions + appStats.notPaidTransactions} open
              transactions
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 5 Analytical Charts */}
      <section className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-6">
          <CardHeader>
            <CardTitle>Boat Users vs Buyer Users</CardTitle>
            <CardDescription>Active and inactive breakdown by role</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={roleChartConfig} className="h-[240px] w-full">
              <BarChart data={charts.roleBreakdown}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="role" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar
                  dataKey="active"
                  stackId="a"
                  fill="var(--color-active)"
                  radius={[0, 0, 4, 4]}
                />
                <Bar
                  dataKey="inactive"
                  stackId="a"
                  fill="var(--color-inactive)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-6">
          <CardHeader>
            <CardTitle>Monthly User Registrations</CardTitle>
            <CardDescription>New Boat Owners and Buyers onboarded per month</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={registrationChartConfig} className="h-[240px] w-full">
              <BarChart data={charts.monthlyRegistrations}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="boats" fill="var(--color-boats)" radius={4} />
                <Bar dataKey="buyers" fill="var(--color-buyers)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-4">
          <CardHeader>
            <CardTitle>Monthly Auctions</CardTitle>
            <CardDescription>Total vs completed auctions</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={auctionChartConfig} className="h-[240px] w-full">
              <BarChart data={charts.monthlyAuctions}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="auctions" fill="var(--color-auctions)" radius={4} />
                <Bar dataKey="completed" fill="var(--color-completed)" radius={4} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-4">
          <CardHeader>
            <CardTitle>Monthly Transactions</CardTitle>
            <CardDescription>Direct sales value vs collected revenue</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={txChartConfig} className="h-[240px] w-full">
              <LineChart data={charts.monthlyTransactions}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={54} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="var(--color-value)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="collected"
                  stroke="var(--color-collected)"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-4">
          <CardHeader>
            <CardTitle>Payment Collection Statistics</CardTitle>
            <CardDescription>Settled vs partial vs outstanding amounts</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={collectionPieConfig} className="h-[240px] w-full">
              <PieChart>
                <ChartTooltip content={<ChartTooltipContent />} />
                <Pie
                  data={charts.paymentCollection}
                  dataKey="amount"
                  nameKey="status"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {charts.paymentCollection.map((entry, idx) => (
                    <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </section>

      {/* Recently Registered Users */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recently Registered Users</CardTitle>
            <CardDescription>Newest Boat Owner and Buyer accounts on FishReo</CardDescription>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/super-admin/users" search={{ tab: "recent" }}>
              View All Recent
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Account</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Email / Mobile</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Registered</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {userStats.recentlyRegisteredUsers.map((u) => (
                <TableRow key={u.user_id}>
                  <TableCell>
                    <p className="font-medium">
                      {u.role === "boat"
                        ? (u.boat_name ?? u.display_name)
                        : (u.buyer_company_name ?? u.display_name)}
                    </p>
                    <p className="text-xs text-muted-foreground">{u.display_name}</p>
                  </TableCell>
                  <TableCell>
                    <RoleBadge role={u.role} />
                  </TableCell>
                  <TableCell>
                    <p className="font-mono text-xs">{u.email}</p>
                    <p className="text-xs text-muted-foreground">{u.mobile}</p>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={u.account_status === "active" ? "secondary" : "destructive"}
                      className="capitalize"
                    >
                      {u.account_status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(u.created_at)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/super-admin/users/$userId" params={{ userId: u.user_id }}>
                        Details
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {userStats.recentlyRegisteredUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                    No registered Boat or Buyer accounts found.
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
