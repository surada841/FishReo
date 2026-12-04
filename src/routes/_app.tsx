import { useEffect, useState } from "react";
import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  BarChart3,
  Cloud,
  DatabaseBackup,
  Fish,
  Gavel,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Moon,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Ship,
  ShoppingBag,
  Sun,
  Undo2,
  UserCircle2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { FishReoLogo, RoleBadge } from "@/components/fishreo/FishReoBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { useFishReo } from "@/context/FishReoContext";

export const Route = createFileRoute("/_app")({
  component: AuthenticatedAppShell,
});

function AuthenticatedAppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isHydrated,
    isLoading,
    authMode,
    cloudRole,
    impersonation,
    currentUser,
    demoAccounts,
    auctions,
    transactionBuyerSummaries,
    loginDemo,
    returnToSuperAdmin,
    signOut,
    resetSampleData,
    refreshWorkspace,
  } = useFishReo();

  const [isDark, setIsDark] = useState(false);
  const [returningAdmin, setReturningAdmin] = useState(false);

  useEffect(() => {
    if (typeof document !== "undefined") {
      setIsDark(document.documentElement.classList.contains("dark"));
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (cloudRole === "super_admin" && !impersonation) {
      void navigate({ to: "/super-admin/dashboard" });
      return;
    }
    if (!currentUser) {
      void navigate({ to: "/" });
    }
  }, [cloudRole, currentUser, impersonation, isHydrated, navigate]);

  const handleReturnToSuperAdmin = async () => {
    setReturningAdmin(true);
    try {
      await returnToSuperAdmin();
      toast.success("Returned to Super Admin session");
      void navigate({ to: "/super-admin/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not restore Super Admin session");
    } finally {
      setReturningAdmin(false);
    }
  };

  const toggleTheme = () => {
    if (typeof document === "undefined") return;
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    setIsDark(next);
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

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="text-center space-y-3">
          <p className="text-sm text-muted-foreground">Redirecting to FishReo sign-in…</p>
          <Button asChild size="sm">
            <Link to="/">Open Sign In</Link>
          </Button>
        </div>
      </div>
    );
  }

  const isBoat = currentUser.role === "boat";
  const nowMs = Date.now();
  const actionableAuctionsCount = isBoat
    ? auctions.filter(
        (a) =>
          a.boat_user_id === currentUser.user_id &&
          a.status === "active" &&
          new Date(a.ends_at).getTime() <= nowMs,
      ).length +
      auctions.filter((a) => a.boat_user_id === currentUser.user_id && a.status === "active").length
    : auctions.filter((a) => a.status === "active" && new Date(a.ends_at).getTime() > nowMs).length;

  const openDuesCount = transactionBuyerSummaries.filter(
    (tb) => tb.payment_status !== "fully_paid",
  ).length;

  const boatNav = [
    { to: "/dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
    {
      to: "/auctions" as const,
      label: "Auctions",
      icon: Gavel,
      badge: actionableAuctionsCount > 0 ? String(actionableAuctionsCount) : undefined,
    },
    { to: "/sales" as const, label: "Direct Sales", icon: Fish },
    { to: "/fishermen" as const, label: "Fishermen", icon: Users },
    {
      to: "/payments" as const,
      label: "Payments",
      icon: Wallet,
      badge: openDuesCount > 0 ? String(openDuesCount) : undefined,
    },
    { to: "/history" as const, label: "Sales History", icon: History },
    { to: "/reports" as const, label: "Reports", icon: BarChart3 },
    { to: "/profile" as const, label: "Boat & Account", icon: UserCircle2 },
  ];

  const buyerNav = [
    { to: "/dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
    {
      to: "/auctions" as const,
      label: "Live Auctions",
      icon: Gavel,
      badge: actionableAuctionsCount > 0 ? String(actionableAuctionsCount) : undefined,
    },
    { to: "/sales" as const, label: "Direct Purchases", icon: Receipt },
    {
      to: "/payments" as const,
      label: "Payments & Dues",
      icon: Wallet,
      badge: openDuesCount > 0 ? String(openDuesCount) : undefined,
    },
    { to: "/history" as const, label: "Purchase History", icon: History },
    { to: "/reports" as const, label: "Reports", icon: BarChart3 },
    { to: "/profile" as const, label: "Company & Account", icon: UserCircle2 },
  ];

  const navItems = isBoat ? boatNav : buyerNav;

  const currentPageLabel =
    navItems.find((item) => location.pathname.startsWith(item.to))?.label ??
    (location.pathname.startsWith("/auctions/") ? "Auction Room" : "Workspace");

  const handleSwitchDemoAccount = (userId: string, label: string) => {
    loginDemo(userId);
    toast.success(`Switched role view to ${label}`);
  };

  const handleSignOut = async () => {
    await signOut();
    toast.success("Signed out of FishReo");
    void navigate({ to: "/" });
  };

  const handleResetDemo = () => {
    resetSampleData();
    toast.success("Sample data reset to fresh harbour defaults");
  };

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="p-3">
          <Link to="/dashboard" className="flex items-center gap-2 rounded-lg p-1">
            <FishReoLogo light />
          </Link>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{isBoat ? "Boat Operations" : "Buyer Desk"}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.to === "/auctions"
                      ? location.pathname === "/auctions" ||
                        location.pathname.startsWith("/auctions/")
                      : location.pathname === item.to;
                  return (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                        <Link to={item.to}>
                          <Icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.badge && <SidebarMenuBadge>{item.badge}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-3 space-y-2">
          {authMode === "demo" && !impersonation && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-between border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent/80"
                >
                  <span className="flex items-center gap-1.5 truncate text-xs">
                    <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Switch Demo Role</span>
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-64">
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Instant Demo Role Logins
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {demoAccounts.map((acc) => {
                  const isCurrent = acc.user_id === currentUser.user_id;
                  const title =
                    acc.role === "boat"
                      ? (acc.boat_name ?? acc.display_name)
                      : (acc.buyer_company_name ?? acc.display_name);
                  return (
                    <DropdownMenuItem
                      key={acc.user_id}
                      onClick={() => handleSwitchDemoAccount(acc.user_id, title)}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {acc.role === "boat" ? (
                          <Ship className="h-4 w-4 shrink-0 text-sky-600" />
                        ) : (
                          <ShoppingBag className="h-4 w-4 shrink-0 text-teal-600" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">{title}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {acc.display_name} · {acc.role === "boat" ? "Boat" : "Buyer"}
                          </p>
                        </div>
                      </div>
                      {isCurrent && (
                        <Badge variant="secondary" className="text-[10px]">
                          Active
                        </Badge>
                      )}
                    </DropdownMenuItem>
                  );
                })}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleResetDemo} className="gap-2 text-xs">
                  <DatabaseBackup className="h-3.5 w-3.5" />
                  Reset Sample Data
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-2.5 text-sidebar-foreground">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">
                  {isBoat
                    ? (currentUser.boat_name ?? currentUser.display_name)
                    : (currentUser.buyer_company_name ?? currentUser.display_name)}
                </p>
                <p className="truncate text-[11px] text-sidebar-foreground/70">
                  {currentUser.display_name}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                onClick={handleSignOut}
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0 overflow-x-hidden">
        {impersonation && (
          <div
            role="status"
            data-testid="impersonation-banner"
            className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs backdrop-blur-md sm:px-6 sm:text-sm"
          >
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <span className="font-semibold text-amber-950 dark:text-amber-100">
                Logged in as {impersonation.targetDisplayName} – Super Admin Access
              </span>
              <Badge
                variant="outline"
                className="hidden border-amber-600/40 text-xs sm:inline-flex"
              >
                {impersonation.targetAccountLabel} ({impersonation.targetRole})
              </Badge>
            </div>
            <Button
              size="sm"
              variant="default"
              className="h-8 bg-amber-700 text-white hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500"
              onClick={() => void handleReturnToSuperAdmin()}
              disabled={returningAdmin}
            >
              <Undo2 className="h-3.5 w-3.5" />
              {returningAdmin ? "Restoring…" : "Return to Super Admin"}
            </Button>
          </div>
        )}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b bg-background/90 px-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-5" />
            <h1 className="truncate text-sm font-semibold sm:text-base">{currentPageLabel}</h1>
          </div>

          <div className="flex items-center gap-2">
            <RoleBadge role={currentUser.role} />
            <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
              {authMode === "cloud" ? (
                <>
                  <Cloud className="h-3 w-3 text-emerald-600" />
                  Cloud Live
                </>
              ) : (
                <>
                  <Layers className="h-3 w-3 text-primary" />
                  Demo Data
                </>
              )}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => void refreshWorkspace()}
              disabled={isLoading}
              title="Refresh data"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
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
    </SidebarProvider>
  );
}
