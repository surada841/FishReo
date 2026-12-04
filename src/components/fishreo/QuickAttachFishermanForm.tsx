import { useState } from "react";
import { Plus, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFishReo } from "@/context/FishReoContext";
import type { UniqueFishermanOption } from "@/lib/fishermen-history";

interface QuickAttachFishermanFormProps {
  target:
    | { type: "auction"; auctionId: string; defaultCatch?: string | undefined }
    | { type: "transaction"; transactionId: string; defaultCatch?: string | undefined };
  existingRoster: UniqueFishermanOption[];
  showExtendedFields?: boolean;
  submitLabel?: string;
  onSaved?: () => void;
  onCancel?: () => void;
}

export function QuickAttachFishermanForm({
  target,
  existingRoster,
  showExtendedFields = false,
  submitLabel = "Save Fisherman",
  onSaved,
  onCancel,
}: QuickAttachFishermanFormProps) {
  const { upsertFisherman } = useFishReo();
  const [selectedKey, setSelectedKey] = useState("custom");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [kgContributed, setKgContributed] = useState("");
  const [catchDetails, setCatchDetails] = useState(target.defaultCatch ?? "");
  const [saving, setSaving] = useState(false);

  const handleRosterPick = (key: string) => {
    setSelectedKey(key);
    if (key === "custom") {
      setName("");
      setMobile("");
      return;
    }
    const found = existingRoster.find((f) => f.key === key);
    if (found) {
      setName(found.name);
      setMobile(found.mobile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !mobile.trim()) {
      toast.error("Enter fisherman name and phone number");
      return;
    }

    const kgNum = kgContributed.trim() ? Number(kgContributed) : null;
    if (kgContributed.trim() && (!Number.isFinite(kgNum) || (kgNum ?? 0) <= 0)) {
      toast.error("Weight contributed must be greater than zero");
      return;
    }

    setSaving(true);
    try {
      await upsertFisherman({
        name: name.trim(),
        mobile: mobile.trim(),
        catch_details: catchDetails.trim() || target.defaultCatch || undefined,
        kg_contributed: kgNum,
        auction_id: target.type === "auction" ? target.auctionId : null,
        transaction_id: target.type === "transaction" ? target.transactionId : null,
      });
      toast.success(
        `Added ${name.trim()} to this ${target.type === "auction" ? "auction lot" : "direct sale"}`,
      );
      setSelectedKey("custom");
      setName("");
      setMobile("");
      setKgContributed("");
      onSaved?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save fisherman");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border bg-muted/25 p-3.5">
      {existingRoster.length > 0 && (
        <div className="space-y-1">
          <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UserCheck className="h-3.5 w-3.5 text-primary" />
            Quick-fill from existing Fishermen (optional)
          </Label>
          <Select value={selectedKey} onValueChange={handleRosterPick}>
            <SelectTrigger className="h-9 bg-background text-xs">
              <SelectValue placeholder="Enter new or pick existing fisherman…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">Enter new fisherman details</SelectItem>
              {existingRoster.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {f.name} · {f.mobile}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`attach-name-${target.type}`} className="text-xs">
            Fisherman Name *
          </Label>
          <Input
            id={`attach-name-${target.type}`}
            placeholder="e.g., Suresh Babu"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`attach-mobile-${target.type}`} className="text-xs">
            Phone Number *
          </Label>
          <Input
            id={`attach-mobile-${target.type}`}
            placeholder="+91 98462 11092"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            required
          />
        </div>
      </div>

      {showExtendedFields && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`attach-kg-${target.type}`} className="text-xs">
              Weight Contributed (kg)
            </Label>
            <Input
              id={`attach-kg-${target.type}`}
              type="number"
              step="0.5"
              min="0.5"
              placeholder="Optional"
              value={kgContributed}
              onChange={(e) => setKgContributed(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`attach-catch-${target.type}`} className="text-xs">
              Catch Notes
            </Label>
            <Input
              id={`attach-catch-${target.type}`}
              placeholder="Optional catch note"
              value={catchDetails}
              onChange={(e) => setCatchDetails(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={saving}>
          <Plus className="h-3.5 w-3.5" />
          {saving ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
