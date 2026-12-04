import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Gavel,
  Plus,
  ReceiptText,
  Rocket,
  Scale,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AuctionCountdown, AuctionStatusBadge } from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useFishReo } from "@/context/FishReoContext";
import {
  createAuctionSchema,
  formatCurrency,
  formatDateTime,
  formatKg,
  getAuctionPricingSummary,
} from "@/lib/fishreo-types";
import { buildAuctionSettlementReceipt } from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/auctions/")({
  head: () => ({
    meta: [{ title: "Auctions — FishReo" }],
  }),
  component: AuctionsPage,
});

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function AuctionsPage() {
  const {
    currentUser,
    authMode,
    auctions,
    bids,
    auctionPayments,
    createAuction,
    publishAuction,
    confirmAuction,
    cancelAuction,
  } = useFishReo();

  const [filterTab, setFilterTab] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  // Create auction form state (per-kg reserve & expected catch weight)
  const [auctionName, setAuctionName] = useState("");
  const [fishName, setFishName] = useState("");
  const [quantityKg, setQuantityKg] = useState("200");
  const [startingPrice, setStartingPrice] = useState("350");
  const [bidIncrement, setBidIncrement] = useState("10");
  const [description, setDescription] = useState("");
  const [endsAt, setEndsAt] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 4 * 3_600_000)),
  );
  const [publishNow, setPublishNow] = useState(true);

  const isBoat = currentUser?.role === "boat";
  const nowMs = Date.now();

  const filteredAuctions = useMemo(() => {
    return auctions.filter((a) => {
      const endMs = new Date(a.ends_at).getTime();
      const isEnded = endMs <= nowMs;

      if (filterTab === "live" && !(a.status === "active" && !isEnded)) return false;
      if (filterTab === "awaiting" && !(a.status === "active" && isEnded)) return false;
      if (filterTab === "completed" && a.status !== "completed") return false;
      if (filterTab === "draft" && a.status !== "draft") return false;
      if (filterTab === "cancelled" && a.status !== "cancelled") return false;
      if (filterTab === "participating") {
        const hasBid = bids.some(
          (b) => b.auction_id === a.id && b.bidder_id === currentUser?.user_id,
        );
        if (!hasBid && a.winner_user_id !== currentUser?.user_id) return false;
      }

      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay =
          `${a.fish_name} ${a.auction_name ?? ""} ${a.boat_name} ${a.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auctions, bids, currentUser?.user_id, filterTab, nowMs, query]);

  if (!currentUser) return null;

  const setDurationPreset = (minutesFromNow: number) => {
    setEndsAt(toLocalDateTimeInput(new Date(Date.now() + minutesFromNow * 60_000)));
  };

  const handleCreateAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createAuctionSchema.safeParse({
      auction_name: auctionName || undefined,
      fish_name: fishName,
      estimated_quantity_kg: quantityKg,
      starting_price: startingPrice,
      minimum_bid_increment: bidIncrement,
      description: description || undefined,
      ends_at: endsAt,
      publish: publishNow,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check auction details");
      return;
    }

    setCreating(true);
    try {
      await createAuction({
        auction_name: parsed.data.auction_name,
        fish_name: parsed.data.fish_name,
        estimated_quantity_kg: parsed.data.estimated_quantity_kg,
        starting_price: parsed.data.starting_price,
        minimum_bid_increment: parsed.data.minimum_bid_increment,
        description: parsed.data.description,
        ends_at: new Date(parsed.data.ends_at).toISOString(),
        publish: parsed.data.publish,
      });
      toast.success(
        parsed.data.publish ? "Live auction published to buyers!" : "Auction saved as draft",
      );
      setCreateOpen(false);
      setAuctionName("");
      setFishName("");
      setDescription("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create auction");
    } finally {
      setCreating(false);
    }
  };

  const handlePublish = async (auctionId: string) => {
    setBusyId(auctionId);
    try {
      await publishAuction(auctionId);
      toast.success("Draft auction is now live for buyer bids");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not publish draft");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirm = async (auctionId: string) => {
    setBusyId(auctionId);
    try {
      await confirmAuction(auctionId);
      toast.success("Auction completed and winning buyer confirmed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not confirm auction");
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setBusyId(cancelTargetId);
    try {
      await cancelAuction(cancelTargetId);
      toast.success("Auction cancelled");
      setCancelTargetId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel auction");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {isBoat ? "Catch Auctions" : "Live Seafood Auctions"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isBoat
              ? "Launch timed auctions, track real-time bids, and confirm winning buyers once bidding closes."
              : "Browse active vessel landings, inspect bid history, and place competitive bids."}
          </p>
        </div>

        {isBoat && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Create Auction
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>New Catch Auction</DialogTitle>
                <DialogDescription>
                  List fresh catch from {currentUser.boat_name ?? "your boat"} for registered buyers
                  to bid on.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateAuction} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="auc-fish">Fish Species / Lot *</Label>
                    <Input
                      id="auc-fish"
                      placeholder="e.g., Sashimi Yellowfin Tuna"
                      value={fishName}
                      onChange={(e) => setFishName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="auc-name">Lot Label (Optional)</Label>
                    <Input
                      id="auc-name"
                      placeholder="e.g., Dawn Catch Lot #108"
                      value={auctionName}
                      onChange={(e) => setAuctionName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auc-qty">Expected Weight (kg) *</Label>
                    <Input
                      id="auc-qty"
                      type="number"
                      step="0.5"
                      min="1"
                      value={quantityKg}
                      onChange={(e) => setQuantityKg(e.target.value)}
                      required
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Estimated weight; real weight is finalized after buyer weighment.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auc-start">Starting Price / KG (₹) *</Label>
                    <Input
                      id="auc-start"
                      type="number"
                      step="5"
                      min="1"
                      value={startingPrice}
                      onChange={(e) => setStartingPrice(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auc-inc">Min Increment / KG (₹) *</Label>
                    <Input
                      id="auc-inc"
                      type="number"
                      step="5"
                      min="1"
                      value={bidIncrement}
                      onChange={(e) => setBidIncrement(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auc-end">Bidding Closes At *</Label>
                    <Input
                      id="auc-end"
                      type="datetime-local"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                  <span className="text-muted-foreground">
                    Expected Reserve Value ({Number(quantityKg) || 0} kg ×{" "}
                    {formatCurrency(Number(startingPrice) || 0)}/kg)
                  </span>
                  <span className="font-mono font-bold text-foreground">
                    {formatCurrency((Number(quantityKg) || 0) * (Number(startingPrice) || 0))}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="self-center text-xs text-muted-foreground mr-1">
                    Quick close:
                  </span>
                  {[
                    { label: "+5m (Test)", mins: 5 },
                    { label: "+1h", mins: 60 },
                    { label: "+4h", mins: 240 },
                    { label: "+12h", mins: 720 },
                    { label: "+24h", mins: 1440 },
                  ].map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => setDurationPreset(preset.mins)}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="auc-desc">Quality & Grading Notes</Label>
                  <Textarea
                    id="auc-desc"
                    rows={3}
                    placeholder="Ice packing, average weight per fish, landing jetty..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Publish Live Immediately</p>
                    <p className="text-xs text-muted-foreground">
                      {authMode === "cloud"
                        ? "Keep enabled to list immediately for buyers in Cloud mode."
                        : "Turn off to save as a draft first."}
                    </p>
                  </div>
                  <Switch checked={publishNow} onCheckedChange={setPublishNow} />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={creating}>
                    {creating ? "Saving…" : publishNow ? "Publish Live Auction" : "Save Draft"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={filterTab} onValueChange={setFilterTab}>
          <TabsList className="flex flex-wrap h-auto">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="live">Live Now</TabsTrigger>
            {isBoat ? (
              <>
                <TabsTrigger value="awaiting">Awaiting Confirm</TabsTrigger>
                <TabsTrigger value="draft">Drafts</TabsTrigger>
              </>
            ) : (
              <TabsTrigger value="participating">My Bids & Wins</TabsTrigger>
            )}
            <TabsTrigger value="completed">Completed</TabsTrigger>
            {isBoat && <TabsTrigger value="cancelled">Cancelled</TabsTrigger>}
          </TabsList>
        </Tabs>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search fish, lot, boat…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {/* Auctions Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredAuctions.map((auction) => {
          const auctionBids = bids
            .filter((b) => b.auction_id === auction.id)
            .sort((a, b) => b.amount - a.amount);
          const topBid = auctionBids[0] ?? null;
          const isOwner = auction.boat_user_id === currentUser.user_id;
          const isEnded = new Date(auction.ends_at).getTime() <= nowMs;
          const myBidsOnThis = auctionBids.filter((b) => b.bidder_id === currentUser.user_id);
          const isLeading = topBid?.bidder_id === currentUser.user_id;
          const isOutbid = !isBoat && myBidsOnThis.length > 0 && topBid && !isLeading;
          const canCancel =
            isOwner &&
            (auction.status === "draft" || auction.status === "active") &&
            auctionBids.length === 0;
          const canConfirm = isOwner && auction.status === "active" && isEnded;
          const pricing = getAuctionPricingSummary(auction, auctionBids);
          const canViewReceipt =
            auction.status === "completed" &&
            Boolean(auction.winner_user_id) &&
            (isOwner || auction.winner_user_id === currentUser.user_id);

          return (
            <Card key={auction.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AuctionStatusBadge status={auction.status} endsAt={auction.ends_at} />
                  <AuctionCountdown endsAt={auction.ends_at} status={auction.status} />
                </div>
                <div className="mt-2 space-y-1">
                  <CardTitle className="text-lg">{auction.fish_name}</CardTitle>
                  <CardDescription>
                    {auction.auction_name ?? "Harbour Lot"} · {auction.boat_name}
                  </CardDescription>
                </div>
                {(isLeading ||
                  isOutbid ||
                  auction.winner_user_id === currentUser.user_id ||
                  pricing.weightStatus === "pending_boat_approval" ||
                  pricing.isFinalized) && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {isLeading && auction.status === "active" && (
                      <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                        You hold highest rate
                      </Badge>
                    )}
                    {isOutbid && auction.status === "active" && (
                      <Badge className="bg-amber-600 text-white hover:bg-amber-600">
                        Outbid — action needed
                      </Badge>
                    )}
                    {auction.status === "completed" &&
                      auction.winner_user_id === currentUser.user_id && (
                        <Badge className="bg-sky-600 text-white hover:bg-sky-600">
                          Auction Won
                        </Badge>
                      )}
                    {pricing.weightStatus === "pending_boat_approval" && (
                      <Badge className="border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300 gap-1">
                        <Scale className="h-3 w-3" />
                        Weighed {formatKg(pricing.proposedKg!)} · Pending Boater
                      </Badge>
                    )}
                    {pricing.weightStatus === "awaiting_buyer" && auction.winner_user_id && (
                      <Badge variant="outline" className="text-[11px]">
                        Awaiting Weighment
                      </Badge>
                    )}
                    {pricing.isFinalized && (
                      <Badge className="border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                        Real Weight Finalized
                      </Badge>
                    )}
                  </div>
                )}
              </CardHeader>

              <CardContent className="space-y-3 text-sm">
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {auction.description ?? "Fresh harbour catch graded for direct buyer pickup."}
                </p>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/50 p-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">
                      {pricing.isFinalized ? "Real Weight" : "Expected Weight"}
                    </p>
                    <p className="font-semibold">
                      {formatKg(pricing.effectiveKg)}
                      {pricing.isFinalized && pricing.actualKg !== pricing.expectedKg && (
                        <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                          (Exp {formatKg(pricing.expectedKg)})
                        </span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Min Step / kg</p>
                    <p className="font-mono font-semibold">
                      +{formatCurrency(auction.minimum_bid_increment)}/kg
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {auction.status === "completed"
                        ? "Winning Rate"
                        : topBid
                          ? "High Bid Rate"
                          : "Start Rate"}
                    </p>
                    <p className="font-mono text-sm font-bold text-foreground">
                      {formatCurrency(pricing.ratePerKg)}/kg
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">
                      {pricing.isFinalized
                        ? "Final Total"
                        : pricing.proposedTotal !== null
                          ? "Weighed Est."
                          : "Est. Total"}
                    </p>
                    <p className="font-mono text-sm font-bold text-primary">
                      {formatCurrency(pricing.proposedTotal ?? pricing.displayTotal)}
                    </p>
                  </div>
                </div>

                {auction.status === "completed" && (
                  <p className="text-xs text-muted-foreground">
                    Winner:{" "}
                    <span className="font-semibold text-foreground">
                      {auction.winner_name ?? "No bids received"}
                    </span>{" "}
                    · {auctionBids.length} bid{auctionBids.length === 1 ? "" : "s"}
                  </p>
                )}
                {auction.status !== "completed" && (
                  <p className="text-[11px] text-muted-foreground">
                    {auctionBids.length} bid{auctionBids.length === 1 ? "" : "s"} · Closes:{" "}
                    {formatDateTime(auction.ends_at)}
                  </p>
                )}
              </CardContent>

              <CardFooter className="flex flex-wrap gap-2 border-t pt-4">
                <Button size="sm" className="flex-1" asChild>
                  <Link to="/auctions/$auctionId" params={{ auctionId: auction.id }}>
                    <Gavel className="h-3.5 w-3.5" />
                    {isBoat
                      ? "Manage Lot"
                      : auction.status === "active" && !isEnded
                        ? "Enter Bid Room"
                        : auction.winner_user_id === currentUser.user_id &&
                            pricing.weightStatus === "awaiting_buyer"
                          ? "Update Real Kg"
                          : "View Lot"}
                  </Link>
                </Button>

                {canViewReceipt && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setActiveReceipt(
                        buildAuctionSettlementReceipt(auction, auctionPayments, auctionBids),
                      )
                    }
                    title="View settlement receipt"
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    Receipt
                  </Button>
                )}

                {canConfirm && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleConfirm(auction.id)}
                    disabled={busyId === auction.id}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirm
                  </Button>
                )}

                {isOwner && auction.status === "draft" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handlePublish(auction.id)}
                    disabled={busyId === auction.id}
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Publish
                  </Button>
                )}

                {canCancel && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setCancelTargetId(auction.id)}
                    disabled={busyId === auction.id}
                    title="Cancel auction (only allowed with 0 bids)"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                )}
              </CardFooter>
            </Card>
          );
        })}

        {filteredAuctions.length === 0 && (
          <Card className="col-span-full py-12 text-center">
            <CardContent className="space-y-3">
              <Gavel className="mx-auto h-10 w-10 text-muted-foreground/60" />
              <div>
                <p className="font-semibold">No auctions match this filter</p>
                <p className="text-sm text-muted-foreground">
                  {isBoat
                    ? "Try switching tabs or create a new catch auction for buyers."
                    : "Switch to All or Live Now to view active vessel landings."}
                </p>
              </div>
              {filterTab !== "all" && (
                <Button variant="outline" size="sm" onClick={() => setFilterTab("all")}>
                  Show All Auctions
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Cancel confirmation */}
      <AlertDialog
        open={Boolean(cancelTargetId)}
        onOpenChange={(open) => !open && setCancelTargetId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this auction?</AlertDialogTitle>
            <AlertDialogDescription>
              Cancelled auctions cannot be reopened. Only auctions with zero buyer bids can be
              cancelled.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Auction</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmCancel()}>
              Cancel Auction
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <FishReoReceiptDialog
        receipt={activeReceipt}
        open={Boolean(activeReceipt)}
        onOpenChange={(open) => !open && setActiveReceipt(null)}
      />
    </div>
  );
}
