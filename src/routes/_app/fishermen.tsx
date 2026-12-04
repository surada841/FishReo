import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { ExternalLink, History, Pencil, Phone, Plus, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { RoleAccessGuard } from "@/components/fishreo/FishReoBadges";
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
import { Textarea } from "@/components/ui/textarea";
import { useFishReo } from "@/context/FishReoContext";
import {
  buildFishermanHistories,
  findFishermanProfileByQuery,
  normalizeFishermanIdentityKey,
  type FishermanProfileSummary,
} from "@/lib/fishermen-history";
import {
  fishermanSchema,
  formatCurrency,
  formatDateTime,
  formatKg,
  type FishermanRecord,
} from "@/lib/fishreo-types";

export const Route = createFileRoute("/_app/fishermen")({
  validateSearch: (search: Record<string, unknown>): { fisherman?: string | undefined } => ({
    fisherman: typeof search["fisherman"] === "string" ? search["fisherman"] : undefined,
  }),
  head: () => ({
    meta: [{ title: "Fishermen & Crew — FishReo" }],
  }),
  component: FishermenPage,
});

type CrewViewTab = "grouped" | "all" | "auction" | "transaction";

function FishermenPage() {
  const {
    currentUser,
    fishermen,
    auctions,
    transactionSummaries,
    upsertFisherman,
    deleteFisherman,
  } = useFishReo();

  const searchParams = useSearch({ strict: false }) as { fisherman?: string | undefined };
  const [viewTab, setViewTab] = useState<CrewViewTab>("all");
  const [query, setQuery] = useState("");
  const [historyProfileKey, setHistoryProfileKey] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FishermanRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [catchDetails, setCatchDetails] = useState("");
  const [kgContributed, setKgContributed] = useState("");
  const [notes, setNotes] = useState("");
  const [linkType, setLinkType] = useState<"none" | "auction" | "transaction">("none");
  const [linkedId, setLinkedId] = useState("");

  const myAuctions = useMemo(
    () => (currentUser ? auctions.filter((a) => a.boat_user_id === currentUser.user_id) : []),
    [auctions, currentUser],
  );

  const profiles = useMemo(
    () => buildFishermanHistories(fishermen, myAuctions, transactionSummaries),
    [fishermen, myAuctions, transactionSummaries],
  );

  useEffect(() => {
    if (!searchParams.fisherman) return;
    const match = findFishermanProfileByQuery(profiles, searchParams.fisherman);
    if (match) {
      setHistoryProfileKey(match.key);
    } else {
      setQuery(searchParams.fisherman);
    }
  }, [profiles, searchParams.fisherman]);

  const filteredProfiles = useMemo(() => {
    if (!query.trim()) return profiles;
    const q = query.trim().toLowerCase();
    return profiles.filter((p) =>
      `${p.name} ${p.mobile} ${p.address ?? ""} ${p.activities.map((a) => `${a.lotTitle} ${a.record.catch_details ?? ""}`).join(" ")}`
        .toLowerCase()
        .includes(q),
    );
  }, [profiles, query]);

  const filtered = useMemo(() => {
    let base = fishermen;
    if (viewTab === "auction") {
      base = base.filter((f) => Boolean(f.auction_id));
    } else if (viewTab === "transaction") {
      base = base.filter((f) => Boolean(f.transaction_id));
    }
    if (!query.trim()) return base;
    const q = query.trim().toLowerCase();
    return base.filter((f) =>
      `${f.name} ${f.mobile} ${f.address ?? ""} ${f.catch_details ?? ""} ${f.notes ?? ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [fishermen, query, viewTab]);

  if (!currentUser) return null;
  if (currentUser.role !== "boat") {
    return <RoleAccessGuard requiredRole="boat" featureName="Fishermen & Crew Management" />;
  }

  const auctionTitleMap = new Map(
    myAuctions.map((a) => [a.id, `${a.fish_name} (${a.auction_name ?? "Auction"})`]),
  );
  const txTitleMap = new Map(
    transactionSummaries.map((t) => [t.transaction_id, `${t.transaction_name} (${t.fish_name})`]),
  );

  const selectedHistoryProfile: FishermanProfileSummary | null = historyProfileKey
    ? (profiles.find((p) => p.key === historyProfileKey) ?? null)
    : null;

  const totalCrewKg = fishermen.reduce((sum, f) => sum + (f.kg_contributed ?? 0), 0);

  const openCreate = (prefill?: { name: string; mobile: string; address: string | null }) => {
    setEditingId(null);
    setName(prefill?.name ?? "");
    setMobile(prefill?.mobile ?? "");
    setAddress(prefill?.address ?? "");
    setCatchDetails("");
    setKgContributed("");
    setNotes("");
    setLinkType("none");
    setLinkedId("");
    setDialogOpen(true);
  };

  const openEdit = (row: FishermanRecord) => {
    setEditingId(row.id);
    setName(row.name);
    setMobile(row.mobile);
    setAddress(row.address ?? "");
    setCatchDetails(row.catch_details ?? "");
    setKgContributed(row.kg_contributed !== null ? String(row.kg_contributed) : "");
    setNotes(row.notes ?? "");
    if (row.auction_id) {
      setLinkType("auction");
      setLinkedId(row.auction_id);
    } else if (row.transaction_id) {
      setLinkType("transaction");
      setLinkedId(row.transaction_id);
    } else {
      setLinkType("none");
      setLinkedId("");
    }
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = fishermanSchema.safeParse({
      name,
      mobile,
      address: address || undefined,
      catch_details: catchDetails || undefined,
      kg_contributed: kgContributed === "" ? "" : kgContributed,
      notes: notes || undefined,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check fisherman details");
      return;
    }

    setSaving(true);
    try {
      await upsertFisherman({
        id: editingId ?? undefined,
        name: parsed.data.name,
        mobile: parsed.data.mobile,
        address: parsed.data.address,
        catch_details: parsed.data.catch_details,
        kg_contributed:
          typeof parsed.data.kg_contributed === "number" ? parsed.data.kg_contributed : null,
        notes: parsed.data.notes,
        auction_id: linkType === "auction" && linkedId ? linkedId : null,
        transaction_id: linkType === "transaction" && linkedId ? linkedId : null,
      });
      toast.success(editingId ? "Fisherman updated" : "Fisherman added to crew ledger");
      setDialogOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save fisherman record");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteFisherman(deleteTarget.id);
      toast.success(`Removed ${deleteTarget.name} from crew log`);
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove fisherman");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Fishermen & Catch Crew</h2>
          <p className="text-sm text-muted-foreground">
            Manage vessel deck crew, catch weight contributions, and links to auctions or direct
            sales.
          </p>
        </div>
        <Button onClick={() => openCreate()}>
          <Plus className="h-4 w-4" />
          Add Fisherman
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unique Fishermen</CardDescription>
            <CardTitle className="text-2xl">{profiles.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Catch Contributed</CardDescription>
            <CardTitle className="text-2xl">{formatKg(totalCrewKg)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Auction &amp; Direct Sale Logs</CardDescription>
            <CardTitle className="text-2xl">
              {fishermen.filter((f) => f.auction_id || f.transaction_id).length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={viewTab} onValueChange={(v) => setViewTab(v as CrewViewTab)}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="all">All Logs ({fishermen.length})</TabsTrigger>
            <TabsTrigger value="grouped">By Fisherman ({profiles.length})</TabsTrigger>
            <TabsTrigger value="auction">
              Auctions ({fishermen.filter((f) => Boolean(f.auction_id)).length})
            </TabsTrigger>
            <TabsTrigger value="transaction">
              Direct Sales ({fishermen.filter((f) => Boolean(f.transaction_id)).length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name, mobile, lot…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      {viewTab === "grouped" ? (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fisherman</TableHead>
                  <TableHead>Phone &amp; Harbour</TableHead>
                  <TableHead>Participation</TableHead>
                  <TableHead>Total Kg</TableHead>
                  <TableHead>Latest Activity</TableHead>
                  <TableHead className="text-right">History</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredProfiles.map((profile) => (
                  <TableRow
                    key={profile.key}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setHistoryProfileKey(profile.key)}
                  >
                    <TableCell className="font-medium">{profile.name}</TableCell>
                    <TableCell>
                      <p className="font-mono text-xs">{profile.mobile}</p>
                      <p className="text-xs text-muted-foreground">{profile.address ?? "—"}</p>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {profile.auctionCount > 0 && (
                          <Badge variant="outline">{profile.auctionCount} Auction</Badge>
                        )}
                        {profile.transactionCount > 0 && (
                          <Badge variant="outline">{profile.transactionCount} Direct Sale</Badge>
                        )}
                        {profile.rosterCount > 0 && (
                          <Badge variant="secondary">{profile.rosterCount} Roster</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono font-semibold">
                      {profile.totalKgContributed > 0 ? formatKg(profile.totalKgContributed) : "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(profile.lastActivityAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHistoryProfileKey(profile.key);
                        }}
                      >
                        <History className="h-3.5 w-3.5" />
                        Full History
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredProfiles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                      No fishermen profiles match your filter.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fisherman</TableHead>
                  <TableHead>Contact &amp; Village</TableHead>
                  <TableHead>Catch Details</TableHead>
                  <TableHead>Linked Lot</TableHead>
                  <TableHead>Kg Share</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => {
                  const profileKey = normalizeFishermanIdentityKey(row.name, row.mobile);
                  const linkedLabel = row.auction_id
                    ? (auctionTitleMap.get(row.auction_id) ?? "Auction")
                    : row.transaction_id
                      ? (txTitleMap.get(row.transaction_id) ?? "Direct Sale")
                      : null;

                  return (
                    <TableRow key={row.id}>
                      <TableCell>
                        <button
                          type="button"
                          onClick={() => setHistoryProfileKey(profileKey)}
                          className="text-left font-medium hover:text-primary hover:underline cursor-pointer"
                        >
                          {row.name}
                        </button>
                        {row.notes && <p className="text-xs text-muted-foreground">{row.notes}</p>}
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-xs">{row.mobile}</p>
                        <p className="text-xs text-muted-foreground">{row.address ?? "—"}</p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {row.catch_details ?? "General Crew"}
                      </TableCell>
                      <TableCell>
                        {row.auction_id ? (
                          <Link
                            to="/auctions/$auctionId"
                            params={{ auctionId: row.auction_id }}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium hover:border-primary hover:text-primary"
                          >
                            <span>{linkedLabel}</span>
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                        ) : row.transaction_id ? (
                          <Link
                            to="/sales"
                            search={{ inspect: row.transaction_id }}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium hover:border-primary hover:text-primary"
                          >
                            <span>{linkedLabel}</span>
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">Vessel Roster</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-semibold">
                        {row.kg_contributed !== null ? formatKg(row.kg_contributed) : "—"}
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => setHistoryProfileKey(profileKey)}
                        >
                          <History className="h-3 w-3" />
                          History
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => openEdit(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                      <Users className="mx-auto mb-2 h-8 w-8 opacity-50" />
                      No fishermen records match your filter.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Full Fisherman History Dialog */}
      <Dialog
        open={Boolean(selectedHistoryProfile)}
        onOpenChange={(open) => !open && setHistoryProfileKey(null)}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {selectedHistoryProfile && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <DialogTitle className="text-xl">{selectedHistoryProfile.name}</DialogTitle>
                    <DialogDescription className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-foreground">
                        <Phone className="h-3 w-3" />
                        {selectedHistoryProfile.mobile}
                      </span>
                      {selectedHistoryProfile.address && (
                        <span>· {selectedHistoryProfile.address}</span>
                      )}
                    </DialogDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setHistoryProfileKey(null);
                      openCreate({
                        name: selectedHistoryProfile.name,
                        mobile: selectedHistoryProfile.mobile,
                        address: selectedHistoryProfile.address,
                      });
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log Catch Entry
                  </Button>
                </div>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Total Activity</p>
                    <p className="mt-1 text-lg font-bold">
                      {selectedHistoryProfile.activities.length}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Auctions Joined</p>
                    <p className="mt-1 text-lg font-bold">{selectedHistoryProfile.auctionCount}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Direct Sales</p>
                    <p className="mt-1 text-lg font-bold">
                      {selectedHistoryProfile.transactionCount}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Total Catch Share</p>
                    <p className="mt-1 font-mono text-lg font-bold">
                      {formatKg(selectedHistoryProfile.totalKgContributed)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-semibold">
                    Complete Activity History ({selectedHistoryProfile.activities.length})
                  </h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Source</TableHead>
                        <TableHead>Lot / Sale</TableHead>
                        <TableHead>Catch Details</TableHead>
                        <TableHead>Kg Share</TableHead>
                        <TableHead>Lot Value</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Manage</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedHistoryProfile.activities.map((act) => (
                        <TableRow key={act.record.id}>
                          <TableCell>
                            <Badge
                              variant={
                                act.sourceType === "auction"
                                  ? "default"
                                  : act.sourceType === "transaction"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {act.sourceType === "auction"
                                ? "Auction"
                                : act.sourceType === "transaction"
                                  ? "Direct Sale"
                                  : "Roster"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {act.auction ? (
                              <Link
                                to="/auctions/$auctionId"
                                params={{ auctionId: act.auction.id }}
                                className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline"
                              >
                                <span>{act.lotTitle}</span>
                                <ExternalLink className="h-3 w-3 opacity-60" />
                              </Link>
                            ) : act.transaction ? (
                              <Link
                                to="/sales"
                                search={{ inspect: act.transaction.transaction_id }}
                                className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline"
                              >
                                <span>{act.lotTitle}</span>
                                <ExternalLink className="h-3 w-3 opacity-60" />
                              </Link>
                            ) : (
                              <span className="font-medium">{act.lotTitle}</span>
                            )}
                            <p className="text-xs capitalize text-muted-foreground">
                              {act.lotStatus}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs">
                            <p>{act.record.catch_details ?? act.species ?? "Crew contribution"}</p>
                            {act.record.notes && (
                              <p className="text-muted-foreground">{act.record.notes}</p>
                            )}
                          </TableCell>
                          <TableCell className="font-mono font-semibold">
                            {act.record.kg_contributed !== null
                              ? formatKg(act.record.kg_contributed)
                              : "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {act.lotValue !== null ? formatCurrency(act.lotValue) : "—"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateTime(act.lotTimestamp)}
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => {
                                setHistoryProfileKey(null);
                                openEdit(act.record);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-destructive"
                              onClick={() => {
                                setHistoryProfileKey(null);
                                setDeleteTarget(act.record);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Fisherman Record" : "Add Crew / Fisherman"}
            </DialogTitle>
            <DialogDescription>
              Log crew contact info and optional catch contribution toward an auction or sale.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fish-name">Full Name *</Label>
                <Input
                  id="fish-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fish-mobile">Mobile Number *</Label>
                <Input
                  id="fish-mobile"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fish-address">Harbour / Address</Label>
                <Input
                  id="fish-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fish-kg">Catch Contributed (kg)</Label>
                <Input
                  id="fish-kg"
                  type="number"
                  step="0.5"
                  min="0.5"
                  placeholder="Optional"
                  value={kgContributed}
                  onChange={(e) => setKgContributed(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fish-catch">Catch Role / Species Details</Label>
              <Input
                id="fish-catch"
                placeholder="e.g., Line-caught Yellowfin Tuna"
                value={catchDetails}
                onChange={(e) => setCatchDetails(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Link to Lot (Optional)</Label>
                <Select
                  value={linkType}
                  onValueChange={(val) => {
                    setLinkType(val as "none" | "auction" | "transaction");
                    setLinkedId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Standalone Crew</SelectItem>
                    <SelectItem value="auction">Link to Auction</SelectItem>
                    <SelectItem value="transaction">Link to Direct Sale</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {linkType !== "none" && (
                <div className="space-y-1.5">
                  <Label>Select {linkType === "auction" ? "Auction" : "Direct Sale"}</Label>
                  <Select value={linkedId} onValueChange={setLinkedId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose lot…" />
                    </SelectTrigger>
                    <SelectContent>
                      {linkType === "auction"
                        ? myAuctions.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.fish_name} ({a.auction_name ?? "Lot"})
                            </SelectItem>
                          ))
                        : transactionSummaries.map((t) => (
                            <SelectItem key={t.transaction_id} value={t.transaction_id}>
                              {t.transaction_name}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fish-notes">Notes</Label>
              <Textarea
                id="fish-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : editingId ? "Save Changes" : "Add Fisherman"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this fisherman record from your vessel roster.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDelete()}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
