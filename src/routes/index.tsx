import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Cloud,
  DatabaseBackup,
  KeyRound,
  Layers,
  ShieldCheck,
  Ship,
  ShoppingBag,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { FishReoLogo } from "@/components/fishreo/FishReoBadges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFishReo } from "@/context/FishReoContext";
import { DEMO_ACCOUNT_PRESETS } from "@/lib/fishreo-sample-data";
import { signInSchema, type AccountRole, type AuthMode } from "@/lib/fishreo-types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "FishReo — Sign In" }],
  }),
  component: AuthLandingPage,
});

function AuthLandingPage() {
  const navigate = useNavigate();
  const {
    isHydrated,
    isLoading,
    cloudRole,
    impersonation,
    currentUser,
    demoAccounts,
    loginDemo,
    loginDemoSuperAdmin,
    signInWithPassword,
    registerAccount,
    resetSampleData,
  } = useFishReo();

  const [authTab, setAuthTab] = useState<"signin" | "register">("signin");
  const [targetMode, setTargetMode] = useState<AuthMode>("demo");
  const [submitting, setSubmitting] = useState(false);

  // Sign-in state
  const [signInEmail, setSignInEmail] = useState("seahawk@fishreo.demo");
  const [signInPassword, setSignInPassword] = useState("demo123");

  // Registration state
  const [regRole, setRegRole] = useState<AccountRole>("boat");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regMobile, setRegMobile] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [regBoatName, setRegBoatName] = useState("");
  const [regLicense, setRegLicense] = useState("");
  const [regOwnerName, setRegOwnerName] = useState("");
  const [regCompanyName, setRegCompanyName] = useState("");
  const [regBuyerName, setRegBuyerName] = useState("");

  useEffect(() => {
    if (!isHydrated) return;
    if (cloudRole === "super_admin" && !impersonation) {
      void navigate({ to: "/super-admin/dashboard" });
      return;
    }
    if (currentUser) {
      void navigate({ to: "/dashboard" });
    }
  }, [cloudRole, currentUser, impersonation, isHydrated, navigate]);

  const handleDemoLogin = (userId: string, label: string) => {
    try {
      loginDemo(userId);
      toast.success(`Signed in as ${label}`);
      void navigate({ to: "/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open demo account");
    }
  };

  const handleDemoSuperAdminLogin = () => {
    loginDemoSuperAdmin();
    toast.success("Signed in as Demo Super Admin");
    void navigate({ to: "/super-admin/dashboard" });
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signInSchema.safeParse({ email: signInEmail, password: signInPassword });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check your login details");
      return;
    }

    setSubmitting(true);
    try {
      await signInWithPassword(parsed.data.email, parsed.data.password, targetMode);
      toast.success("Welcome back to FishReo");
      void navigate({ to: "/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to sign in");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regEmail.trim() || !regPassword || regPassword.length < 6 || !regMobile.trim()) {
      toast.error("Valid email, 6+ character password, and mobile number are required");
      return;
    }
    if (regRole === "boat" && (!regBoatName.trim() || !regLicense.trim() || !regOwnerName.trim())) {
      toast.error("Boat name, licence number, and owner name are required");
      return;
    }
    if (regRole === "buyer" && (!regCompanyName.trim() || !regBuyerName.trim())) {
      toast.error("Company name and buyer contact name are required");
      return;
    }

    setSubmitting(true);
    try {
      const res = await registerAccount(
        {
          role: regRole,
          email: regEmail,
          password: regPassword,
          mobile: regMobile,
          address: regAddress || undefined,
          boat_name: regBoatName || undefined,
          boat_license_number: regLicense || undefined,
          owner_name: regOwnerName || undefined,
          buyer_company_name: regCompanyName || undefined,
          buyer_name: regBuyerName || undefined,
        },
        targetMode,
      );
      if (res.needsEmailConfirmation) {
        toast.success("Account registered! Check your email to verify and sign in.");
        setAuthTab("signin");
      } else {
        toast.success("Account created — welcome to FishReo!");
        void navigate({ to: "/dashboard" });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetDemo = () => {
    resetSampleData();
    toast.success("Sample harbour data restored to defaults");
  };

  const presetIds = new Set(DEMO_ACCOUNT_PRESETS.map((p) => p.profile.user_id));
  const customDemoAccounts = demoAccounts.filter((acc) => !presetIds.has(acc.user_id));

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[radial-gradient(ellipse_at_top,_oklch(0.93_0.04_212)_0%,_var(--background)_55%)] dark:bg-[radial-gradient(ellipse_at_top,_oklch(0.24_0.06_225)_0%,_var(--background)_55%)]">
      {/* Compact Header */}
      <header className="border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <FishReoLogo />
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button variant="ghost" size="sm" onClick={handleResetDemo} className="px-2 sm:px-3">
              <DatabaseBackup className="h-4 w-4" />
              <span className="hidden sm:inline">Reset Demo</span>
            </Button>
            <Button variant="outline" size="sm" asChild className="px-2.5 sm:px-3">
              <Link to="/super-admin/login" className="gap-1.5">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span>Super Admin</span>
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Centered Single-Screen Auth Card */}
      <main className="flex flex-1 items-center justify-center px-3 py-5 sm:px-6 sm:py-8">
        <Card className="w-full max-w-md border-border/90 shadow-lg sm:max-w-lg">
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-xl font-bold">Welcome to FishReo</CardTitle>
                <CardDescription className="text-xs sm:text-sm">
                  Sign in or create a Boat Owner or Seafood Buyer account.
                </CardDescription>
              </div>
            </div>

            {/* Mode Switcher */}
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg border bg-muted/40 p-1">
              <button
                type="button"
                onClick={() => setTargetMode("demo")}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  targetMode === "demo"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Demo Workspace
              </button>
              <button
                type="button"
                onClick={() => setTargetMode("cloud")}
                className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  targetMode === "cloud"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                Lovable Cloud
              </button>
            </div>
          </CardHeader>

          <CardContent>
            <Tabs value={authTab} onValueChange={(v) => setAuthTab(v as "signin" | "register")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin" className="gap-1.5">
                  <KeyRound className="h-3.5 w-3.5" />
                  Sign In
                </TabsTrigger>
                <TabsTrigger value="register" className="gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  Register
                </TabsTrigger>
              </TabsList>

              <TabsContent value="signin" className="mt-4 space-y-4">
                <form onSubmit={handleSignInSubmit} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="signin-email">Email Address</Label>
                    <Input
                      id="signin-email"
                      type="email"
                      placeholder="you@harbour.com"
                      value={signInEmail}
                      onChange={(e) => setSignInEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="signin-password">Password</Label>
                    <Input
                      id="signin-password"
                      type="password"
                      placeholder="••••••••"
                      value={signInPassword}
                      onChange={(e) => setSignInPassword(e.target.value)}
                      required
                    />
                  </div>

                  <Button type="submit" className="w-full" disabled={submitting || isLoading}>
                    {submitting || isLoading ? "Signing in…" : "Sign In to FishReo"}
                  </Button>
                </form>

                {/* Compact Demo Role Quick Logins */}
                <div className="space-y-2 border-t pt-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-medium">Quick Demo Role Login</span>
                    <span className="font-mono text-[11px]">demo123</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {DEMO_ACCOUNT_PRESETS.map((p) => {
                      const label =
                        p.profile.role === "boat"
                          ? (p.profile.boat_name ?? p.profile.display_name)
                          : (p.profile.buyer_company_name ?? p.profile.display_name);
                      return (
                        <Button
                          key={p.profile.user_id}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 justify-start gap-1.5 text-xs"
                          onClick={() => handleDemoLogin(p.profile.user_id, label)}
                        >
                          {p.profile.role === "boat" ? (
                            <Ship className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                          ) : (
                            <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                          )}
                          <span className="truncate">{label}</span>
                          <span className="ml-auto text-[10px] uppercase text-muted-foreground">
                            {p.profile.role}
                          </span>
                        </Button>
                      );
                    })}
                    {customDemoAccounts.map((acc) => {
                      const label =
                        acc.role === "boat"
                          ? (acc.boat_name ?? acc.display_name)
                          : (acc.buyer_company_name ?? acc.display_name);
                      return (
                        <Button
                          key={acc.user_id}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 justify-start gap-1.5 text-xs"
                          onClick={() => handleDemoLogin(acc.user_id, label)}
                        >
                          <span className="truncate">{label}</span>
                          <span className="ml-auto text-[10px] uppercase text-muted-foreground">
                            {acc.role}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 w-full justify-start gap-1.5 text-xs"
                    onClick={handleDemoSuperAdminLogin}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="truncate font-medium">Super Admin Console</span>
                    <span className="ml-auto font-mono text-[10px] uppercase text-muted-foreground">
                      SUPER_ADMIN
                    </span>
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="register" className="mt-4">
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label>Account Role</Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRegRole("boat")}
                        className={`flex items-center gap-2 rounded-lg border p-2.5 text-left transition-all cursor-pointer ${
                          regRole === "boat"
                            ? "border-primary bg-primary/8 ring-1 ring-primary"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <Ship className="h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">Boat Owner</p>
                          <p className="truncate text-[11px] text-muted-foreground">Sell catch</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRegRole("buyer")}
                        className={`flex items-center gap-2 rounded-lg border p-2.5 text-left transition-all cursor-pointer ${
                          regRole === "buyer"
                            ? "border-teal-600 bg-teal-500/10 ring-1 ring-teal-600"
                            : "border-border hover:bg-muted/50"
                        }`}
                      >
                        <ShoppingBag className="h-4 w-4 shrink-0 text-teal-600" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold">Buyer</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            Bid &amp; buy
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>

                  <Separator />

                  {regRole === "boat" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="reg-boat-name">Boat Name</Label>
                        <Input
                          id="reg-boat-name"
                          placeholder="e.g., MV Arabian Star"
                          value={regBoatName}
                          onChange={(e) => setRegBoatName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-license">Boat Licence Number</Label>
                        <Input
                          id="reg-license"
                          placeholder="KL-07-FV-3090"
                          value={regLicense}
                          onChange={(e) => setRegLicense(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-owner">Owner Name</Label>
                        <Input
                          id="reg-owner"
                          placeholder="Joseph Mathew"
                          value={regOwnerName}
                          onChange={(e) => setRegOwnerName(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="reg-company">Buyer Company Name</Label>
                        <Input
                          id="reg-company"
                          placeholder="e.g., Malabar Marine Exports"
                          value={regCompanyName}
                          onChange={(e) => setRegCompanyName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="reg-buyer-name">Authorized Buyer Name</Label>
                        <Input
                          id="reg-buyer-name"
                          placeholder="Rakesh Nair"
                          value={regBuyerName}
                          onChange={(e) => setRegBuyerName(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-mobile">Mobile Number</Label>
                      <Input
                        id="reg-mobile"
                        placeholder="+91 98470 00000"
                        value={regMobile}
                        onChange={(e) => setRegMobile(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">Email Address</Label>
                      <Input
                        id="reg-email"
                        type="email"
                        placeholder="name@company.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Password</Label>
                      <Input
                        id="reg-password"
                        type="password"
                        placeholder="Min 6 characters"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-address">Harbour / Address</Label>
                      <Input
                        id="reg-address"
                        placeholder="Optional"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                      />
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={submitting || isLoading}>
                    {submitting || isLoading
                      ? "Creating account…"
                      : `Register ${regRole === "boat" ? "Boat Owner" : "Buyer"} Account`}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
