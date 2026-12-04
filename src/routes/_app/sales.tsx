import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import {
  ExternalLink,
  Eye,
  Fish,
  Phone,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { AddDirectSaleBuyerDialog } from "@/components/fishreo/AddDirectSaleBuyerDialog";
import { PaymentStatusBadge } from "@/components/fishreo/FishReoBadges";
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
  DialogTrigger,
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
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useFishReo } from "@/context/FishReoContext";
import { buildUniqueFishermanRoster } from "@/lib/fishermen-history";
import {
  extractWalkInBuyerContacts,
  formatCurrency,
  formatDateTime,
  formatKg,
  formatPaymentMode,
  type CreateTransactionBuyerInput,
  type CreateTransactionFishermanInput,
} from "@/lib/fishreo-types";
import {
  buildDirectSaleAllocationReceipt,
  buildDirectSalePaymentReceipt,
  buildDirectTransactionSummaryReceipt,
} from "@/lib/receipt-builders";
import type { PrintableReceiptData } from "@/lib/receipt-utils";

export const Route = createFileRoute("/_app/sales")({
  validateSearch: (search: Record<string, unknown>): { inspect?: string | undefined } => ({
    inspect: typeof search["inspect"] === "string" ? search["inspect"] : undefined,
  }),
  head: () => ({
    meta: [{ title: "Direct Sales — FishReo" }],
  }),
  component: SalesPage,
});

interface BuyerDraftRow {
  key: string;
  mode: "registered" | "external";
  buyer_user_id: string;
  buyer_company_name: string;
  buyer_name: string;
  mobile: string;
  purchased_kg: string;
  price_per_kg: string;
}

interface FishermanDraftRow {
  key: string;
  name: string;
  mobile: string;
  catch_details: string;
  kg_contributed: string;
}

