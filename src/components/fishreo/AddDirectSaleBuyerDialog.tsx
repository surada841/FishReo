import { useEffect, useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  formatCurrency,
  formatKg,
  type AddTransactionBuyerInput,
  type BuyerDirectoryEntry,
  type TransactionSummary,
  type WalkInBuyerContact,
} from "@/lib/fishreo-types";

interface AddDirectSaleBuyerDialogProps {
  transaction: TransactionSummary | null;
  buyerDirectory: BuyerDirectoryEntry[];
  recentWalkInBuyers: WalkInBuyerContact[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddBuyer: (input: AddTransactionBuyerInput) => Promise<void>;
}

/**
 * Dialog allowing boat owners to add an additional registered or new dockside buyer
 * allocation onto an existing direct harbour sale.
 */
export function AddDirectSaleBuyerDialog({
  transaction,
  buyerDirectory,
  recentWalkInBuyers,
  open,
  onOpenChange,
  onAddBuyer,
}: AddDirectSaleBuyerDialogProps) {
  const [mode, setMode] = useState<"external" | "registered">("external");
  const [buyerUserId, setBuyerUserId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [mobile, setMobile] = useState("");
  const [purchasedKg, setPurchasedKg] = useState("50");
  const [pricePerKg, setPricePerKg] = useState("");
  const [expandLotIfNeeded, setExpandLotIfNeeded] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !transaction) return;
    setMode("external");
    setBuyerUserId("");
    setCompanyName("");
    setBuyerName("");
    setMobile("");
    setPurchasedKg(transaction.remaining_kg > 0 ? String(transaction.remaining_kg) : "50");
    setPricePerKg(String(transaction.base_price_per_kg));
    setExpandLotIfNeeded(transaction.remaining_kg <= 0);
  }, [open, transaction]);

  if (!transaction) return null;

  const qtyNum = Number(purchasedKg) || 0;
  const rateNum = Number(pricePerKg) || 0;
  const subtotal = Number((qtyNum * rateNum).toFixed(2));
  const exceedsRemaining = qtyNum > transaction.remaining_kg;
  const extraKg = Number(Math.max(qtyNum - transaction.remaining_kg, 0).toFixed(2));
  const nextTotalKg = Number((transaction.total_kg + extraKg).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0 || rateNum <= 0) {
      toast.error("Enter valid weight (kg) and rate per kg");
      return;
    }
    if (exceedsRemaining && !expandLotIfNeeded) {
      toast.error(
        `Weight exceeds remaining catch (${formatKg(transaction.remaining_kg)}). Enable lot expansion or lower kg.`,
      );
      return;
    }
    if (mode === "registered") {
      if (!buyerUserId) {
        toast.error("Select a registered buyer");
        return;
      }
    } else if (!companyName.trim() || !buyerName.trim() || !mobile.trim()) {
      toast.error("Enter buyer company, contact name, and mobile number");
      return;
    }

    setSubmitting(true);
    try {
      await onAddBuyer({
        transaction_id: transaction.transaction_id,
        buyer_user_id: mode === "registered" ? buyerUserId : null,
        buyer_company_name: mode === "external" ? companyName.trim() : undefined,
        buyer_name: mode === "external" ? buyerName.trim() : undefined,
        mobile: mode === "external" ? mobile.trim() : undefined,
        purchased_kg: qtyNum,
        price_per_kg: rateNum,
        expand_lot_if_needed: expandLotIfNeeded,
      });
      toast.success("Buyer added to direct sale");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add buyer");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Buyer to Direct Sale</DialogTitle>
          <DialogDescription>
            {transaction.transaction_name} · {transaction.fish_name} · Sold{" "}
            {formatKg(transaction.sold_kg)} / {formatKg(transaction.total_kg)} (Remaining{" "}
            {formatKg(transaction.remaining_kg)})
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === "external" ? "default" : "outline"}
              onClick={() => setMode("external")}
            >
              <UserPlus className="h-3.5 w-3.5" />
              New Buyer
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "registered" ? "default" : "outline"}
              onClick={() => setMode("registered")}
            >
              <UserCheck className="h-3.5 w-3.5" />
              Registered Buyer
            </Button>
          </div>

          {mode === "registered" ? (
            <div className="space-y-1.5">
              <Label htmlFor="add-reg-buyer">Registered Buyer Account *</Label>
              <Select value={buyerUserId} onValueChange={setBuyerUserId}>
                <SelectTrigger id="add-reg-buyer">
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
            <div className="space-y-3">
              {recentWalkInBuyers.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Quick-fill Previous Dock Buyer (optional)
                  </Label>
                  <Select
                    value="custom"
                    onValueChange={(val) => {
                      if (val === "custom") return;
                      const picked = recentWalkInBuyers.find((w) => w.key === val);
                      if (picked) {
                        setCompanyName(picked.buyer_company_name);
                        setBuyerName(picked.buyer_name);
                        setMobile(picked.mobile);
                      }
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Choose recent buyer or enter new details below…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="custom">Enter brand-new buyer details</SelectItem>
                      {recentWalkInBuyers.map((w) => (
                        <SelectItem key={w.key} value={w.key}>
                          {w.buyer_company_name} · {w.buyer_name} ({w.mobile})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="add-buyer-company">Buyer Company / Shop Name *</Label>
                  <Input
                    id="add-buyer-company"
                    placeholder="e.g., Cochin Marine Distributors"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-buyer-name">Buyer Contact Name *</Label>
                  <Input
                    id="add-buyer-name"
                    placeholder="e.g., Nikhil Thomas"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="add-buyer-mobile">Mobile Number *</Label>
                  <Input
                    id="add-buyer-mobile"
                    placeholder="e.g., +91 98470 77889"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="add-buyer-kg">Allocated Weight (kg) *</Label>
              <Input
                id="add-buyer-kg"
                type="number"
                step="0.5"
                min="0.5"
                value={purchasedKg}
                onChange={(e) => setPurchasedKg(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-buyer-rate">Rate / kg (₹) *</Label>
              <Input
                id="add-buyer-rate"
                type="number"
                step="1"
                min="1"
                value={pricePerKg}
                onChange={(e) => setPricePerKg(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col justify-end rounded-lg border bg-muted/40 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">Billed Total</span>
              <span className="font-mono text-sm font-bold text-primary">
                {formatCurrency(subtotal)}
              </span>
            </div>
          </div>

          {exceedsRemaining && qtyNum > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-2">
              <label className="flex items-start gap-2 cursor-pointer font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={expandLotIfNeeded}
                  onChange={(e) => setExpandLotIfNeeded(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
                />
                <span>
                  Expand lot Total Catch from {formatKg(transaction.total_kg)} to{" "}
                  {formatKg(nextTotalKg)} (+{formatKg(extraKg)})
                </span>
              </label>
              <p className="text-muted-foreground pl-6">
                Currently {formatKg(transaction.remaining_kg)} remains unallocated on this lot.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Adding…" : "Add Buyer to Sale"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
