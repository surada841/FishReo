import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  ChevronRight,
  FileText,
  Gavel,
  LayoutDashboard,
  LogOut,
  Moon,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCircle2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { FishReoLogo } from "@/components/fishreo/FishReoBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useFishReo } from "@/context/FishReoContext";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { formatCurrency } from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin")({
  component: SuperAdminShell,
});

function SuperAdminShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isHydrated, cloudRole, impersonation, signOut } = useFishReo();
  const adminApi = useSuperAdminApi();

  const [isDark, setIsDark] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState("");

  useEffect(() => {
    if (typeof document !== "undefined") {
      setIsDark(document.documentElement.classList.contains("dark"));
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isAuthorizedSuperAdmin = isHydrated && cloudRole === "super_admin" && !impersonation;

  const settingsQuery = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "shell-profile"],
    queryFn: () => adminApi.getSettings(),
    enabled: isAuthorizedSuperAdmin,
    retry: false,
  });

  const globalSearchQuery = useQuery({
    queryKey: [
      "super-admin",
      adminApi.isDemoAdmin ? "demo" : "cloud",
      "global-search",
      globalQuery,
    ],
    queryFn: async () => {
      const [users, auctions, transactions] = await Promise.all([
        adminApi.listUsers({ tab: "all", search: globalQuery, page: 1, pageSize: 5 }),
        adminApi.listGlobalAuctions({ status: "all", search: globalQuery, page: 1, pageSize: 5 }),
        adminApi.listGlobalTransactions({
          paymentStatus: "all",
          search: globalQuery,
          page: 1,
          pageSize: 5,
        }),
      ]);
      return { users: users.items, auctions: auctions.items, transactions: transactions.items };
    },
    enabled: isAuthorizedSuperAdmin && searchOpen,
  });

  useEffect(() => {
    if (!isHydrated) return;
    if (impersonation) {
      void navigate({ to: "/dashboard" });
      return;
    }
    if (cloudRole !== "super_admin") {
      void navigate({ to: "/super-admin/login" });
    }
  }, [cloudRole, impersonation, isHydrated, navigate]);

  const toggleTheme = () => {
    if (typeof document === "undefined") return;
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    setIsDark(next);
  };

  const handleLogout = async () => {
    await signOut();
    toast.success("Signed out of Super Admin");
    void navigate({ to: "/super-admin/login" });
  };

  if (!isHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-4">
          <FishReoLogo />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthorizedSuperAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-xl border p-6 text-center space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
          <h2 className="text-lg font-bold">Super Admin Authorization Required</h2>
          <p className="text-sm text-muted-foreground">
            {impersonation
              ? "Exit your active user impersonation session before accessing Super Admin pages."
              : "Direct URL access is blocked. Please authenticate with a verified SUPER_ADMIN account."}
          </p>
          <Button asChild size="sm">
            <Link to={impersonation ? "/dashboard" : "/super-admin/login"}>
              {impersonation ? "Return to User Workspace" : "Open Super Admin Login"}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const adminProfile = settingsQuery.data?.profile;
  const maintenanceBanner = settingsQuery.data?.settings.maintenanceBanner ?? "";

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon" className="print:hidden">
        <SidebarHeader className="p-3">
          <Link to="/super-admin/dashboard" className="flex items-center gap-2 rounded-lg p-1">
            <FishReoLogo light />
          </Link>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Super Admin Console</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/dashboard"}
                    tooltip="Dashboard"
                  >
                    <Link to="/super-admin/dashboard">
                      <LayoutDashboard />
                      <span>Dashboard</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                {/* User Management */}
                <Collapsible defaultOpen className="group/collapsible">
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton tooltip="User Management">
                        <Users />
                        <span>User Management</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/users" search={{ tab: "all" }}>
                              <span>All Users</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/users" search={{ tab: "boat" }}>
                              <span>Boat Users</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/users" search={{ tab: "buyer" }}>
                              <span>Buyer Users</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/users" search={{ tab: "recent" }}>
                              <span>Recently Registered</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>

                {/* Auction Management */}
                <Collapsible defaultOpen className="group/collapsible">
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton tooltip="Auction Management">
                        <Gavel />
                        <span>Auction Management</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/auctions" search={{ status: "all" }}>
                              <span>All Auctions</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/auctions" search={{ status: "active" }}>
                              <span>Active Auctions</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/auctions" search={{ status: "completed" }}>
                              <span>Completed Auctions</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>

                {/* Transaction Management */}
                <Collapsible defaultOpen className="group/collapsible">
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton tooltip="Transaction Management">
                        <Receipt />
                        <span>Transaction Management</span>
                        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <SidebarMenuSub>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/transactions" search={{ status: "all" }}>
                              <span>All Transactions</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/transactions" search={{ status: "fully_paid" }}>
                              <span>Fully Paid</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link
                              to="/super-admin/transactions"
                              search={{ status: "partially_paid" }}
                            >
                              <span>Partially Paid</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                        <SidebarMenuSubItem>
                          <SidebarMenuSubButton asChild>
                            <Link to="/super-admin/transactions" search={{ status: "not_paid" }}>
                              <span>Not Paid</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      </SidebarMenuSub>
                    </CollapsibleContent>
                  </SidebarMenuItem>
                </Collapsible>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/payments"}
                    tooltip="Payment Management"
                  >
                    <Link to="/super-admin/payments">
                      <Wallet />
                      <span>Payment Management</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/reports"}
                    tooltip="Reports & Analytics"
                  >
                    <Link to="/super-admin/reports">
                      <BarChart3 />
                      <span>Reports & Analytics</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/audit-logs"}
                    tooltip="Audit Logs"
                  >
                    <Link to="/super-admin/audit-logs">
                      <FileText />
                      <span>Audit Logs</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/profile"}
                    tooltip="Profile"
                  >
                    <Link to="/super-admin/profile">
                      <UserCircle2 />
                      <span>Profile</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location.pathname === "/super-admin/settings"}
                    tooltip="Settings"
                  >
                    <Link to="/super-admin/settings">
                      <Settings />
                      <span>Settings</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>

                <SidebarMenuItem>
                  <SidebarMenuButton onClick={() => void handleLogout()} tooltip="Logout">
                    <LogOut />
                    <span>Logout</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-3">
          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-2.5 text-sidebar-foreground">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">
                  {adminProfile?.display_name ?? "Super Admin"}
                </p>
                <p className="truncate text-[11px] text-sidebar-foreground/70">
                  {adminProfile?.email ?? "SUPER_ADMIN"}
                </p>
              </div>
              <Badge className="shrink-0 bg-amber-500/20 text-amber-200 border-amber-400/30 text-[10px]">
                ADMIN
              </Badge>
            </div>
          </div>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0 overflow-x-hidden">
        {maintenanceBanner && (
          <div className="border-b bg-amber-500/15 px-3 py-1.5 text-center text-xs font-medium text-amber-900 dark:text-amber-200 sm:px-4 print:hidden">
            {maintenanceBanner}
          </div>
        )}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b bg-background/90 px-3 backdrop-blur-md sm:px-6 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-5" />
            <Badge className="gap-1 border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              SUPER_ADMIN
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="hidden gap-2 text-muted-foreground sm:inline-flex"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-3.5 w-3.5" />
              <span>Global search…</span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 sm:hidden"
              onClick={() => setSearchOpen(true)}
              title="Global search"
            >
              <Search className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => void queryClient.invalidateQueries({ queryKey: ["super-admin"] })}
              title="Refresh data"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={toggleTheme}
              title="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
          <div className="mx-auto w-full max-w-7xl min-w-0">
            <Outlet />
          </div>
        </main>
      </SidebarInset>

      {/* Global Search Dialog */}
      <CommandDialog open={searchOpen} onOpenChange={setSearchOpen}>
        <CommandInput
          placeholder="Search boats, buyers, auctions, transactions…"
          value={globalQuery}
          onValueChange={setGlobalQuery}
        />
        <CommandList>
          <CommandEmpty>No matching FishReo records found.</CommandEmpty>
          {globalSearchQuery.data?.users && globalSearchQuery.data.users.length > 0 && (
            <CommandGroup heading="Users">
              {globalSearchQuery.data.users.map((u) => (
                <CommandItem
                  key={u.user_id}
                  onSelect={() => {
                    setSearchOpen(false);
                    void navigate({
                      to: "/super-admin/users/$userId",
                      params: { userId: u.user_id },
                    });
                  }}
                >
                  <span className="font-medium">
                    {u.role === "boat" ? u.boat_name : u.buyer_company_name}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {u.display_name} · {u.role.toUpperCase()}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {globalSearchQuery.data?.auctions && globalSearchQuery.data.auctions.length > 0 && (
            <CommandGroup heading="Auctions">
              {globalSearchQuery.data.auctions.map((a) => (
                <CommandItem
                  key={a.id}
                  onSelect={() => {
                    setSearchOpen(false);
                    void navigate({ to: "/super-admin/auctions", search: { status: "all" } });
                  }}
                >
                  <span className="font-medium">{a.fish_name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {a.boat_name} · {a.status}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {globalSearchQuery.data?.transactions &&
            globalSearchQuery.data.transactions.length > 0 && (
              <CommandGroup heading="Transactions">
                {globalSearchQuery.data.transactions.map((t) => (
                  <CommandItem
                    key={t.transaction_id}
                    onSelect={() => {
                      setSearchOpen(false);
                      void navigate({
                        to: "/super-admin/transactions",
                        search: { status: "all" },
                      });
                    }}
                  >
                    <span className="font-medium">{t.transaction_name}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {t.owner_boat_name} · {formatCurrency(t.total_amount)}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
        </CommandList>
      </CommandDialog>
    </SidebarProvider>
  );
}
