import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, DatabaseBackup, Save, Ship, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { RoleBadge } from "@/components/fishreo/FishReoBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useFishReo } from "@/context/FishReoContext";
import { formatDateTime } from "@/lib/fishreo-types";

export const Route = createFileRoute("/_app/profile")({
  head: () => ({
    meta: [{ title: "Account & Profile — FishReo" }],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { currentUser, authMode, demoAccounts, updateProfile, loginDemo, resetSampleData } =
    useFishReo();

  const [displayName, setDisplayName] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [boatName, setBoatName] = useState("");
  const [license, setLicense] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setDisplayName(currentUser.display_name);
    setMobile(currentUser.mobile);
    setAddress(currentUser.address ?? "");
    setBoatName(currentUser.boat_name ?? "");
    setLicense(currentUser.boat_license_number ?? "");
    setOwnerName(currentUser.owner_name ?? "");
    setCompanyName(currentUser.buyer_company_name ?? "");
    setBuyerName(currentUser.buyer_name ?? "");
  }, [currentUser]);

  if (!currentUser) return null;

  const isBoat = currentUser.role === "boat";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        display_name: displayName,
        mobile,
        address: address || undefined,
        boat_name: isBoat ? boatName : undefined,
        boat_license_number: isBoat ? license : undefined,
        owner_name: isBoat ? ownerName : undefined,
        buyer_company_name: !isBoat ? companyName : undefined,
        buyer_name: !isBoat ? buyerName : undefined,
      });
      toast.success("Account profile saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">
          {isBoat ? "Boat & Owner Profile" : "Buyer Company & Account"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Update contact details, harbour address, and role-verified identity information.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Profile Details</CardTitle>
              <RoleBadge role={currentUser.role} />
            </div>
            <CardDescription>
              Signed in as <span className="font-mono">{currentUser.email}</span> · Member since{" "}
              {formatDateTime(currentUser.created_at)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              {isBoat ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-boat">Boat Name *</Label>
                    <Input
                      id="prof-boat"
                      value={boatName}
                      onChange={(e) => setBoatName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-lic">Boat Licence Number *</Label>
                    <Input
                      id="prof-lic"
                      value={license}
                      onChange={(e) => setLicense(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-owner">Owner / Captain Name *</Label>
                    <Input
                      id="prof-owner"
                      value={ownerName}
                      onChange={(e) => {
                        setOwnerName(e.target.value);
                        setDisplayName(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-company">Company Name *</Label>
                    <Input
                      id="prof-company"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="prof-buyer">Authorized Buyer Name *</Label>
                    <Input
                      id="prof-buyer"
                      value={buyerName}
                      onChange={(e) => {
                        setBuyerName(e.target.value);
                        setDisplayName(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="prof-display">Display Name *</Label>
                  <Input
                    id="prof-display"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-mobile">Mobile Number *</Label>
                  <Input
                    id="prof-mobile"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-address">Harbour / Dock / Cold Chain Address</Label>
                <Textarea
                  id="prof-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? "Saving…" : "Save Profile Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {authMode === "demo" && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Demo Workspace Controls</CardTitle>
              <CardDescription>
                Switch seamlessly between role accounts to test multi-party bidding and settlements.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {demoAccounts.map((acc) => {
                const isActive = acc.user_id === currentUser.user_id;
                const title =
                  acc.role === "boat"
                    ? (acc.boat_name ?? acc.display_name)
                    : (acc.buyer_company_name ?? acc.display_name);
                return (
                  <button
                    key={acc.user_id}
                    type="button"
                    onClick={() => {
                      loginDemo(acc.user_id);
                      toast.success(`Switched to ${title}`);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      isActive ? "border-primary bg-primary/8" : "hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {acc.role === "boat" ? (
                        <Ship className="h-4 w-4 shrink-0 text-sky-600" />
                      ) : (
                        <ShoppingBag className="h-4 w-4 shrink-0 text-teal-600" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {acc.display_name} · {acc.role === "boat" ? "Boat Owner" : "Buyer"}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <Badge className="gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </Badge>
                    )}
                  </button>
                );
              })}

              <Button
                variant="outline"
                className="mt-2 w-full"
                onClick={() => {
                  resetSampleData();
                  toast.success("Sample harbour database reset");
                }}
              >
                <DatabaseBackup className="h-4 w-4" />
                Reset Demo Sample Data
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