function makeKey(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function SalesPage() {
  const {
    currentUser,
    buyerDirectory,
    transactionSummaries,
    transactionBuyerSummaries,
    payments,
    fishermen,
    createTransaction,
    addTransactionBuyer,
  } = useFishReo();

  const searchParams = useSearch({ strict: false }) as { inspect?: string | undefined };
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inspectTxId, setInspectTxId] = useState<string | null>(searchParams.inspect ?? null);
  const [showAddCrewInModal, setShowAddCrewInModal] = useState(false);
  const [addBuyerTxId, setAddBuyerTxId] = useState<string | null>(null);
  const [inspectBuyerAllocId, setInspectBuyerAllocId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PrintableReceiptData | null>(null);

  useEffect(() => {
    if (searchParams.inspect) {
      setInspectTxId(searchParams.inspect);
    }
  }, [searchParams.inspect]);

  const vesselRoster = useMemo(() => buildUniqueFishermanRoster(fishermen), [fishermen]);
  const recentWalkInBuyers = useMemo(
    () => extractWalkInBuyerContacts(transactionBuyerSummaries),
    [transactionBuyerSummaries],
  );

  // Form state for new direct sale
  const [txName, setTxName] = useState("");
  const [fishName, setFishName] = useState("");
  const [totalKg, setTotalKg] = useState("250");
  const [basePrice, setBasePrice] = useState("220");
  const [buyerRows, setBuyerRows] = useState<BuyerDraftRow[]>(() => [
    {
      key: makeKey("b"),
      mode: "registered",
      buyer_user_id: "",
      buyer_company_name: "",
      buyer_name: "",
      mobile: "",
      purchased_kg: "150",
      price_per_kg: "220",
    },
  ]);
  const [crewRows, setCrewRows] = useState<FishermanDraftRow[]>([]);

  const isBoat = currentUser?.role === "boat";

  const filteredSummaries = useMemo(() => {
    if (!query.trim()) return transactionSummaries;
    const q = query.trim().toLowerCase();
    return transactionSummaries.filter((t) =>
      `${t.transaction_name} ${t.fish_name} ${t.owner_boat_name}`.toLowerCase().includes(q),
    );
  }, [query, transactionSummaries]);

  const filteredBuyerAllocations = useMemo(() => {
    if (!query.trim()) return transactionBuyerSummaries;
    const q = query.trim().toLowerCase();
    return transactionBuyerSummaries.filter((tb) =>
      `${tb.transaction_name} ${tb.fish_name} ${tb.buyer_company_name} ${tb.buyer_name} ${tb.owner_boat_name}`
        .toLowerCase()
        .includes(q),
    );
  }, [query, transactionBuyerSummaries]);

  if (!currentUser) return null;

  const totalKgNum = Number(totalKg) || 0;
  const allocatedKgNum = buyerRows.reduce((sum, r) => sum + (Number(r.purchased_kg) || 0), 0);
  const remainingKgNum = Math.max(totalKgNum - allocatedKgNum, 0);

  const addBuyerRow = () => {
    setBuyerRows((prev) => [
      ...prev,
      {
        key: makeKey("b"),
        mode: buyerDirectory.length > 0 ? "registered" : "external",
        buyer_user_id: "",
        buyer_company_name: "",
        buyer_name: "",
        mobile: "",
        purchased_kg: remainingKgNum > 0 ? String(remainingKgNum) : "50",
        price_per_kg: basePrice || "200",
      },
    ]);
  };

  const removeBuyerRow = (key: string) => {
    setBuyerRows((prev) => prev.filter((r) => r.key !== key));
  };

  const updateBuyerRow = (key: string, patch: Partial<BuyerDraftRow>) => {
    setBuyerRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const addCrewRow = () => {
    setCrewRows((prev) => [
      ...prev,
      { key: makeKey("f"), name: "", mobile: "", catch_details: fishName, kg_contributed: "" },
    ]);
  };

  const removeCrewRow = (key: string) => {
    setCrewRows((prev) => prev.filter((r) => r.key !== key));
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(totalKg);
    const base = Number(basePrice);
    if (!txName.trim() || !fishName.trim() || total <= 0 || base <= 0) {
      toast.error("Enter valid lot name, fish species, total weight, and base price");
      return;
    }
    if (buyerRows.length === 0) {
      toast.error("Add at least one buyer allocation");
      return;
    }
    if (allocatedKgNum <= 0 || allocatedKgNum > total) {
      toast.error(`Allocated buyer weight (${allocatedKgNum} kg) cannot exceed ${total} kg`);
      return;
    }

    const buyerAllocations: CreateTransactionBuyerInput[] = [];
    for (const row of buyerRows) {
      const qty = Number(row.purchased_kg);
      const price = Number(row.price_per_kg) || base;
      if (qty <= 0 || price <= 0) {
        toast.error("Each buyer row requires positive weight and price per kg");
        return;
      }
      if (row.mode === "registered") {
        if (!row.buyer_user_id) {
          toast.error("Select a registered buyer or switch the row to Walk-in Buyer");
          return;
        }
        buyerAllocations.push({
          buyer_user_id: row.buyer_user_id,
          purchased_kg: qty,
          price_per_kg: price,
        });
      } else {
        if (!row.buyer_company_name.trim() || !row.buyer_name.trim() || !row.mobile.trim()) {
          toast.error("Enter company name, contact name, and mobile for walk-in buyers");
          return;
        }
        buyerAllocations.push({
          buyer_user_id: null,
          buyer_company_name: row.buyer_company_name.trim(),
          buyer_name: row.buyer_name.trim(),
          mobile: row.mobile.trim(),
          purchased_kg: qty,
          price_per_kg: price,
        });
      }
    }

    const fishermenPayload: CreateTransactionFishermanInput[] = [];
    for (const c of crewRows) {
      if (!c.name.trim() || !c.mobile.trim()) {
        toast.error("Each crew entry requires fisherman name and mobile");
        return;
      }
      fishermenPayload.push({
        name: c.name.trim(),
        mobile: c.mobile.trim(),
        catch_details: c.catch_details.trim() || undefined,
        kg_contributed: c.kg_contributed ? Number(c.kg_contributed) : null,
      });
    }

    setSubmitting(true);
    try {
      await createTransaction({
        transaction_name: txName.trim(),
        fish_name: fishName.trim(),
        total_kg: total,
        base_price_per_kg: base,
        buyer_allocations: buyerAllocations,
        fishermen: fishermenPayload,
      });
      toast.success("Direct harbour sale recorded!");
      setCreateOpen(false);
      setTxName("");
      setFishName("");
      setCrewRows([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record direct sale");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {isBoat ? "Direct Harbour Sales" : "Direct Catch Purchases"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {isBoat
              ? "Split landed catch directly across registered or walk-in buyers and link crew shares."
              : "Inspect catch allocations assigned directly to your company and track balances."}
          </p>
        </div>

        {isBoat && (
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4" />
                Record Direct Sale
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Record Direct Jetty Sale</DialogTitle>
                <DialogDescription>
                  Allocate a fresh landing across one or more buyers and optionally record crew
                  contributors.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateSale} className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="tx-name">Sale / Lot Title *</Label>
                    <Input
                      id="tx-name"
                      placeholder="e.g., Afternoon Jetty Split · Mackerel"
                      value={txName}
                      onChange={(e) => setTxName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tx-fish">Fish Species *</Label>
                    <Input
                      id="tx-fish"
                      placeholder="e.g., Indian Mackerel"
                      value={fishName}
                      onChange={(e) => setFishName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="tx-kg">Total Catch (kg) *</Label>
                      <Input
                        id="tx-kg"
                        type="number"
                        step="0.5"
                        min="1"
                        value={totalKg}
                        onChange={(e) => setTotalKg(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="tx-price">Base ₹/kg *</Label>
                      <Input
                        id="tx-price"
                        type="number"
                        step="1"
                        min="1"
                        value={basePrice}
                        onChange={(e) => setBasePrice(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Weight Allocation Meter */}
                <div className="rounded-lg border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    Allocated:{" "}
                    <span
                      className={`font-semibold ${
                        allocatedKgNum > totalKgNum ? "text-destructive" : "text-foreground"
                      }`}
                    >
                      {formatKg(allocatedKgNum)}
                    </span>{" "}
                    of {formatKg(totalKgNum)}
                  </div>
                  <div className="text-muted-foreground">
                    Unsold buffer:{" "}
                    <span className="font-medium text-foreground">{formatKg(remainingKgNum)}</span>
                  </div>
                </div>

                {/* Buyer Allocations */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">Buyer Allocations</Label>
                    <Button type="button" size="sm" variant="outline" onClick={addBuyerRow}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Buyer
                    </Button>
                  </div>

                  {buyerRows.map((row, idx) => (
                    <div key={row.key} className="space-y-3 rounded-xl border p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="secondary">Buyer #{idx + 1}</Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant={row.mode === "registered" ? "default" : "ghost"}
                            className="h-7 text-xs"
                            onClick={() => updateBuyerRow(row.key, { mode: "registered" })}
                          >
                            <UserCheck className="h-3 w-3" />
                            Registered
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={row.mode === "external" ? "default" : "ghost"}
                            className="h-7 text-xs"
                            onClick={() => updateBuyerRow(row.key, { mode: "external" })}
                          >
                            <UserPlus className="h-3 w-3" />
                            New Buyer
                          </Button>
                        </div>
                        {buyerRows.length > 1 && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => removeBuyerRow(row.key)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>

                      {row.mode === "registered" ? (
                        <div className="space-y-1.5">
                          <Label className="text-xs">Select Registered Buyer</Label>
                          <Select
                            value={row.buyer_user_id}
                            onValueChange={(val) => updateBuyerRow(row.key, { buyer_user_id: val })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Choose buyer company…" />
                            </SelectTrigger>
                            <SelectContent>
                              {buyerDirectory.map((b) => (
                                <SelectItem key={b.user_id} value={b.user_id}>
                                  {b.buyer_company_name} ({b.buyer_name})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {recentWalkInBuyers.length > 0 && (
                            <Select
                              value="custom"
                              onValueChange={(val) => {
                                if (val === "custom") return;
                                const picked = recentWalkInBuyers.find((w) => w.key === val);
                                if (picked) {
                                  updateBuyerRow(row.key, {
                                    buyer_company_name: picked.buyer_company_name,
                                    buyer_name: picked.buyer_name,
                                    mobile: picked.mobile,
                                  });
                                }
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Quick-fill recent dock buyer or enter new…" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="custom">Enter new buyer details</SelectItem>
                                {recentWalkInBuyers.map((w) => (
                                  <SelectItem key={w.key} value={w.key}>
                                    {w.buyer_company_name} · {w.buyer_name} ({w.mobile})
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                          <div className="grid gap-2 sm:grid-cols-3">
                            <Input
                              placeholder="Company Name"
                              value={row.buyer_company_name}
                              onChange={(e) =>
                                updateBuyerRow(row.key, { buyer_company_name: e.target.value })
                              }
                            />
                            <Input
                              placeholder="Contact Person"
                              value={row.buyer_name}
                              onChange={(e) =>
                                updateBuyerRow(row.key, { buyer_name: e.target.value })
                              }
                            />
                            <Input
                              placeholder="Mobile Number"
                              value={row.mobile}
                              onChange={(e) => updateBuyerRow(row.key, { mobile: e.target.value })}
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid gap-2 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-xs">Quantity (kg)</Label>
                          <Input
                            type="number"
                            step="0.5"
                            min="0.5"
                            value={row.purchased_kg}
                            onChange={(e) =>
                              updateBuyerRow(row.key, { purchased_kg: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Price / kg (₹)</Label>
                          <Input
                            type="number"
                            step="1"
                            min="1"
                            value={row.price_per_kg}
                            onChange={(e) =>
                              updateBuyerRow(row.key, { price_per_kg: e.target.value })
                            }
                          />
                        </div>
                        <div className="flex flex-col justify-end rounded-md bg-muted/50 px-3 py-1.5">
                          <span className="text-[11px] text-muted-foreground">Subtotal</span>
                          <span className="font-mono text-sm font-semibold">
                            {formatCurrency(
                              (Number(row.purchased_kg) || 0) *
                                (Number(row.price_per_kg) || Number(basePrice) || 0),
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <Separator />

                {/* Optional Fishermen Contributors */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm font-semibold">Fishermen Catch Contributors</Label>
                      <p className="text-xs text-muted-foreground">
                        Optional crew log linked to this landing.
                      </p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={addCrewRow}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Crew
                    </Button>
                  </div>

                  {crewRows.map((c) => (
                    <div key={c.key} className="space-y-2 rounded-lg border p-3">
                      {vesselRoster.length > 0 && (
                        <Select
                          value="custom"
                          onValueChange={(val) => {
                            if (val === "custom") return;
                            const picked = vesselRoster.find((v) => v.key === val);
                            if (picked) {
                              setCrewRows((prev) =>
                                prev.map((x) =>
                                  x.key === c.key
                                    ? { ...x, name: picked.name, mobile: picked.mobile }
                                    : x,
                                ),
                              );
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Quick-fill from existing fishermen (optional)…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="custom">Custom / new fisherman</SelectItem>
                            {vesselRoster.map((v) => (
                              <SelectItem key={v.key} value={v.key}>
                                {v.name} · {v.mobile}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      <div className="grid gap-2 sm:grid-cols-4">
                        <Input
                          placeholder="Fisherman Name"
                          value={c.name}
                          onChange={(e) =>
                            setCrewRows((prev) =>
                              prev.map((x) =>
                                x.key === c.key ? { ...x, name: e.target.value } : x,
                              ),
                            )
                          }
                        />
                        <Input
                          placeholder="Mobile"
                          value={c.mobile}
                          onChange={(e) =>
                            setCrewRows((prev) =>
                              prev.map((x) =>
                                x.key === c.key ? { ...x, mobile: e.target.value } : x,
                              ),
                            )
                          }
                        />
                        <Input
                          type="number"
                          placeholder="Kg share"
                          value={c.kg_contributed}
                          onChange={(e) =>
                            setCrewRows((prev) =>
                              prev.map((x) =>
                                x.key === c.key ? { ...x, kg_contributed: e.target.value } : x,
                              ),
                            )
                          }
                        />
                        <div className="flex gap-1">
                          <Input
                            placeholder="Catch notes"
                            value={c.catch_details}
                            onChange={(e) =>
                              setCrewRows((prev) =>
                                prev.map((x) =>
                                  x.key === c.key ? { ...x, catch_details: e.target.value } : x,
                                ),
                              )
                            }
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="shrink-0 text-destructive"
                            onClick={() => removeCrewRow(c.key)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? "Saving Sale…" : "Save Direct Sale"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search lot, fish, or buyer…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-8"
        />
      </div>

      {/* Boat View: Transaction Summaries with nested Buyer Allocations */}
      {isBoat ? (
        <div className="space-y-4">
          {filteredSummaries.map((tx) => {
            const buyers = transactionBuyerSummaries.filter(
              (tb) => tb.transaction_id === tx.transaction_id,
            );
            const crew = fishermen.filter((f) => f.transaction_id === tx.transaction_id);

            return (
              <Card key={tx.transaction_id} className="transition-colors hover:border-primary/40">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCrewInModal(false);
                            setInspectTxId(tx.transaction_id);
                          }}
                          className="text-left text-lg font-semibold leading-none tracking-tight hover:text-primary hover:underline cursor-pointer"
                        >
                          {tx.transaction_name}
                        </button>
                        <PaymentStatusBadge status={tx.payment_status} />
                      </div>
                      <CardDescription className="mt-1">
                        {tx.fish_name} · Base rate {formatCurrency(tx.base_price_per_kg)}/kg ·{" "}
                        {formatDateTime(tx.created_at)}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-right text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Catch Sold / Total</p>
                        <p className="font-semibold">
                          {formatKg(tx.sold_kg)} / {formatKg(tx.total_kg)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Total Billed</p>
                        <p className="font-mono font-bold">{formatCurrency(tx.total_amount)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Balance Due</p>
                        <p className="font-mono font-bold text-amber-700 dark:text-amber-400">
                          {formatCurrency(tx.outstanding_amount)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setAddBuyerTxId(tx.transaction_id)}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Add Buyer
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setShowAddCrewInModal(false);
                            setInspectTxId(tx.transaction_id);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Details
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setActiveReceipt(
                              buildDirectTransactionSummaryReceipt(tx, buyers, payments),
                            )
                          }
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Receipt
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Buyer</TableHead>
                        <TableHead>Allocated</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Billed</TableHead>
                        <TableHead>Paid</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {buyers.map((b) => (
                        <TableRow key={b.transaction_buyer_id}>
                          <TableCell>
                            <p className="font-medium">{b.buyer_company_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {b.buyer_name} · {b.mobile}
                            </p>
                          </TableCell>
                          <TableCell>{formatKg(b.purchased_kg)}</TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.price_per_kg)}/kg
                          </TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.total_amount)}
                          </TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.total_paid)}
                          </TableCell>
                          <TableCell>
                            <PaymentStatusBadge status={b.payment_status} />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  setActiveReceipt(buildDirectSaleAllocationReceipt(b, payments))
                                }
                              >
                                <ReceiptText className="h-3.5 w-3.5" />
                                Receipt
                              </Button>
                              <Button size="sm" variant="outline" asChild>
                                <Link to="/payments">
                                  <Wallet className="h-3.5 w-3.5" />
                                  {b.outstanding_amount > 0 ? "Collect" : "Ledger"}
                                </Link>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-muted-foreground">Crew Linked:</span>
                      {crew.length > 0 ? (
                        crew.map((c) => (
                          <Link
                            key={c.id}
                            to="/fishermen"
                            search={{ fisherman: c.mobile || c.name }}
                            title="Open fisherman's full history in Fishermen module"
                            className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-0.5 font-medium transition-colors hover:border-primary hover:text-primary"
                          >
                            <span>{c.name}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {c.mobile}
                            </span>
                            {c.kg_contributed ? (
                              <span className="text-muted-foreground">
                                ({formatKg(c.kg_contributed)})
                              </span>
                            ) : null}
                            <ExternalLink className="h-3 w-3 opacity-60" />
                          </Link>
                        ))
                      ) : (
                        <span className="text-muted-foreground">No fishermen linked yet</span>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setShowAddCrewInModal(true);
                        setInspectTxId(tx.transaction_id);
                      }}
                    >
                      <UserPlus className="h-3 w-3" />
                      {crew.length > 0 ? "Manage Crew" : "Add Fisherman"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {filteredSummaries.length === 0 && (
            <Card className="py-12 text-center">
              <CardContent className="space-y-3">
                <Fish className="mx-auto h-10 w-10 text-muted-foreground/60" />
                <p className="font-semibold">No direct sales found</p>
                <p className="text-sm text-muted-foreground">
                  Record a direct harbour sale to split catch across buyers.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        /* Buyer View: Allocations assigned to this buyer */
        <Card>
          <CardHeader>
            <CardTitle>Your Direct Catch Allocations</CardTitle>
            <CardDescription>
              Direct jetty lots assigned to{" "}
              {currentUser.buyer_company_name ?? currentUser.display_name}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lot / Boat</TableHead>
                  <TableHead>Fish Species</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Rate</TableHead>
                  <TableHead>Total Billed</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Balance Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredBuyerAllocations.map((tb) => (
                  <TableRow
                    key={tb.transaction_buyer_id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setInspectBuyerAllocId(tb.transaction_buyer_id)}
                  >
                    <TableCell>
                      <p className="font-medium">{tb.transaction_name}</p>
                      <p className="text-xs text-muted-foreground">{tb.owner_boat_name}</p>
                    </TableCell>
                    <TableCell>{tb.fish_name}</TableCell>
                    <TableCell>{formatKg(tb.purchased_kg)}</TableCell>
                    <TableCell className="font-mono">
                      {formatCurrency(tb.price_per_kg)}/kg
                    </TableCell>
                    <TableCell className="font-mono">{formatCurrency(tb.total_amount)}</TableCell>
                    <TableCell className="font-mono">{formatCurrency(tb.total_paid)}</TableCell>
                    <TableCell className="font-mono font-semibold">
                      {formatCurrency(tb.outstanding_amount)}
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={tb.payment_status} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveReceipt(buildDirectSaleAllocationReceipt(tb, payments));
                          }}
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          Receipt
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectBuyerAllocId(tb.transaction_buyer_id);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredBuyerAllocations.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                      No direct purchase allocations match your search.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Boat View: Inspect Direct Sale Complete Details Modal */}
      {(() => {
        const inspectedTx = inspectTxId
          ? (transactionSummaries.find((t) => t.transaction_id === inspectTxId) ?? null)
          : null;
        if (!inspectedTx || !isBoat) return null;

        const txBuyers = transactionBuyerSummaries.filter(
          (tb) => tb.transaction_id === inspectedTx.transaction_id,
        );
        const txBuyerIds = new Set(txBuyers.map((b) => b.transaction_buyer_id));
        const txPayments = payments.filter((p) => txBuyerIds.has(p.transaction_buyer_id));
        const txCrew = fishermen.filter((f) => f.transaction_id === inspectedTx.transaction_id);

        return (
          <Dialog
            open={Boolean(inspectedTx)}
            onOpenChange={(open) => {
              if (!open) {
                setInspectTxId(null);
                setShowAddCrewInModal(false);
              }
            }}
          >
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle>{inspectedTx.transaction_name}</DialogTitle>
                    <PaymentStatusBadge status={inspectedTx.payment_status} />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setActiveReceipt(
                        buildDirectTransactionSummaryReceipt(inspectedTx, txBuyers, payments),
                      )
                    }
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    Summary Receipt
                  </Button>
                </div>
                <DialogDescription>
                  {inspectedTx.fish_name} · {inspectedTx.owner_boat_name} · Base rate{" "}
                  {formatCurrency(inspectedTx.base_price_per_kg)}/kg ·{" "}
                  {formatDateTime(inspectedTx.created_at)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Sold / Total Catch</p>
                    <p className="mt-1 font-semibold">
                      {formatKg(inspectedTx.sold_kg)} / {formatKg(inspectedTx.total_kg)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Total Billed</p>
                    <p className="mt-1 font-mono font-bold">
                      {formatCurrency(inspectedTx.total_amount)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Total Paid</p>
                    <p className="mt-1 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(inspectedTx.total_paid)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Balance Due</p>
                    <p className="mt-1 font-mono font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(inspectedTx.outstanding_amount)}
                    </p>
                  </div>
                </div>

                {/* Buyer Breakdown */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold">Buyer Allocations ({txBuyers.length})</h4>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setAddBuyerTxId(inspectedTx.transaction_id)}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Add Buyer
                    </Button>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Buyer</TableHead>
                        <TableHead>Weight</TableHead>
                        <TableHead>Rate</TableHead>
                        <TableHead>Billed</TableHead>
                        <TableHead>Paid</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {txBuyers.map((b) => (
                        <TableRow key={b.transaction_buyer_id}>
                          <TableCell>
                            <p className="font-medium">{b.buyer_company_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {b.buyer_name} · {b.mobile}
                            </p>
                          </TableCell>
                          <TableCell>{formatKg(b.purchased_kg)}</TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.price_per_kg)}/kg
                          </TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.total_amount)}
                          </TableCell>
                          <TableCell className="font-mono">
                            {formatCurrency(b.total_paid)}
                          </TableCell>
                          <TableCell>
                            <PaymentStatusBadge status={b.payment_status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Payment Receipts */}
                <div className="space-y-2">
                  <h4 className="font-semibold">Payment Receipts ({txPayments.length})</h4>
                  {txPayments.length > 0 ? (
                    <div className="space-y-1.5">
                      {txPayments.map((p) => {
                        const alloc = txBuyers.find(
                          (b) => b.transaction_buyer_id === p.transaction_buyer_id,
                        );
                        return (
                          <div
                            key={p.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold">
                                {formatPaymentMode(p.payment_mode)}
                              </span>
                              {alloc && (
                                <span className="ml-2 text-muted-foreground">
                                  · {alloc.buyer_company_name}
                                </span>
                              )}
                              {p.reference_number && (
                                <span className="ml-2 font-mono text-muted-foreground">
                                  Ref: {p.reference_number}
                                </span>
                              )}
                              {p.notes && <p className="text-muted-foreground">{p.notes}</p>}
                            </div>
                            <div className="flex items-center gap-3 text-right">
                              <div>
                                <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                                  +{formatCurrency(p.amount)}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {formatDateTime(p.created_at)}
                                </p>
                              </div>
                              {alloc && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs"
                                  onClick={() =>
                                    setActiveReceipt(buildDirectSalePaymentReceipt(p, alloc))
                                  }
                                >
                                  <ReceiptText className="h-3 w-3" />
                                  Receipt
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                      No payment receipts recorded for this sale yet.
                    </p>
                  )}
                </div>

                <Separator />

                {/* Linked Fishermen Details + Add Crew */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="flex items-center gap-1.5 font-semibold">
                        <Users className="h-4 w-4 text-primary" />
                        Fishermen Linked to This Sale ({txCrew.length})
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Every fisherman attached here also appears in the Fishermen module for full
                        history tracking.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={showAddCrewInModal ? "secondary" : "outline"}
                      onClick={() => setShowAddCrewInModal((prev) => !prev)}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {showAddCrewInModal ? "Close Form" : "Add Fisherman"}
                    </Button>
                  </div>

                  {showAddCrewInModal && (
                    <QuickAttachFishermanForm
                      target={{
                        type: "transaction",
                        transactionId: inspectedTx.transaction_id,
                        defaultCatch: inspectedTx.fish_name,
                      }}
                      existingRoster={vesselRoster}
                      showExtendedFields
                      submitLabel="Add to Direct Sale"
                      onSaved={() => setShowAddCrewInModal(false)}
                      onCancel={() => setShowAddCrewInModal(false)}
                    />
                  )}

                  {txCrew.length > 0 ? (
                    <div className="space-y-2">
                      {txCrew.map((c) => (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-medium">{c.name}</p>
                            <p className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                              <Phone className="h-3 w-3 shrink-0" />
                              <span>{c.mobile}</span>
                            </p>
                            {c.catch_details && (
                              <p className="text-xs text-muted-foreground">{c.catch_details}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {c.kg_contributed && (
                              <Badge variant="secondary">{formatKg(c.kg_contributed)}</Badge>
                            )}
                            <Button size="sm" variant="outline" asChild>
                              <Link to="/fishermen" search={{ fisherman: c.mobile || c.name }}>
                                <ExternalLink className="h-3.5 w-3.5" />
                                Full History
                              </Link>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                      No fishermen recorded for this direct sale yet.
                    </p>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Buyer View: Inspect Direct Purchase Allocation Modal */}
      {(() => {
        const alloc = inspectBuyerAllocId
          ? (transactionBuyerSummaries.find(
              (tb) => tb.transaction_buyer_id === inspectBuyerAllocId,
            ) ?? null)
          : null;
        if (!alloc || isBoat) return null;
        const allocPayments = payments.filter(
          (p) => p.transaction_buyer_id === alloc.transaction_buyer_id,
        );

        return (
          <Dialog
            open={Boolean(alloc)}
            onOpenChange={(open) => !open && setInspectBuyerAllocId(null)}
          >
            <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle>{alloc.transaction_name}</DialogTitle>
                    <PaymentStatusBadge status={alloc.payment_status} />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setActiveReceipt(buildDirectSaleAllocationReceipt(alloc, payments))
                    }
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    Lot Receipt
                  </Button>
                </div>
                <DialogDescription>
                  {alloc.fish_name} · Supplied by {alloc.owner_boat_name} ·{" "}
                  {formatDateTime(alloc.created_at)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Purchased Weight</p>
                    <p className="mt-1 font-semibold">
                      {formatKg(alloc.purchased_kg)} @ {formatCurrency(alloc.price_per_kg)}/kg
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Total Billed</p>
                    <p className="mt-1 font-mono font-bold">{formatCurrency(alloc.total_amount)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Paid</p>
                    <p className="mt-1 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(alloc.total_paid)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Balance Due</p>
                    <p className="mt-1 font-mono font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(alloc.outstanding_amount)}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-semibold">Payment Receipts ({allocPayments.length})</h4>
                  {allocPayments.length > 0 ? (
                    <div className="space-y-1.5">
                      {allocPayments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold">{formatPaymentMode(p.payment_mode)}</p>
                            <p className="text-muted-foreground">
                              {p.reference_number ?? formatDateTime(p.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {formatCurrency(p.amount)}
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() =>
                                setActiveReceipt(buildDirectSalePaymentReceipt(p, alloc))
                              }
                            >
                              <ReceiptText className="h-3 w-3" />
                              Receipt
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                      No payments recorded yet for this allocation.
                    </p>
                  )}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      <AddDirectSaleBuyerDialog
        transaction={
          addBuyerTxId
            ? (transactionSummaries.find((t) => t.transaction_id === addBuyerTxId) ?? null)
            : null
        }
        buyerDirectory={buyerDirectory}
        recentWalkInBuyers={recentWalkInBuyers}
        open={Boolean(addBuyerTxId)}
        onOpenChange={(open) => !open && setAddBuyerTxId(null)}
        onAddBuyer={async (input) => {
          await addTransactionBuyer(input);
        }}
      />

      <FishReoReceiptDialog
        receipt={activeReceipt}
        open={Boolean(activeReceipt)}
        onOpenChange={(open) => !open && setActiveReceipt(null)}
      />
    </div>
  );
}
