import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, LogIn, ShieldCheck, Ship, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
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
import { useFishReo } from "@/context/FishReoContext";
import type { ManagedUserRecord } from "@/lib/super-admin-types";

export function ImpersonateConfirmDialog({
  user,
  open,
  onOpenChange,
}: {
  user: ManagedUserRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { beginImpersonation } = useFishReo();
  const [submitting, setSubmitting] = useState(false);

  if (!user) return null;

  const accountLabel =
    user.role === "boat"
      ? (user.boat_name ?? user.display_name)
      : (user.buyer_company_name ?? user.display_name);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await beginImpersonation(user.user_id);
      onOpenChange(false);
      toast.success(`Logged in as ${user.display_name} – Super Admin Access`);
      void navigate({ to: "/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start impersonation session");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-600" />
            Confirm Login as User
          </AlertDialogTitle>
          <AlertDialogDescription>
            You are about to open this user&apos;s workspace using a secure backend-signed
            impersonation session. Your Super Admin session remains active and this access will be
            recorded in Audit Logs.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-2.5 rounded-xl border bg-muted/40 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{accountLabel}</span>
            <Badge variant="outline" className="gap-1">
              {user.role === "boat" ? (
                <>
                  <Ship className="h-3 w-3" /> Boat User
                </>
              ) : (
                <>
                  <ShoppingBag className="h-3 w-3" /> Buyer User
                </>
              )}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
            <div>
              <span className="block text-[11px] uppercase">Contact Name</span>
              <span className="font-medium text-foreground">{user.display_name}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase">Email</span>
              <span className="font-mono text-foreground">{user.email}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase">Mobile</span>
              <span className="font-mono text-foreground">{user.mobile || "—"}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase">Status</span>
              <span className="font-medium capitalize text-foreground">{user.account_status}</span>
            </div>
          </div>
          {user.account_status === "inactive" && (
            <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>This user account is currently deactivated.</span>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={submitting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              void handleConfirm();
            }}
            disabled={submitting}
          >
            <LogIn className="mr-1.5 h-4 w-4" />
            {submitting ? "Switching Session…" : "Confirm & Open Workspace"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
