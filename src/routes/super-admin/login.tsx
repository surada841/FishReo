import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { FishReoLogo } from "@/components/fishreo/FishReoBadges";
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
import { useFishReo } from "@/context/FishReoContext";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/super-admin/login")({
  head: () => ({
    meta: [{ title: "Super Admin Login — FishReo" }],
  }),
  component: SuperAdminLoginPage,
});

function SuperAdminLoginPage() {
  const navigate = useNavigate();
  const { isHydrated, isLoading, cloudRole, impersonation, loginDemoSuperAdmin, signInSuperAdmin } =
    useFishReo();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    if (!isHydrated) return;
    if (cloudRole === "super_admin" && !impersonation) {
      void navigate({ to: "/super-admin/dashboard" });
    }
  }, [cloudRole, impersonation, isHydrated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Enter your Super Admin email/username and password");
      return;
    }
    setSubmitting(true);
    try {
      await signInSuperAdmin(identifier, password);
      toast.success("Authenticated as Super Admin");
      void navigate({ to: "/super-admin/dashboard" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Super Admin sign-in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSuperAdminLogin = () => {
    loginDemoSuperAdmin();
    toast.success("Signed in as Demo Super Admin");
    void navigate({ to: "/super-admin/dashboard" });
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim() || !resetEmail.includes("@")) {
      toast.error("Enter a valid Super Admin email address");
      return;
    }
    setSendingReset(true);
    try {
      const redirectTo =
        typeof window !== "undefined" ? `${window.location.origin}/super-admin/login` : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        resetEmail.trim(),
        redirectTo ? { redirectTo } : undefined,
      );
      if (error) throw new Error(error.message);
      toast.success("Password reset instructions sent if the account exists");
      setForgotOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send password reset email");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_oklch(0.26_0.06_238)_0%,_oklch(0.16_0.035_238)_55%,_oklch(0.12_0.025_240)_100%)] text-white flex flex-col">
      <header className="border-b border-white/10 px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <FishReoLogo light />
          <Button
            variant="ghost"
            size="sm"
            className="text-white/80 hover:text-white hover:bg-white/10"
            asChild
          >
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              Back to Harbour Sign In
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md border-white/15 bg-card text-card-foreground shadow-2xl">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="flex justify-center">
              <Badge variant="outline" className="font-mono text-[11px] uppercase tracking-wider">
                SUPER_ADMIN Portal
              </Badge>
            </div>
            <CardTitle className="text-2xl font-bold">Super Admin Sign In</CardTitle>
            <CardDescription>
              Restricted platform governance console. Only backend-verified{" "}
              <span className="font-mono text-xs">super_admin</span> accounts are authorized.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sa-identifier">Email or Username</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="sa-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="admin@fishreo.com or username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="sa-password">Password</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(identifier.includes("@") ? identifier : "");
                      setForgotOpen(true);
                    }}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="sa-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={submitting || isLoading}>
                <KeyRound className="h-4 w-4" />
                {submitting || isLoading ? "Verifying Authorization…" : "Login as Super Admin"}
              </Button>
            </form>

            <div className="mt-5 rounded-lg border border-primary/20 bg-primary/5 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground">Instant Super Admin Demo</span>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier("admin@fishreo.demo");
                    setPassword("demo123");
                  }}
                  className="font-mono text-[11px] text-primary hover:underline cursor-pointer"
                >
                  Fill credentials
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Username <span className="font-mono font-medium text-foreground">superadmin</span>{" "}
                or <span className="font-mono font-medium text-foreground">admin@fishreo.demo</span>{" "}
                · Password <span className="font-mono font-medium text-foreground">demo123</span>
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-full gap-1.5"
                onClick={handleDemoSuperAdminLogin}
              >
                <ShieldCheck className="h-4 w-4 text-primary" />
                Enter Super Admin Demo Console
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Super Admin Password</DialogTitle>
            <DialogDescription>
              Enter your registered Super Admin email address to receive a secure password recovery
              link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleForgotPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Super Admin Email</Label>
              <Input
                id="reset-email"
                type="email"
                placeholder="admin@fishreo.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={sendingReset}>
                {sendingReset ? "Sending Link…" : "Send Reset Link"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
