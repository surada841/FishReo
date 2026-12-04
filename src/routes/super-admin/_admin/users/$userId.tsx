import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  Gavel,
  LogIn,
  Power,
  Receipt,
  Ship,
  ShoppingBag,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  AuctionStatusBadge,
  PaymentStatusBadge,
  RoleBadge,
} from "@/components/fishreo/FishReoBadges";
import { ImpersonateConfirmDialog } from "@/components/super-admin/ImpersonateConfirmDialog";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
import { formatCurrency, formatDateTime, formatKg, formatPaymentMode } from "@/lib/fishreo-types";
import type {
  BoatDetailPayload,
  BuyerDetailPayload,
  ManagedUserRecord,
} from "@/lib/super-admin-types";

export const Route = createFileRoute("/super-admin/_admin/users/$userId")({
  head: () => ({
    meta: [{ title: "Account Details — FishReo Super Admin" }],
  }),
  component: UserDetailPage,
});

function UserDetailPage() {
  const { userId } = Route.useParams();
  const queryClient = useQueryClient();
  const adminApi = useSuperAdminApi();
  const [impersonateUser, setImpersonateUser] = useState<ManagedUserRecord | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "user-detail", userId],
    queryFn: () => adminApi.getUserDetail(userId),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { userId: string; status: "active" | "inactive" }) =>
      adminApi.setUserStatus(vars.userId, vars.status),
    onSuccess: (updated) => {
      toast.success(`Account ${updated.account_status === "active" ? "activated" : "deactivated"}`);
      void queryClient.invalidateQueries({ queryKey: ["super-admin"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not update status");
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/super-admin/users" search={{ tab: "all" }}>
            <ArrowLeft className="h-4 w-4" />
            Back to Users
          </Link>
        </Button>
        <SuperAdminErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  const user = data.kind === "boat" ? data.boat.user : data.buyer.user;
  const accountTitle =
    user.role === "boat"
      ? (user.boat_name ?? user.display_name)
      : (user.buyer_company_name ?? user.display_name);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/super-admin/users" search={{ tab: user.role === "boat" ? "boat" : "buyer" }}>
            <ArrowLeft className="h-4 w-4" />
            Back to {user.role === "boat" ? "Boat Users" : "Buyer Users"}
          </Link>
        </Button>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              statusMutation.mutate({
                userId: user.user_id,
                status: user.account_status === "active" ? "inactive" : "active",
              })
            }
            disabled={statusMutation.isPending}
          >
            <Power className="h-4 w-4" />
            {user.account_status === "active" ? "Deactivate Account" : "Activate Account"}
          </Button>
          <Button size="sm" onClick={() => setImpersonateUser(user)}>
            <LogIn className="h-4 w-4" />
            Login as User
          </Button>
        </div>
      </div>

      {/* Identity Summary Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                {user.role === "boat" ? (
                  <Ship className="h-5 w-5" />
                ) : (
                  <ShoppingBag className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl">{accountTitle}</CardTitle>
                  <RoleBadge role={user.role} />
                  <Badge
                    variant={user.account_status === "active" ? "secondary" : "destructive"}
                    className="capitalize"
                  >
                    {user.account_status}
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  ID: <span className="font-mono text-xs">{user.user_id}</span> · Registered{" "}
                  {formatDateTime(user.created_at)}
                </CardDescription>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">
              {user.role === "boat" ? "Boat Owner" : "Buyer Contact"}
            </p>
            <p className="font-medium">{user.display_name}</p>
          </div>
          {user.role === "boat" && (
            <div>
              <p className="text-xs text-muted-foreground">Boat Licence Number</p>
              <p className="font-mono font-medium">{user.boat_license_number ?? "—"}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-muted-foreground">Email &amp; Mobile</p>
            <p className="font-mono text-xs">{user.email}</p>
            <p className="font-mono text-xs text-muted-foreground">{user.mobile || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Harbour / Address &amp; Last Login</p>
            <p className="text-xs">{user.address ?? "No address listed"}</p>
            <p className="text-xs text-muted-foreground">
              Last login: {user.last_login_at ? formatDateTime(user.last_login_at) : "Never"}
            </p>
          </div>
        </CardContent>
      </Card>

      {data.kind === "boat" ? (
        <BoatAccountDetailSections boat={data.boat} />
      ) : (
        <BuyerAccountDetailSections buyer={data.buyer} />
      )}

      <ImpersonateConfirmDialog
        user={impersonateUser}
        open={Boolean(impersonateUser)}
        onOpenChange={(open) => !open && setImpersonateUser(null)}
      />
    </div>
  );
}

function BoatAccountDetailSections({ boat }: { boat: BoatDetailPayload }) {
  const activeAuctions = boat.auctions.filter((a) => a.status === "active");
  const completedAuctions = boat.auctions.filter((a) => a.status === "completed");

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Transaction Amount</CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatCurrency(boat.totals.totalTransactionAmount)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Payments Received</CardDescription>
            <CardTitle className="font-mono text-2xl text-emerald-700 dark:text-emerald-400">
              {formatCurrency(boat.totals.totalPaymentsReceived)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Outstanding Payments</CardDescription>
            <CardTitle className="font-mono text-2xl text-amber-700 dark:text-amber-400">
              {formatCurrency(boat.totals.outstandingPayments)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Auctions (Active / Completed)</CardDescription>
            <CardTitle className="text-2xl">
              {boat.totals.activeAuctionsCount} / {boat.totals.completedAuctionsCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="auctions">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="auctions" className="gap-1.5">
            <Gavel className="h-3.5 w-3.5" />
            All Auctions ({boat.auctions.length})
          </TabsTrigger>
          <TabsTrigger value="active-auctions">Active ({activeAuctions.length})</TabsTrigger>
          <TabsTrigger value="completed-auctions">
            Completed ({completedAuctions.length})
          </TabsTrigger>
          <TabsTrigger value="transactions" className="gap-1.5">
            <Receipt className="h-3.5 w-3.5" />
            Direct Transactions ({boat.transactions.length})
          </TabsTrigger>
          <TabsTrigger value="fishermen" className="gap-1.5">
            <Users className="h-3.5 w-3.5" />
            Fishermen ({boat.fishermen.length})
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Activity History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="auctions">
          <BoatAuctionsTable rows={boat.auctions} />
        </TabsContent>
        <TabsContent value="active-auctions">
          <BoatAuctionsTable rows={activeAuctions} />
        </TabsContent>
        <TabsContent value="completed-auctions">
          <BoatAuctionsTable rows={completedAuctions} />
        </TabsContent>

        <TabsContent value="transactions">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Transaction</TableHead>
                    <TableHead>Species</TableHead>
                    <TableHead>Sold / Total</TableHead>
                    <TableHead>Total Amount</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Outstanding</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {boat.transactions.map((t) => (
                    <TableRow key={t.transaction_id}>
                      <TableCell className="font-medium">{t.transaction_name}</TableCell>
                      <TableCell>{t.fish_name}</TableCell>
                      <TableCell>
                        {formatKg(t.sold_kg)} / {formatKg(t.total_kg)}
                      </TableCell>
                      <TableCell className="font-mono">{formatCurrency(t.total_amount)}</TableCell>
                      <TableCell className="font-mono">{formatCurrency(t.total_paid)}</TableCell>
                      <TableCell className="font-mono font-semibold">
                        {formatCurrency(t.outstanding_amount)}
                      </TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={t.payment_status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fishermen">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fisherman</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>Catch Details</TableHead>
                    <TableHead>Kg Contributed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {boat.fishermen.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">{f.name}</TableCell>
                      <TableCell className="font-mono text-xs">{f.mobile}</TableCell>
                      <TableCell>{f.catch_details ?? "Crew"}</TableCell>
                      <TableCell>{f.kg_contributed ? formatKg(f.kg_contributed) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <ActivityTimeline rows={boat.activityHistory} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function BoatAuctionsTable({ rows }: { rows: BoatDetailPayload["auctions"] }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Auction</TableHead>
              <TableHead>Weight</TableHead>
              <TableHead>Starting</TableHead>
              <TableHead>Winning Price</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Ends At</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <p className="font-medium">{a.fish_name}</p>
                  <p className="text-xs text-muted-foreground">{a.auction_name ?? a.id}</p>
                </TableCell>
                <TableCell>{formatKg(a.estimated_quantity_kg)}</TableCell>
                <TableCell className="font-mono">{formatCurrency(a.starting_price)}</TableCell>
                <TableCell className="font-mono font-semibold">
                  {a.winning_price ? formatCurrency(a.winning_price) : "—"}
                </TableCell>
                <TableCell>
                  <AuctionStatusBadge status={a.status} endsAt={a.ends_at} />
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatDateTime(a.ends_at)}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-6 text-center text-muted-foreground">
                  No auctions in this category.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function BuyerAccountDetailSections({ buyer }: { buyer: BuyerDetailPayload }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Purchased KG</CardDescription>
            <CardTitle className="text-2xl">{formatKg(buyer.totals.totalPurchasedKg)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Purchase Value</CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatCurrency(buyer.totals.totalPurchaseValue)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Auctions Won / Lost</CardDescription>
            <CardTitle className="text-2xl">
              {buyer.auctionsWon.length} / {buyer.auctionsLost.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Outstanding Balance</CardDescription>
            <CardTitle className="font-mono text-2xl text-amber-700 dark:text-amber-400">
              {formatCurrency(buyer.totals.outstandingAmount)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="active-bids">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="active-bids">Active Bids ({buyer.activeBids.length})</TabsTrigger>
          <TabsTrigger value="bid-history">Bid History ({buyer.bidHistory.length})</TabsTrigger>
          <TabsTrigger value="won-lost">
            Won ({buyer.auctionsWon.length}) / Lost ({buyer.auctionsLost.length})
          </TabsTrigger>
          <TabsTrigger value="purchases">Purchase History ({buyer.purchases.length})</TabsTrigger>
          <TabsTrigger value="payments" className="gap-1.5">
            <Wallet className="h-3.5 w-3.5" />
            Payments ({buyer.payments.length})
          </TabsTrigger>
          <TabsTrigger value="activity">Login &amp; Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="active-bids">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fish Species</TableHead>
                    <TableHead>Boat</TableHead>
                    <TableHead>Bid Amount</TableHead>
                    <TableHead>Ends At</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {buyer.activeBids.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-medium">{b.fish_name}</TableCell>
                      <TableCell>{b.boat_name}</TableCell>
                      <TableCell className="font-mono font-semibold">
                        {formatCurrency(b.amount)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(b.ends_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {buyer.activeBids.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="py-6 text-center text-muted-foreground">
                        No active bids right now.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bid-history">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Species</TableHead>
                    <TableHead>Boat</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {buyer.bidHistory.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-medium">{b.fish_name}</TableCell>
                      <TableCell>{b.boat_name}</TableCell>
                      <TableCell className="font-mono">{formatCurrency(b.amount)}</TableCell>
                      <TableCell>
                        <Badge variant={b.won ? "default" : "secondary"}>
                          {b.won ? "Won" : b.auction_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(b.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="won-lost">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Auctions Won ({buyer.auctionsWon.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {buyer.auctionsWon.map((a) => (
                  <div key={a.id} className="flex justify-between rounded-lg border p-3 text-sm">
                    <span>{a.fish_name}</span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(a.winning_price ?? a.starting_price)}
                    </span>
                  </div>
                ))}
                {buyer.auctionsWon.length === 0 && (
                  <p className="text-xs text-muted-foreground">No auctions won.</p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Auctions Lost ({buyer.auctionsLost.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {buyer.auctionsLost.map((a) => (
                  <div key={a.id} className="flex justify-between rounded-lg border p-3 text-sm">
                    <span>{a.fish_name}</span>
                    <span className="text-xs text-muted-foreground">
                      Winner: {a.winner_name ?? "Other Buyer"}
                    </span>
                  </div>
                ))}
                {buyer.auctionsLost.length === 0 && (
                  <p className="text-xs text-muted-foreground">No lost auctions recorded.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="purchases">
          <Card>
            <CardContent className="pt-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lot / Boat</TableHead>
                    <TableHead>Species</TableHead>
                    <TableHead>KG</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Paid</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {buyer.purchases.map((p) => (
                    <TableRow key={p.transaction_buyer_id}>
                      <TableCell>
                        <p className="font-medium">{p.transaction_name}</p>
                        <p className="text-xs text-muted-foreground">{p.owner_boat_name}</p>
                      </TableCell>
                      <TableCell>{p.fish_name}</TableCell>
                      <TableCell>{formatKg(p.purchased_kg)}</TableCell>
                      <TableCell className="font-mono">{formatCurrency(p.total_amount)}</TableCell>
                      <TableCell className="font-mono">{formatCurrency(p.total_paid)}</TableCell>
                      <TableCell>
                        <PaymentStatusBadge status={p.payment_status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="pt-6">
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
                  {buyer.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(p.created_at)}
                      </TableCell>
                      <TableCell>{formatPaymentMode(p.payment_mode)}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {p.reference_number ?? "—"}
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {formatCurrency(p.amount)}
                      </TableCell>
                      <TableCell className="text-xs">{p.notes ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <ActivityTimeline rows={buyer.activityHistory} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ActivityTimeline({
  rows,
}: {
  rows: Array<{ id: string; type: string; title: string; description: string; timestamp: string }>;
}) {
  return (
    <Card>
      <CardContent className="pt-6 space-y-3">
        {rows.map((item) => (
          <div
            key={item.id}
            className="flex items-start justify-between gap-3 rounded-lg border p-3"
          >
            <div>
              <p className="text-sm font-medium capitalize">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatDateTime(item.timestamp)}
            </span>
          </div>
        ))}
        {rows.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No activity recorded yet.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
