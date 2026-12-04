import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Gavel,
  Phone,
  ReceiptText,
  Rocket,
  Scale,
  Ship,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AuctionCountdown, AuctionStatusBadge } from "@/components/fishreo/FishReoBadges";
import { FishReoReceiptDialog } from "@/components/fishreo/FishReoReceiptDialog";
import { QuickAttachFishermanForm } from "@/components/fishreo/QuickAttachFishermanForm";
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
import { Textarea } from "@/components/ui/textarea";
import { useFishReo } from "@/context/FishReoContext";
import { buildUniqueFishermanRoster } from "@/lib/fishermen-history";
import {
  formatCurrency,
  formatDateTime,
  formatKg,
  formatPaymentMode,
  getAuctionPricingSummary,
  recordPaymentSchema,
  type PaymentMode,
} from "@/lib/fishreo-types";
import { buildAuctionPaymentReceipt, buildAuctionSettlementReceipt } from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/auctions/$auctionId")({
  head: () => ({
    meta: [{ title: "Auction Bid Room — FishReo" }],
  }),
  component: AuctionDetailPage,
});

function AuctionDetailPage() {
  const { auctionId } = Route.useParams();
  const {
    currentUser,
    auctions,
    bids,
    fishermen,
    auctionPayments,
    placeBid,
    confirmAuction,
    submitAuctionWeight,
    decideAuctionWeight,
    recordAuctionPayment,
    cancelAuction,
    publishAuction,
  } = useFishReo();

  const auction = auctions.find((a) => a.id === auctionId);
  const auctionBids = bids
    .filter((b) => b.auction_id === auctionId)
    .sort(
      (a, b) =>
        b.amount - a.amount || new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );

  const topBid = auctionBids[0] ?? null;
  const minAllowedBid = auction
    ? topBid
      ? topBid.amount + auction.minimum_bid_increment
      : auction.starting_price
    : 0;

  const [bidAmount, setBidAmount] = useState(String(minAllowedBid));
  const [submitting, setSubmitting] = useState(false);
  const [showAddFisherman, setShowAddFisherman] = useState(false);
  const [weighedKgInput, setWeighedKgInput] = useState("");
  const [weighNote, setWeighNote] = useState("");
  const [rejectNote, setRejectNote] = useState("");
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  // Auction settlement payment dialog state
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("upi");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");

  useEffect(() => {
    setBidAmount(String(minAllowedBid));
  }, [minAllowedBid]);

  useEffect(() => {
    if (!auction) return;
    setWeighedKgInput(String(auction.proposed_weight_kg ?? auction.estimated_quantity_kg ?? ""));
    setWeighNote(auction.weight_note ?? "");
  }, [auction]);

  if (!currentUser) return null;

  if (!auction) {
    return (
      <Card className="mx-auto max-w-lg py-10 text-center">
        <CardHeader>
          <CardTitle>Auction not found</CardTitle>
          <CardDescription>
            This auction may have been cancelled, removed, or belongs to a different account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link to="/auctions">Back to Auctions</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isBoat = currentUser.role === "boat";
  const isOwner = auction.boat_user_id === currentUser.user_id;
  const isWinner = Boolean(
    auction.winner_user_id && auction.winner_user_id === currentUser.user_id,
  );
  const isEnded = new Date(auction.ends_at).getTime() <= Date.now();
  const canPlaceBid = !isBoat && !isOwner && auction.status === "active" && !isEnded;
  const canConfirm = isOwner && auction.status === "active" && isEnded;
  const canCancel =
    isOwner &&
    (auction.status === "draft" || auction.status === "active") &&
    auctionBids.length === 0;
  const isCompletedWithWinner =
    isOwner && auction.status === "completed" && Boolean(auction.winner_user_id);
  const pricing = getAuctionPricingSummary(auction, auctionBids);
  const lotPayments = auctionPayments.filter((p) => p.auction_id === auction.id);
  const lotPaidAmount = Number(lotPayments.reduce((s, p) => s + p.amount, 0).toFixed(2));
  const lotBalanceDue = Number(Math.max(pricing.displayTotal - lotPaidAmount, 0).toFixed(2));
  const linkedCrew = fishermen.filter((f) => f.auction_id === auction.id);
  const vesselRoster = buildUniqueFishermanRoster(fishermen);
  const isLeading = topBid?.bidder_id === currentUser.user_id;

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(bidAmount);
    if (!Number.isFinite(numeric) || numeric < minAllowedBid) {
      toast.error(`Your bid rate must be at least ${formatCurrency(minAllowedBid)}/kg`);
      return;
    }

    setSubmitting(true);
    try {
      await placeBid(auction.id, numeric);
      toast.success(`Bid placed at ${formatCurrency(numeric)}/kg!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not place bid");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const kg = Number(weighedKgInput);
    if (!Number.isFinite(kg) || kg <= 0) {
      toast.error("Enter the exact weighed fish weight in kg");
      return;
    }
    setSubmitting(true);
    try {
      await submitAuctionWeight(auction.id, kg, weighNote || undefined);
      toast.success(
        `Submitted ${formatKg(kg)} to ${auction.boat_name} — awaiting boat owner acceptance`,
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit weighed kg");
    } finally {
      setSubmitting(false);
    }
  };

  const handleWeightDecision = async (decision: "accept" | "reject") => {
    setSubmitting(true);
    try {
      await decideAuctionWeight(
        auction.id,
        decision,
        decision === "reject" ? rejectNote || undefined : undefined,
      );
      if (decision === "accept") {
        toast.success("Real weight accepted and final auction price calculated for both parties!");
      } else {
        toast.info("Requested buyer to re-weigh the lot");
      }
      setRejectNote("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update weight approval");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordAuctionPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = recordPaymentSchema.safeParse({
      amount: payAmount,
      payment_mode: payMode,
      reference_number: payRef || undefined,
      notes: payNotes || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check payment amount and mode");
      return;
    }
    setSubmitting(true);
    try {
      await recordAuctionPayment({
        auction_id: auction.id,
        amount: parsed.data.amount,
        payment_mode: parsed.data.payment_mode,
        reference_number: parsed.data.reference_number,
        notes: parsed.data.notes,
      });
      toast.success(`Recorded ${formatCurrency(parsed.data.amount)} payment receipt`);
      setPayDialogOpen(false);
      setPayRef("");
      setPayNotes("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record payment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmWinner = async () => {
    setSubmitting(true);
    try {
      await confirmAuction(auction.id);
      toast.success("Auction completed and winning buyer confirmed!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Confirmation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setSubmitting(true);
    try {
      await cancelAuction(auction.id);
      toast.success("Auction cancelled");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not cancel auction");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublish = async () => {
    setSubmitting(true);
    try {
      await publishAuction(auction.id);
      toast.success("Auction published live to buyers!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not publish draft");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/auctions">
            <ArrowLeft className="h-4 w-4" />
            All Auctions
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <AuctionStatusBadge status={auction.status} endsAt={auction.ends_at} />
          <AuctionCountdown endsAt={auction.ends_at} status={auction.status} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Lot Summary + Bid History */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Ship className="h-3.5 w-3.5 text-primary" />
                  {auction.boat_name}
                </span>
                <span>·</span>
                <span>{auction.owner_name}</span>
                {auction.auction_name && (
                  <>
                    <span>·</span>
                    <span>{auction.auction_name}</span>
                  </>
                )}
              </div>
              <CardTitle className="mt-1 text-2xl">{auction.fish_name}</CardTitle>
              <CardDescription className="text-sm leading-relaxed">
                {auction.description ??
                  "Freshly landed catch packed for wholesale dockside dispatch."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Expected Weight</p>
                <p className="mt-1 text-base font-bold">{formatKg(pricing.expectedKg)}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Real Weight</p>
                <p className="mt-1 text-base font-bold">
                  {pricing.actualKg !== null ? (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {formatKg(pricing.actualKg)}
                    </span>
                  ) : pricing.proposedKg !== null ? (
                    <span className="text-amber-700 dark:text-amber-400 text-sm">
                      {formatKg(pricing.proposedKg)} (Pending)
                    </span>
                  ) : (
                    <span className="text-xs font-normal text-muted-foreground">
                      Awaiting weighment
                    </span>
                  )}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Starting Rate / kg</p>
                <p className="mt-1 font-mono text-base font-bold">
                  {formatCurrency(auction.starting_price)}/kg
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Min Step / Closing</p>
                <p className="mt-1 font-mono text-xs font-bold">
                  +{formatCurrency(auction.minimum_bid_increment)}/kg
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatDateTime(auction.ends_at)}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Bid History Table */}
          <Card>
            <CardHeader>
              <CardTitle>Per-KG Bid Ledger ({auctionBids.length})</CardTitle>
              <CardDescription>
                Bids are placed per kilogram (₹/kg), ordered highest-first.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Bidder</TableHead>
                    <TableHead>Bid Rate / kg</TableHead>
                    <TableHead>Est. Value ({formatKg(pricing.effectiveKg)})</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auctionBids.map((bid, idx) => (
                    <TableRow key={bid.id}>
                      <TableCell>
                        {idx === 0 ? (
                          <Badge className="gap-1 bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300">
                            <Trophy className="h-3 w-3" />
                            #1 Lead
                          </Badge>
                        ) : (
                          <span className="font-mono text-xs text-muted-foreground">
                            #{idx + 1}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">
                        {bid.bidder_name}
                        {bid.bidder_id === currentUser.user_id && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            You
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {formatCurrency(bid.amount)}/kg
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatCurrency(bid.amount * pricing.effectiveKg)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTime(bid.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                  {auctionBids.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                        No bids placed yet. Starting reserve is{" "}
                        {formatCurrency(auction.starting_price)}/kg.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {isOwner && (linkedCrew.length > 0 || isCompletedWithWinner) && (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Users className="h-4 w-4 text-primary" />
                      Fishermen on This Lot ({linkedCrew.length})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Name &amp; phone details for this auction. View full catch history in{" "}
                      <Link to="/fishermen" className="font-medium text-primary hover:underline">
                        Fishermen
                      </Link>
                      .
                    </CardDescription>
                  </div>
                  {isCompletedWithWinner && (
                    <Button
                      size="sm"
                      variant={showAddFisherman ? "secondary" : "default"}
                      onClick={() => setShowAddFisherman((prev) => !prev)}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {showAddFisherman ? "Close Form" : "Add Fisherman"}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {isCompletedWithWinner && showAddFisherman && (
                  <QuickAttachFishermanForm
                    target={{
                      type: "auction",
                      auctionId: auction.id,
                      defaultCatch: auction.fish_name,
                    }}
                    existingRoster={vesselRoster}
                    showExtendedFields={false}
                    submitLabel="Save to Lot"
                    onSaved={() => setShowAddFisherman(false)}
                    onCancel={() => setShowAddFisherman(false)}
                  />
                )}

                {linkedCrew.map((crew) => (
                  <div
                    key={crew.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium">{crew.name}</p>
                      <p className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                        <Phone className="h-3 w-3 shrink-0" />
                        <span>{crew.mobile}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {crew.kg_contributed ? (
                        <Badge variant="secondary">{formatKg(crew.kg_contributed)}</Badge>
                      ) : null}
                      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" asChild>
                        <Link to="/fishermen" search={{ fisherman: crew.mobile || crew.name }}>
                          <ExternalLink className="h-3 w-3" />
                          Full History
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}

                {linkedCrew.length === 0 && !showAddFisherman && (
                  <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                    No fisherman added to this completed lot yet. Click{" "}
                    <span className="font-medium text-foreground">Add Fisherman</span> to attach
                    name &amp; phone number.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right: Bidding Box or Boat Control Panel */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="border-primary/25 shadow-md">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>
                  {auction.status === "completed"
                    ? "Winning Rate / KG"
                    : topBid
                      ? "Current Highest Bid / KG"
                      : "Opening Reserve / KG"}
                </span>
                {isLeading && auction.status === "active" && (
                  <Badge className="bg-emerald-600 text-white">You Lead</Badge>
                )}
              </CardTitle>
              <div className="mt-2 font-mono text-3xl font-extrabold tracking-tight text-primary">
                {formatCurrency(pricing.ratePerKg)}
                <span className="text-base font-semibold text-muted-foreground">/kg</span>
              </div>
              <CardDescription>
                {auction.status === "completed"
                  ? auction.winner_name
                    ? `Awarded to ${auction.winner_name}`
                    : "Closed with no winning bids"
                  : topBid
                    ? `Held by ${topBid.bidder_name} · Next min ${formatCurrency(minAllowedBid)}/kg`
                    : `No bids yet · Opens at ${formatCurrency(auction.starting_price)}/kg`}
              </CardDescription>

              {/* Calculated Value Box */}
              <div
                className={`mt-3 rounded-lg border p-3 text-xs ${
                  pricing.isFinalized
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : pricing.proposedTotal !== null
                      ? "border-amber-500/40 bg-amber-500/10"
                      : "bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {pricing.isFinalized
                      ? `Final Auction Price (${formatKg(pricing.actualKg!)} Real)`
                      : pricing.proposedTotal !== null
                        ? `Submitted Weighed Estimate (${formatKg(pricing.proposedKg!)})`
                        : `Expected Lot Value (${formatKg(pricing.expectedKg)} Est.)`}
                  </span>
                  <span className="font-mono text-sm font-bold text-foreground">
                    {formatCurrency(pricing.proposedTotal ?? pricing.displayTotal)}
                  </span>
                </div>
                {!pricing.isFinalized &&
                  auction.status === "completed" &&
                  auction.winner_user_id && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Final total updates only after Buyer weighs fishes &amp; Boat Owner accepts.
                    </p>
                  )}
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Buyer Bidding Form */}
              {canPlaceBid && (
                <form onSubmit={handlePlaceBid} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="bid-input">Your Bid Rate (₹/kg)</Label>
                    <Input
                      id="bid-input"
                      type="number"
                      step="1"
                      min={minAllowedBid}
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      className="font-mono text-base font-semibold"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Estimated total on {formatKg(pricing.expectedKg)} expected:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {formatCurrency((Number(bidAmount) || minAllowedBid) * pricing.expectedKg)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: `Min (${formatCurrency(minAllowedBid)}/kg)`, value: minAllowedBid },
                      {
                        label: `+${formatCurrency(auction.minimum_bid_increment)}/kg`,
                        value: minAllowedBid + auction.minimum_bid_increment,
                      },
                      {
                        label: `+${formatCurrency(auction.minimum_bid_increment * 2)}/kg`,
                        value: minAllowedBid + auction.minimum_bid_increment * 2,
                      },
                    ].map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => setBidAmount(String(preset.value))}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                    <Gavel className="h-4 w-4" />
                    {submitting
                      ? "Submitting Bid…"
                      : `Place Bid (${formatCurrency(Number(bidAmount) || minAllowedBid)}/kg)`}
                  </Button>
                </form>
              )}

              {/* Buyer inactive states */}
              {!isBoat && !canPlaceBid && (
                <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
                  {auction.status === "completed"
                    ? isWinner
                      ? pricing.isFinalized
                        ? `Real weight (${formatKg(pricing.actualKg!)}) accepted. Final payable: ${formatCurrency(pricing.finalTotal!)}.`
                        : "Congratulations — you won! Weigh all landed fishes and submit exact real kgs below."
                      : "Bidding on this auction has completed."
                    : auction.status === "cancelled"
                      ? "This auction was cancelled by the boat owner."
                      : "Bidding window has closed. Waiting for the boat owner to confirm the winner."}
                </div>
              )}

              {/* Post-Win Weighment & Boat Approval Workflow */}
              {auction.status === "completed" &&
                Boolean(auction.winner_user_id) &&
                (isWinner || isOwner) && (
                  <div className="space-y-3 rounded-xl border bg-muted/20 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground">
                        <Scale className="h-3.5 w-3.5 text-primary" />
                        Actual Weighment &amp; Approval
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          pricing.isFinalized
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                            : pricing.weightStatus === "pending_boat_approval"
                              ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : ""
                        }
                      >
                        {pricing.isFinalized
                          ? "Real Weight Accepted"
                          : pricing.weightStatus === "pending_boat_approval"
                            ? "Pending Boater Acceptance"
                            : "Awaiting Buyer Weighment"}
                      </Badge>
                    </div>

                    {isWinner && !pricing.isFinalized && (
                      <form onSubmit={handleSubmitWeight} className="space-y-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="weighed-kg-input" className="text-xs">
                            Exact Weighed Real Quantity (kg) *
                          </Label>
                          <Input
                            id="weighed-kg-input"
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={weighedKgInput}
                            onChange={(e) => setWeighedKgInput(e.target.value)}
                            required
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Calculated price @ {formatCurrency(pricing.ratePerKg)}/kg:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {formatCurrency((Number(weighedKgInput) || 0) * pricing.ratePerKg)}
                            </span>{" "}
                            (Expected was {formatKg(pricing.expectedKg)})
                          </p>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="weighed-note-input" className="text-xs">
                            Weighbridge Slip / Note (optional)
                          </Label>
                          <Input
                            id="weighed-note-input"
                            placeholder="e.g., Slip #WB-104 · 12 ice crates"
                            value={weighNote}
                            onChange={(e) => setWeighNote(e.target.value)}
                          />
                        </div>
                        <Button type="submit" className="w-full" size="sm" disabled={submitting}>
                          <Scale className="h-3.5 w-3.5" />
                          {pricing.weightStatus === "pending_boat_approval"
                            ? "Update Submitted Weighed KG"
                            : "Submit Real KG to Boat Owner"}
                        </Button>
                        {pricing.weightStatus === "pending_boat_approval" && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Submitted {formatKg(pricing.proposedKg!)} to {auction.boat_name}. Weight
                            and final total lock once the boat owner accepts.
                          </p>
                        )}
                      </form>
                    )}

                    {isOwner && pricing.weightStatus === "awaiting_buyer" && (
                      <div className="space-y-1.5 text-xs text-muted-foreground">
                        <p>
                          Waiting for winning buyer{" "}
                          <span className="font-medium text-foreground">{auction.winner_name}</span>{" "}
                          to weigh all fishes and submit the real weight.
                        </p>
                        {auction.weight_note && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Note: {auction.weight_note}
                          </p>
                        )}
                      </div>
                    )}

                    {isOwner &&
                      pricing.weightStatus === "pending_boat_approval" &&
                      pricing.proposedKg !== null && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-3 gap-2 rounded-lg border bg-background p-2.5 text-xs">
                            <div>
                              <span className="block text-[10px] text-muted-foreground uppercase">
                                Expected
                              </span>
                              <span className="font-semibold">{formatKg(pricing.expectedKg)}</span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-muted-foreground uppercase">
                                Buyer Weighed
                              </span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                {formatKg(pricing.proposedKg)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-muted-foreground uppercase">
                                New Total
                              </span>
                              <span className="font-mono font-bold text-primary">
                                {formatCurrency(pricing.proposedTotal ?? 0)}
                              </span>
                            </div>
                          </div>
                          {auction.weight_note && (
                            <p className="text-xs text-muted-foreground">
                              Buyer note: {auction.weight_note}
                            </p>
                          )}
                          <Input
                            placeholder="Optional note or re-weigh reason…"
                            value={rejectNote}
                            onChange={(e) => setRejectNote(e.target.value)}
                            className="h-8 text-xs"
                          />
                          <div className="grid gap-2 sm:grid-cols-2">
                            <Button
                              size="sm"
                              onClick={() => void handleWeightDecision("accept")}
                              disabled={submitting}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Accept Real KG
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              onClick={() => void handleWeightDecision("reject")}
                              disabled={submitting}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject / Re-Weigh
                            </Button>
                          </div>
                        </div>
                      )}

                    {pricing.isFinalized && pricing.actualKg !== null && (
                      <div className="space-y-1 text-xs">
                        <p className="font-medium text-emerald-700 dark:text-emerald-400">
                          Accepted {formatKg(pricing.actualKg)} @{" "}
                          {formatCurrency(pricing.ratePerKg)}
                          /kg ={" "}
                          <span className="font-mono font-bold">
                            {formatCurrency(pricing.finalTotal!)}
                          </span>
                        </p>
                        {auction.weight_note && (
                          <p className="text-muted-foreground">{auction.weight_note}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {/* Auction Settlement & Official Receipts */}
              {auction.status === "completed" &&
                Boolean(auction.winner_user_id) &&
                (isOwner || isWinner) && (
                  <div className="space-y-3 rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Settlement &amp; Receipts
                        </p>
                        {pricing.isFinalized && (
                          <p className="text-xs text-muted-foreground">
                            Paid {formatCurrency(lotPaidAmount)} · Due{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {formatCurrency(lotBalanceDue)}
                            </span>
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setActiveReceipt(
                              buildAuctionSettlementReceipt(auction, auctionPayments, auctionBids),
                            )
                          }
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Lot Receipt
                        </Button>
                        {isOwner && pricing.isFinalized && lotBalanceDue > 0 && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayAmount(String(lotBalanceDue));
                              setPayDialogOpen(true);
                            }}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            Record Payment
                          </Button>
                        )}
                      </div>
                    </div>

                    {lotPayments.length > 0 && (
                      <div className="space-y-1.5">
                        {lotPayments.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs"
                          >
                            <div>
                              <span className="font-medium">
                                {formatPaymentMode(p.payment_mode)}
                              </span>
                              {p.reference_number && (
                                <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                                  {p.reference_number}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(p.amount)}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 px-2 text-[11px]"
                                onClick={() =>
                                  setActiveReceipt(
                                    buildAuctionPaymentReceipt(p, auction, auctionPayments),
                                  )
                                }
                              >
                                <ReceiptText className="h-3 w-3" />
                                Receipt
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              {/* Boat Owner Controls */}
              {isOwner && (
                <div className="space-y-3 border-t pt-4">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Boat Owner Controls
                  </p>

                  {auction.status === "draft" && (
                    <Button
                      className="w-full"
                      onClick={() => void handlePublish()}
                      disabled={submitting}
                    >
                      <Rocket className="h-4 w-4" />
                      Publish Auction Live
                    </Button>
                  )}

                  {canConfirm && (
                    <Button
                      className="w-full"
                      onClick={() => void handleConfirmWinner()}
                      disabled={submitting}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {topBid
                        ? `Confirm Winner (${topBid.bidder_name} · ${formatCurrency(topBid.amount)}/kg)`
                        : "Close Auction (No Bids)"}
                    </Button>
                  )}

                  {auction.status === "active" && !isEnded && (
                    <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                      This auction is live. You can confirm the winning buyer as soon as the closing
                      timer expires ({formatDateTime(auction.ends_at)}).
                    </p>
                  )}

                  {canCancel && (
                    <Button
                      variant="outline"
                      className="w-full text-destructive hover:text-destructive"
                      onClick={() => void handleCancel()}
                      disabled={submitting}
                    >
                      <XCircle className="h-4 w-4" />
                      Cancel Auction (0 Bids)
                    </Button>
                  )}

                  {isCompletedWithWinner && (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => setShowAddFisherman(true)}
                    >
                      <UserPlus className="h-4 w-4" />
                      Add Fisherman Details to Lot
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Record Auction Settlement Payment Modal */}
      <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Auction Payment</DialogTitle>
            <DialogDescription>
              {auction.fish_name} · {auction.winner_name} · Due {formatCurrency(lotBalanceDue)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRecordAuctionPayment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="auc-pay-amount">Payment Amount (₹) *</Label>
              <Input
                id="auc-pay-amount"
                type="number"
                step="0.01"
                min="1"
                max={lotBalanceDue}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Mode *</Label>
              <Select value={payMode} onValueChange={(v) => setPayMode(v as PaymentMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auc-pay-ref">Reference / Transaction ID</Label>
              <Input
                id="auc-pay-ref"
                placeholder="UPI ID, NEFT/IMPS ref, or cash slip"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auc-pay-notes">Notes</Label>
              <Textarea
                id="auc-pay-notes"
                rows={2}
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPayDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving…" : "Save Payment Receipt"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <FishReoReceiptDialog
        receipt={activeReceipt}
        open={Boolean(activeReceipt)}
        onOpenChange={(open) => !open && setActiveReceipt(null)}
      />
    </div>
  );
}
