import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import type { SuperAdminSettingsPayload } from "@/lib/super-admin-types";

export const Route = createFileRoute("/super-admin/_admin/settings")({
  head: () => ({
    meta: [{ title: "Super Admin Settings — FishReo" }],
  }),
  component: SuperAdminSettingsPage,
});

function SuperAdminSettingsPage() {
  const queryClient = useQueryClient();
  const adminApi = useSuperAdminApi();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "shell-profile"],
    queryFn: () => adminApi.getSettings(),
  });

  const [ttl, setTtl] = useState("30");
  const [requireConfirm, setRequireConfirm] = useState(true);
  const [retention, setRetention] = useState("365");
  const [banner, setBanner] = useState("");

  useEffect(() => {
    if (!data?.settings) return;
    setTtl(String(data.settings.impersonationTtlMinutes));
    setRequireConfirm(data.settings.requireConfirmationForImpersonation);
    setRetention(String(data.settings.auditRetentionDays));
    setBanner(data.settings.maintenanceBanner);
  }, [data]);

  const mutation = useMutation({
    mutationFn: (settings: SuperAdminSettingsPayload) => adminApi.saveSettings(settings),
    onSuccess: () => {
      toast.success("Platform security settings saved");
      void queryClient.invalidateQueries({ queryKey: ["super-admin"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    },
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading settings…</p>;
  }
  if (error || !data) {
    return <SuperAdminErrorState error={error} onRetry={() => void refetch()} />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Governance &amp; Security Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure impersonation token lifetime, audit retention, and global admin notices.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Session &amp; Impersonation Policy</CardTitle>
          <CardDescription>
            Controls enforced server-side when issuing signed HttpOnly impersonation cookies.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate({
                impersonationTtlMinutes: Math.max(5, Number(ttl) || 30),
                requireConfirmationForImpersonation: requireConfirm,
                auditRetentionDays: Math.max(30, Number(retention) || 365),
                maintenanceBanner: banner.trim(),
              });
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Impersonation Session TTL (minutes)</Label>
                <Input
                  type="number"
                  min={5}
                  max={240}
                  value={ttl}
                  onChange={(e) => setTtl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Audit Log Retention (days)</Label>
                <Input
                  type="number"
                  min={30}
                  max={3650}
                  value={retention}
                  onChange={(e) => setRetention(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Require Confirmation Before Impersonating</p>
                <p className="text-xs text-muted-foreground">
                  Always display user confirmation dialog before Login as User switches sessions.
                </p>
              </div>
              <Switch checked={requireConfirm} onCheckedChange={setRequireConfirm} />
            </div>

            <div className="space-y-1.5">
              <Label>Super Admin Console Notice Banner (Optional)</Label>
              <Input
                placeholder="e.g., Scheduled harbour database maintenance at 02:00 IST"
                value={banner}
                onChange={(e) => setBanner(e.target.value)}
              />
            </div>

            <Button type="submit" disabled={mutation.isPending}>
              <Save className="h-4 w-4" />
              {mutation.isPending ? "Saving…" : "Save Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
