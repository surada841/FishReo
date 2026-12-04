import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpDown,
  CheckCircle2,
  Eye,
  LogIn,
  Pencil,
  Power,
  Search,
  Ship,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { RoleBadge } from "@/components/fishreo/FishReoBadges";
import { ImpersonateConfirmDialog } from "@/components/super-admin/ImpersonateConfirmDialog";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { formatDateTime } from "@/lib/fishreo-types";
import type {
  AccountStatus,
  ManagedUserRecord,
  UpdateManagedUserInput,
} from "@/lib/super-admin-types";

type UserTab = "all" | "boat" | "buyer" | "recent";

export const Route = createFileRoute("/super-admin/_admin/users/")({
  validateSearch: (search: Record<string, unknown>): { tab?: UserTab | undefined } => {
    const raw = search["tab"];
    if (raw === "boat" || raw === "buyer" || raw === "recent" || raw === "all") {
      return { tab: raw };
    }
    return { tab: "boat" };
  },
  head: () => ({
    meta: [{ title: "User Management — FishReo Super Admin" }],
  }),
  component: UserManagementPage,
});

function UserManagementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const adminApi = useSuperAdminApi();
  const { tab = "boat" } = Route.useSearch();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AccountStatus>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<"created_at" | "name" | "status" | "last_login">(
    "created_at",
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const [impersonateTarget, setImpersonateTarget] = useState<ManagedUserRecord | null>(null);
  const [statusTarget, setStatusTarget] = useState<ManagedUserRecord | null>(null);
  const [editTarget, setEditTarget] = useState<ManagedUserRecord | null>(null);

  // Edit user form state
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editMobile, setEditMobile] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editBoatName, setEditBoatName] = useState("");
  const [editLicense, setEditLicense] = useState("");
  const [editOwnerName, setEditOwnerName] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editBuyerName, setEditBuyerName] = useState("");

  const queryParams = {
    tab,
    search: search || undefined,
    status: statusFilter,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    sortBy,
    sortDir,
    page,
    pageSize: 10,
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "users", queryParams],
    queryFn: () => adminApi.listUsers(queryParams),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { userId: string; status: AccountStatus }) =>
      adminApi.setUserStatus(vars.userId, vars.status),
    onSuccess: (updated) => {
      toast.success(
        `${updated.display_name}'s account ${updated.account_status === "active" ? "activated" : "deactivated"}`,
      );
      setStatusTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["super-admin"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not change account status");
    },
  });

  const editMutation = useMutation({
    mutationFn: (input: UpdateManagedUserInput) => adminApi.updateUser(input),
    onSuccess: (updated) => {
      toast.success(`Updated profile for ${updated.display_name}`);
      setEditTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["super-admin"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not update user");
    },
  });

  const openEditModal = (u: ManagedUserRecord) => {
    setEditTarget(u);
    setEditDisplayName(u.display_name);
    setEditMobile(u.mobile);
    setEditAddress(u.address ?? "");
    setEditBoatName(u.boat_name ?? "");
    setEditLicense(u.boat_license_number ?? "");
    setEditOwnerName(u.owner_name ?? "");
    setEditCompany(u.buyer_company_name ?? "");
    setEditBuyerName(u.buyer_name ?? "");
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    editMutation.mutate({
      user_id: editTarget.user_id,
      display_name: editDisplayName,
      mobile: editMobile,
      address: editAddress || undefined,
      boat_name: editTarget.role === "boat" ? editBoatName : undefined,
      boat_license_number: editTarget.role === "boat" ? editLicense : undefined,
      owner_name: editTarget.role === "boat" ? editOwnerName : undefined,
      buyer_company_name: editTarget.role === "buyer" ? editCompany : undefined,
      buyer_name: editTarget.role === "buyer" ? editBuyerName : undefined,
    });
  };

  const setTab = (next: string) => {
    setPage(1);
    void navigate({
      to: "/super-admin/users",
      search: { tab: next as UserTab },
    });
  };

  const toggleSort = (col: "created_at" | "name" | "status" | "last_login") => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const users = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
        <p className="text-sm text-muted-foreground">
          Manage all Boat Owners and Seafood Buyers, inspect activity, edit accounts, or launch
          secure Login as User impersonation.
        </p>
      </div>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="boat" className="gap-1.5">
            <Ship className="h-3.5 w-3.5" />
            Boat Users
          </TabsTrigger>
          <TabsTrigger value="buyer" className="gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5" />
            Buyer Users
          </TabsTrigger>
          <TabsTrigger value="all">All Users</TabsTrigger>
          <TabsTrigger value="recent">Recently Registered</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Filters Bar */}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search ID, boat, company, email, mobile…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>

          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v as "all" | AccountStatus);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Account Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active Only</SelectItem>
              <SelectItem value="inactive">Inactive Only</SelectItem>
            </SelectContent>
          </Select>

          <Input
            type="date"
            aria-label="Registered From"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="date"
            aria-label="Registered To"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {error && <SuperAdminErrorState error={error} onRetry={() => void refetch()} />}

      {/* Users Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>
              {tab === "boat"
                ? "Boat Users Directory"
                : tab === "buyer"
                  ? "Buyer Users Directory"
                  : tab === "recent"
                    ? "Recently Registered Users (30d)"
                    : "All Platform Users"}
            </CardTitle>
            <CardDescription>
              {data
                ? `${data.total} user record${data.total === 1 ? "" : "s"} matched`
                : "Loading…"}
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => toggleSort("name")}
            className="gap-1 text-xs"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Sort: {sortBy} ({sortDir})
          </Button>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {tab === "boat" ? "Boat ID" : tab === "buyer" ? "Buyer ID" : "User ID"}
                </TableHead>
                {tab === "boat" ? (
                  <>
                    <TableHead>
                      <button
                        type="button"
                        className="font-medium hover:underline cursor-pointer"
                        onClick={() => toggleSort("name")}
                      >
                        Boat Name
                      </button>
                    </TableHead>
                    <TableHead>Licence Number</TableHead>
                    <TableHead>Owner Name</TableHead>
                  </>
                ) : tab === "buyer" ? (
                  <>
                    <TableHead>
                      <button
                        type="button"
                        className="font-medium hover:underline cursor-pointer"
                        onClick={() => toggleSort("name")}
                      >
                        Company Name
                      </button>
                    </TableHead>
                    <TableHead>Buyer Name</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead>Role</TableHead>
                    <TableHead>Vessel / Company</TableHead>
                    <TableHead>Contact Name</TableHead>
                  </>
                )}
                <TableHead>Mobile</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>
                  <button
                    type="button"
                    className="font-medium hover:underline cursor-pointer"
                    onClick={() => toggleSort("created_at")}
                  >
                    Registered
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    className="font-medium hover:underline cursor-pointer"
                    onClick={() => toggleSort("status")}
                  >
                    Status
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    className="font-medium hover:underline cursor-pointer"
                    onClick={() => toggleSort("last_login")}
                  >
                    Last Login
                  </button>
                </TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                    Loading user records from backend…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading &&
                users.map((u) => (
                  <TableRow key={u.user_id}>
                    <TableCell className="font-mono text-xs" title={u.user_id}>
                      {u.user_id.slice(0, 8)}…
                    </TableCell>
                    {tab === "boat" ? (
                      <>
                        <TableCell className="font-semibold">{u.boat_name ?? "—"}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {u.boat_license_number ?? "—"}
                        </TableCell>
                        <TableCell>{u.owner_name ?? u.display_name}</TableCell>
                      </>
                    ) : tab === "buyer" ? (
                      <>
                        <TableCell className="font-semibold">
                          {u.buyer_company_name ?? "—"}
                        </TableCell>
                        <TableCell>{u.buyer_name ?? u.display_name}</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>
                          <RoleBadge role={u.role} />
                        </TableCell>
                        <TableCell className="font-semibold">
                          {u.role === "boat" ? u.boat_name : u.buyer_company_name}
                        </TableCell>
                        <TableCell>{u.display_name}</TableCell>
                      </>
                    )}
                    <TableCell className="font-mono text-xs">{u.mobile || "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{u.email}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(u.created_at)}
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
                      {u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button size="icon" variant="ghost" title="View User Details" asChild>
                          <Link to="/super-admin/users/$userId" params={{ userId: u.user_id }}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title="Edit User"
                          onClick={() => openEditModal(u)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={
                            u.account_status === "active"
                              ? "Deactivate Account"
                              : "Activate Account"
                          }
                          onClick={() => setStatusTarget(u)}
                        >
                          <Power
                            className={`h-4 w-4 ${
                              u.account_status === "active" ? "text-amber-600" : "text-emerald-600"
                            }`}
                          />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1"
                          onClick={() => setImpersonateTarget(u)}
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          Login as User
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="py-8 text-center text-muted-foreground">
                    No matching users found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {/* Pagination */}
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

      {/* Edit User Modal */}
      <Dialog open={Boolean(editTarget)} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit User Account</DialogTitle>
            <DialogDescription>
              {editTarget?.email} · {editTarget?.role.toUpperCase()}
            </DialogDescription>
          </DialogHeader>
          {editTarget && (
            <form onSubmit={handleEditSubmit} className="space-y-4">
              {editTarget.role === "boat" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Boat Name *</Label>
                    <Input
                      value={editBoatName}
                      onChange={(e) => setEditBoatName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Boat Licence Number *</Label>
                    <Input
                      value={editLicense}
                      onChange={(e) => setEditLicense(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Owner Name *</Label>
                    <Input
                      value={editOwnerName}
                      onChange={(e) => {
                        setEditOwnerName(e.target.value);
                        setEditDisplayName(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="grid gap-3">
                  <div className="space-y-1.5">
                    <Label>Buyer Company Name *</Label>
                    <Input
                      value={editCompany}
                      onChange={(e) => setEditCompany(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Buyer Contact Name *</Label>
                    <Input
                      value={editBuyerName}
                      onChange={(e) => {
                        setEditBuyerName(e.target.value);
                        setEditDisplayName(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Display Name *</Label>
                  <Input
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Mobile Number *</Label>
                  <Input
                    value={editMobile}
                    onChange={(e) => setEditMobile(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Address</Label>
                <Input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={editMutation.isPending}>
                  {editMutation.isPending ? "Saving…" : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Activate / Deactivate Confirmation */}
      <AlertDialog open={Boolean(statusTarget)} onOpenChange={(o) => !o && setStatusTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {statusTarget?.account_status === "active"
                ? "Deactivate User Account?"
                : "Activate User Account?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {statusTarget?.account_status === "active"
                ? `Deactivating ${statusTarget.display_name} (${statusTarget.email}) blocks normal sign-in and records an audit event.`
                : `Activating ${statusTarget?.display_name} restores normal account access and logs the action.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!statusTarget) return;
                statusMutation.mutate({
                  userId: statusTarget.user_id,
                  status: statusTarget.account_status === "active" ? "inactive" : "active",
                });
              }}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Login as User Confirmation */}
      <ImpersonateConfirmDialog
        user={impersonateTarget}
        open={Boolean(impersonateTarget)}
        onOpenChange={(open) => !open && setImpersonateTarget(null)}
      />
    </div>
  );
}
