import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { SuperAdminErrorState } from "@/components/super-admin/SuperAdminErrorState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSuperAdminApi } from "@/hooks/useSuperAdminApi";
import { formatDateTime } from "@/lib/fishreo-types";

export const Route = createFileRoute("/super-admin/_admin/profile")({
  head: () => ({
    meta: [{ title: "Super Admin Profile — FishReo" }],
  }),
  component: SuperAdminProfilePage,
});

function SuperAdminProfilePage() {
  const queryClient = useQueryClient();
  const adminApi = useSuperAdminApi();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["super-admin", adminApi.isDemoAdmin ? "demo" : "cloud", "shell-profile"],
    queryFn: () => adminApi.getSettings(),
  });

  const [displayName, setDisplayName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (!data?.profile) return;
    setDisplayName(data.profile.display_name);
    setMobile(data.profile.mobile ?? "");
    setAddress(data.profile.address ?? "");
  }, [data]);

  const mutation = useMutation({
    mutationFn: (input: { display_name: string; mobile: string; address?: string | undefined }) =>
      adminApi.updateProfile(input),
    onSuccess: () => {
      toast.success("Super Admin profile updated");
      void queryClient.invalidateQueries({ queryKey: ["super-admin"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    },
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading Super Admin profile…</p>;
  }
  if (error || !data) {
    return <SuperAdminErrorState error={error} onRetry={() => void refetch()} />;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Super Admin Profile</h1>
        <p className="text-sm text-muted-foreground">
          Manage your administrator identity and contact details.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Administrator Identity</CardTitle>
            <Badge className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              SUPER_ADMIN
            </Badge>
          </div>
          <CardDescription>
            Email: <span className="font-mono">{data.profile.email}</span> · Created{" "}
            {formatDateTime(data.profile.created_at)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate({
                display_name: displayName,
                mobile,
                address: address || undefined,
              });
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Display Name *</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Mobile Number *</Label>
              <Input value={mobile} onChange={(e) => setMobile(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label>Office / Harbour Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <Button type="submit" disabled={mutation.isPending}>
              <Save className="h-4 w-4" />
              {mutation.isPending ? "Saving…" : "Save Profile"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
