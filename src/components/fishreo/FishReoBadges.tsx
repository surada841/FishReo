import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Anchor, Building2, Clock, ShieldAlert, Ship, ShoppingBag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  formatPaymentStatus,
  getTimeRemaining,
  type AccountRole,
  type AuctionStatus,
  type PaymentStatus,
} from "@/lib/fishreo-types";
import { cn } from "@/lib/utils";

export function FishReoLogo({
  compact = false,
  light = false,
}: {
  compact?: boolean;
  light?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm",
          light
            ? "bg-white/15 text-white ring-1 ring-white/25"
            : "bg-primary text-primary-foreground",
        )}
      >
        <Anchor className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={cn(
              "block text-base font-extrabold tracking-tight",
              light ? "text-white" : "text-foreground",
            )}
          >
            FishReo
          </span>
          <span
            className={cn(
              "block text-[11px] font-medium tracking-wide uppercase",
              light ? "text-white/70" : "text-muted-foreground",
            )}
          >
            Harbour Exchange
          </span>
        </div>
      )}
    </div>
  );
}

export function RoleBadge({ role }: { role: AccountRole }) {
  if (role === "boat") {
    return (
      <Badge className="gap-1 border-sky-500/30 bg-sky-500/12 text-sky-700 hover:bg-sky-500/18 dark:text-sky-300">
        <Ship className="h-3 w-3" />
        Boat Owner
      </Badge>
    );
  }
  return (
    <Badge className="gap-1 border-teal-500/30 bg-teal-500/12 text-teal-700 hover:bg-teal-500/18 dark:text-teal-300">
      <ShoppingBag className="h-3 w-3" />
      Seafood Buyer
    </Badge>
  );
}

export function AuctionStatusBadge({ status, endsAt }: { status: AuctionStatus; endsAt: string }) {
  const isPastEnd = new Date(endsAt).getTime() <= Date.now();

  if (status === "active" && isPastEnd) {
    return (
      <Badge className="border-amber-500/35 bg-amber-500/15 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300">
        Awaiting Confirmation
      </Badge>
    );
  }

  switch (status) {
    case "active":
      return (
        <Badge className="gap-1.5 border-emerald-500/35 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Live Auction
        </Badge>
      );
    case "completed":
      return (
        <Badge className="border-sky-500/30 bg-sky-500/12 text-sky-800 hover:bg-sky-500/18 dark:text-sky-300">
          Completed
        </Badge>
      );
    case "draft":
      return <Badge variant="secondary">Draft</Badge>;
    case "cancelled":
      return (
        <Badge variant="outline" className="border-destructive/40 text-destructive">
          Cancelled
        </Badge>
      );
  }
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  switch (status) {
    case "fully_paid":
      return (
        <Badge className="border-emerald-500/35 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300">
          {formatPaymentStatus(status)}
        </Badge>
      );
    case "partially_paid":
      return (
        <Badge className="border-amber-500/35 bg-amber-500/15 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300">
          {formatPaymentStatus(status)}
        </Badge>
      );
    case "not_paid":
      return (
        <Badge className="border-rose-500/35 bg-rose-500/12 text-rose-700 hover:bg-rose-500/18 dark:text-rose-300">
          {formatPaymentStatus(status)}
        </Badge>
      );
  }
}

export function AuctionCountdown({
  endsAt,
  status,
  className,
}: {
  endsAt: string;
  status: AuctionStatus;
  className?: string;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    if (status !== "active") return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [status, endsAt]);

  if (status !== "active") {
    return (
      <span
        className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}
      >
        <Clock className="h-3.5 w-3.5" />
        {status === "completed" ? "Closed" : status === "cancelled" ? "Cancelled" : "Not published"}
      </span>
    );
  }

  if (nowMs === null) {
    return (
      <span
        className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground", className)}
      >
        <Clock className="h-3.5 w-3.5" />
        Checking timer…
      </span>
    );
  }

  const remaining = getTimeRemaining(endsAt, nowMs);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-xs font-medium",
        remaining.isEnded
          ? "text-amber-700 dark:text-amber-400"
          : "text-emerald-700 dark:text-emerald-400",
        className,
      )}
    >
      <Clock className="h-3.5 w-3.5" />
      {remaining.isEnded ? "Bidding ended" : remaining.label}
    </span>
  );
}

export function RoleAccessGuard({
  requiredRole,
  featureName,
}: {
  requiredRole: AccountRole;
  featureName: string;
}) {
  return (
    <div className="mx-auto max-w-lg py-12">
      <Card className="border-amber-500/30">
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <CardTitle>
            {featureName} is restricted to {requiredRole === "boat" ? "Boat Owner" : "Buyer"}{" "}
            accounts
          </CardTitle>
          <CardDescription>
            FishReo keeps boat seller tools and seafood buyer tools separated. Switch to a{" "}
            {requiredRole === "boat" ? "Boat Owner" : "Buyer"} demo account in the sidebar or return
            to your dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/dashboard">Back to Dashboard</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/auctions">View Live Auctions</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

export function AccountIdentityPill({
  name,
  subtitle,
  role,
}: {
  name: string;
  subtitle: string;
  role: AccountRole;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {role === "boat" ? <Ship className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
      </div>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-semibold text-foreground">{name}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}
