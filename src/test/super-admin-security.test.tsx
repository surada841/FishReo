import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FishReoProvider } from "@/context/FishReoContext";
import {
  signImpersonationToken,
  verifyImpersonationToken,
  type ImpersonationTokenPayload,
} from "@/lib/impersonation-crypto.server";
import {
  DEMO_SESSION_STORAGE_KEY,
  getSavedDemoUserId,
  loadDemoDatabase,
  setSavedDemoUserId,
} from "@/lib/fishreo-demo-engine";
import { Route as AppShellRoute } from "@/routes/_app";
import { Route as UserDashboardRoute } from "@/routes/_app/dashboard";
import { Route as SuperAdminShellRoute } from "@/routes/super-admin/_admin";
import { Route as SuperAdminAuditLogsRoute } from "@/routes/super-admin/_admin/audit-logs";
import { Route as SuperAdminDashboardRoute } from "@/routes/super-admin/_admin/dashboard";
import { Route as SuperAdminUsersRoute } from "@/routes/super-admin/_admin/users/index";
import { Route as SuperAdminLoginRoute } from "@/routes/super-admin/login";

function renderSuperAdminRoute(initialPath: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <FishReoProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </FishReoProvider>
    ),
  });

  const loginRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/super-admin/login",
    component: SuperAdminLoginRoute.options.component!,
  });

  const appLayout = createRoute({
    getParentRoute: () => rootRoute,
    id: "_app",
    component: AppShellRoute.options.component!,
  });

  const userDashboard = createRoute({
    getParentRoute: () => appLayout,
    path: "/dashboard",
    component: UserDashboardRoute.options.component!,
  });

  const adminLayout = createRoute({
    getParentRoute: () => rootRoute,
    id: "super-admin-layout",
    component: SuperAdminShellRoute.options.component!,
  });

  const adminDash = createRoute({
    getParentRoute: () => adminLayout,
    path: "/super-admin/dashboard",
    component: SuperAdminDashboardRoute.options.component!,
  });

  const adminUsers = createRoute({
    getParentRoute: () => adminLayout,
    path: "/super-admin/users",
    validateSearch: SuperAdminUsersRoute.options.validateSearch!,
    component: SuperAdminUsersRoute.options.component!,
  });

  const adminAuditLogs = createRoute({
    getParentRoute: () => adminLayout,
    path: "/super-admin/audit-logs",
    component: SuperAdminAuditLogsRoute.options.component!,
  });

  const router = createRouter({
    routeTree: rootRoute.addChildren([
      loginRoute,
      appLayout.addChildren([userDashboard]),
      adminLayout.addChildren([adminDash, adminUsers, adminAuditLogs]),
    ]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return {
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}

describe("Super Admin Security & Impersonation Crypto", () => {
  beforeAll(() => {
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  beforeEach(() => {
    window.localStorage.clear();
  });

  it("signs and verifies HMAC-SHA256 impersonation tokens and rejects tampered or expired tokens", async () => {
    const secret = "test-only-signing-secret-for-vitest";
    const now = 1_700_000_000_000;
    const payload: ImpersonationTokenPayload = {
      sessionId: "sess-1",
      adminUserId: "admin-1",
      adminEmail: "admin@fishreo.test",
      adminName: "Root Admin",
      targetUserId: "boat-1",
      targetRole: "boat",
      targetDisplayName: "Capt. Rajesh Nair",
      targetAccountLabel: "MV Sea Hawk",
      iat: now,
      exp: now + 30 * 60_000,
    };

    const token = await signImpersonationToken(payload, secret);

    const validResult = await verifyImpersonationToken(token, secret, now + 60_000);
    expect(validResult.valid).toBe(true);
    if (validResult.valid) {
      expect(validResult.payload.targetUserId).toBe("boat-1");
      expect(validResult.payload.adminUserId).toBe("admin-1");
    }

    // Tampered token fails verification
    const tampered = `${token.slice(0, -4)}AAAA`;
    const tamperedResult = await verifyImpersonationToken(tampered, secret, now + 60_000);
    expect(tamperedResult.valid).toBe(false);

    // Expired token reports expired: true
    const expiredResult = await verifyImpersonationToken(token, secret, now + 31 * 60_000);
    expect(expiredResult.valid).toBe(false);
    if (!expiredResult.valid) {
      expect(expiredResult.expired).toBe(true);
    }
  });

  it("renders Super Admin Login form with Email/Username, Password, and Forgot Password", async () => {
    renderSuperAdminRoute("/super-admin/login");

    expect(await screen.findByText(/Super Admin Sign In/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email or Username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Forgot password\?/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Login as Super Admin/i })).toBeInTheDocument();
  });

  it("blocks direct URL access to /super-admin/dashboard for non-Super-Admin users", async () => {
    // Even if a Boat demo user is active, /super-admin/dashboard must deny access
    setSavedDemoUserId("demo-boat-seahawk");
    renderSuperAdminRoute("/super-admin/dashboard");

    await waitFor(() => {
      expect(screen.queryByText(/Global Platform Overview/i)).not.toBeInTheDocument();
    });
  });

  it("logs in via 1-click Demo Super Admin button and loads live analytics dashboard", async () => {
    renderSuperAdminRoute("/super-admin/login");

    const demoBtn = await screen.findByRole("button", { name: /Enter Super Admin Demo Console/i });
    fireEvent.click(demoBtn);

    expect(await screen.findByText(/Global Platform Overview/i)).toBeInTheDocument();
    expect(screen.getByText(/Total Registered Users/i)).toBeInTheDocument();
    expect(getSavedDemoUserId()).toBe("demo-super-admin");
  });

  it("authenticates Demo Super Admin via username/email + password (superadmin / demo123)", async () => {
    renderSuperAdminRoute("/super-admin/login");

    const identifierInput = await screen.findByLabelText(/Email or Username/i);
    const passwordInput = screen.getByLabelText(/Password/i);

    fireEvent.change(identifierInput, { target: { value: "superadmin" } });
    fireEvent.change(passwordInput, { target: { value: "demo123" } });
    fireEvent.click(screen.getByRole("button", { name: /^Login as Super Admin$/i }));

    expect(await screen.findByText(/Global Platform Overview/i)).toBeInTheDocument();
  });

  it("supports secure Login as User and Return to Super Admin in Demo Mode without storing impersonation tokens in localStorage", async () => {
    setSavedDemoUserId("demo-super-admin");
    const { router } = renderSuperAdminRoute("/super-admin/users?tab=boat");

    expect(await screen.findByText(/Boat Users Directory/i)).toBeInTheDocument();
    expect(await screen.findByText(/MV Sea Hawk/i)).toBeInTheDocument();

    const loginAsButtons = screen.getAllByRole("button", { name: /Login as User/i });
    fireEvent.click(loginAsButtons[0]!);

    expect(await screen.findByText(/Confirm Login as User/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Open Workspace/i }));

    const banner = await screen.findByTestId("impersonation-banner");
    expect(banner).toHaveTextContent(/Logged in as .* – Super Admin Access/i);

    // Impersonation must NOT overwrite localStorage Super Admin identity or persist impersonation tokens
    expect(window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY)).toBe("demo-super-admin");

    // Attempting to navigate directly to /super-admin/dashboard while impersonating must stay blocked
    await act(async () => {
      await router.navigate({ to: "/super-admin/dashboard" });
    });
    await waitFor(() => {
      expect(screen.queryByText(/Global Platform Overview/i)).not.toBeInTheDocument();
    });

    // Returning to Super Admin restores the Admin dashboard and records audit logs
    const returnBtn = await screen.findByRole("button", { name: /Return to Super Admin/i });
    fireEvent.click(returnBtn);

    expect(await screen.findByText(/Global Platform Overview/i)).toBeInTheDocument();
    const db = loadDemoDatabase();
    const actions = (db.audit_logs ?? []).map((l) => l.action);
    expect(actions).toContain("impersonation_started");
    expect(actions).toContain("impersonation_ended");
  });
});
