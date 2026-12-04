import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FishReoProvider } from "@/context/FishReoContext";
import { Route as AuctionDetailRoute } from "@/routes/_app/auctions/$auctionId";
import { Route as AuctionsRoute } from "@/routes/_app/auctions/index";
import { Route as DashboardRoute } from "@/routes/_app/dashboard";
import { Route as FishermenRoute } from "@/routes/_app/fishermen";
import { Route as HistoryRoute } from "@/routes/_app/history";
import { Route as PaymentsRoute } from "@/routes/_app/payments";
import { Route as SalesRoute } from "@/routes/_app/sales";
import { Route as AppShellRoute } from "@/routes/_app";
import { Route as IndexRoute } from "@/routes/index";

function createTestRouter(initialPath: string) {
  const rootRoute = createRootRoute({
    component: () => (
      <FishReoProvider>
        <TooltipProvider>
          <Outlet />
        </TooltipProvider>
      </FishReoProvider>
    ),
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: IndexRoute.options.component!,
  });

  const appLayout = createRoute({
    getParentRoute: () => rootRoute,
    id: "_app",
    component: AppShellRoute.options.component!,
  });

  const dashboardRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/dashboard",
    component: DashboardRoute.options.component!,
  });

  const auctionsRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/auctions",
    component: AuctionsRoute.options.component!,
  });

  const auctionDetailRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/auctions/$auctionId",
    component: AuctionDetailRoute.options.component!,
  });

  const salesRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/sales",
    validateSearch: SalesRoute.options.validateSearch!,
    component: SalesRoute.options.component!,
  });

  const fishermenRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/fishermen",
    validateSearch: FishermenRoute.options.validateSearch!,
    component: FishermenRoute.options.component!,
  });

  const paymentsRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/payments",
    component: PaymentsRoute.options.component!,
  });

  const historyRoute = createRoute({
    getParentRoute: () => appLayout,
    path: "/history",
    component: HistoryRoute.options.component!,
  });

  const testTree = rootRoute.addChildren([
    indexRoute,
    appLayout.addChildren([
      dashboardRoute,
      auctionsRoute,
      auctionDetailRoute,
      salesRoute,
      fishermenRoute,
      paymentsRoute,
      historyRoute,
    ]),
  ]);

  return createRouter({
    routeTree: testTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
}

function renderFishReoAt(initialPath: string = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createTestRouter(initialPath);
  return {
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}

describe("FishReo UI & Demo Role Logins", () => {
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

  it("renders compact quick demo logins for Boat Owner, Buyer, and Super Admin roles on /", async () => {
    renderFishReoAt("/");

    expect(await screen.findByText(/Quick Demo Role Login/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /MV Sea Hawk/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /FV Ocean Pearl/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Coastal Fresh Exports/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bluefin Harbour Kitchens/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Super Admin Console/i })).toBeInTheDocument();
  });

  it("signs into Boat Owner demo workspace and confirms an ended auction from dashboard", async () => {
    renderFishReoAt("/");

    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);

    await waitFor(() => {
      expect(screen.getByText(/KL-07-FV-2041/i)).toBeInTheDocument();
      expect(screen.getByText(/Outstanding Receivables/i)).toBeInTheDocument();
      expect(screen.getByText(/Confirm Winner Now/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Confirm Winner Now/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Confirm Winner Now/i)).not.toBeInTheDocument();
    });
  });

  it("signs into Buyer demo workspace and enforces role restriction on /fishermen", async () => {
    const { router } = renderFishReoAt("/");

    const buyerBtn = await screen.findByRole("button", {
      name: /Coastal Fresh Exports/i,
    });
    fireEvent.click(buyerBtn);

    await waitFor(() => {
      expect(screen.getByText(/Verified Seafood Buyer/i)).toBeInTheDocument();
      expect(screen.getByText(/You have been outbid/i)).toBeInTheDocument();
    });

    await act(async () => {
      await router.navigate({ to: "/fishermen" });
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Fishermen & Crew Management is restricted to Boat Owner accounts/i),
      ).toBeInTheDocument();
    });
  });

  it("adds fisherman name & phone inside completed auction Manage Lot and links to complete history", async () => {
    const { router } = renderFishReoAt("/");

    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);

    await screen.findByText(/KL-07-FV-2041/i);

    await act(async () => {
      await router.navigate({
        to: "/auctions/$auctionId",
        params: { auctionId: "auc-completed-snapper" },
      });
    });

    expect(await screen.findByText(/Fishermen on This Lot/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Add Fisherman$/i }));

    fireEvent.change(screen.getByLabelText(/Fisherman Name/i), {
      target: { value: "Ramesh Nair" },
    });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), {
      target: { value: "+91 98470 55661" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save to Lot/i }));

    expect(await screen.findByText("Ramesh Nair")).toBeInTheDocument();
    expect(screen.getByText("+91 98470 55661")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: /Full History/i }));

    expect(await screen.findByText(/Complete Activity History/i)).toBeInTheDocument();
    const historyModal = screen.getByRole("dialog");
    expect(within(historyModal).getByText(/Yesterday Catch #098/i)).toBeInTheDocument();
  });

  it("opens Direct Sale details dialog on click and reflects direct sale fishermen across full history", async () => {
    const { router } = renderFishReoAt("/");

    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);
    await screen.findByText(/KL-07-FV-2041/i);

    await act(async () => {
      await router.navigate({ to: "/sales" });
    });

    expect(await screen.findByText(/Harbour Bulk Split · Oil Sardines/i)).toBeInTheDocument();
    const detailButtons = screen.getAllByRole("button", { name: /View Details/i });
    fireEvent.click(detailButtons[0]!);

    const saleDialog = await screen.findByRole("dialog");
    expect(within(saleDialog).getByText(/Payment Receipts/i)).toBeInTheDocument();
    expect(within(saleDialog).getByText(/Fishermen Linked to This Sale/i)).toBeInTheDocument();
    expect(within(saleDialog).getByText("+91 94473 61905")).toBeInTheDocument();

    // Add recurring fisherman Suresh Babu (already on an Auction lot) to this Direct Sale too
    fireEvent.click(within(saleDialog).getByRole("button", { name: /^Add Fisherman$/i }));
    fireEvent.change(within(saleDialog).getByLabelText(/Fisherman Name/i), {
      target: { value: "Suresh Babu" },
    });
    fireEvent.change(within(saleDialog).getByLabelText(/Phone Number/i), {
      target: { value: "+91 98462 11092" },
    });
    fireEvent.click(within(saleDialog).getByRole("button", { name: /Add to Direct Sale/i }));

    expect(await within(saleDialog).findByText("Suresh Babu")).toBeInTheDocument();

    const fullHistoryLinks = within(saleDialog).getAllByRole("link", { name: /Full History/i });
    fireEvent.click(fullHistoryLinks[0]!);

    expect(await screen.findByText(/Complete Activity History \(2\)/i)).toBeInTheDocument();
    const historyDialog = screen.getByRole("dialog");
    expect(
      within(historyDialog).getByText(/Yellowfin Tuna \(Sashimi Grade\)/i),
    ).toBeInTheDocument();
    expect(
      within(historyDialog).getByText(/Harbour Bulk Split · Oil Sardines/i),
    ).toBeInTheDocument();
  });

  it("completes buyer real-weight submission -> boater acceptance -> final per-kg pricing & official receipt", async () => {
    const { router } = renderFishReoAt("/");

    // 1. Winning Buyer signs in and weighs the Snapper lot (expected 260 kg @ ₹340/kg)
    const buyerBtn = await screen.findByRole("button", { name: /Coastal Fresh Exports/i });
    fireEvent.click(buyerBtn);
    expect(await screen.findByText(/Verified Seafood Buyer/i)).toBeInTheDocument();

    await act(async () => {
      await router.navigate({
        to: "/auctions/$auctionId",
        params: { auctionId: "auc-completed-snapper" },
      });
    });

    const weightInput = await screen.findByLabelText(/Exact Weighed Real Quantity \(kg\)/i);
    fireEvent.change(weightInput, { target: { value: "280" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit Real KG to Boat Owner/i }));

    expect(await screen.findByText(/Pending Boater Acceptance/i)).toBeInTheDocument();

    // 2. Sign out and enter as initiating Boat Owner (MV Sea Hawk)
    fireEvent.click(screen.getByTitle("Sign out"));
    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);
    await screen.findByText(/KL-07-FV-2041/i);

    await act(async () => {
      await router.navigate({
        to: "/auctions/$auctionId",
        params: { auctionId: "auc-completed-snapper" },
      });
    });

    expect(await screen.findByText(/Buyer Weighed/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Accept Real KG/i }));

    // Final total: 280 kg * 340/kg = 95,200
    expect((await screen.findAllByText(/₹95,200/i)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/280 kg/i).length).toBeGreaterThan(0);

    // 3. Open Official Printable Lot Receipt
    const receiptBtn = screen.getByRole("button", { name: /Lot Receipt/i });
    fireEvent.click(receiptBtn);

    const receiptDialog = await screen.findByRole("dialog");
    expect(within(receiptDialog).getByText(/Auction Lot Settlement Receipt/i)).toBeInTheDocument();
    expect(
      within(receiptDialog).getByRole("button", { name: /Print \/ Save PDF/i }),
    ).toBeInTheDocument();
    expect(
      within(receiptDialog).getByRole("button", { name: /Download Receipt/i }),
    ).toBeInTheDocument();
    expect(within(receiptDialog).getAllByText(/₹95,200/i).length).toBeGreaterThan(0);
  });

  it("renders printable receipts in Direct Sales, Payments, and History pages", async () => {
    const { router } = renderFishReoAt("/");

    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);
    await screen.findByText(/KL-07-FV-2041/i);

    // Direct Sales receipt
    await act(async () => {
      await router.navigate({ to: "/sales" });
    });
    const salesReceiptBtns = await screen.findAllByRole("button", { name: /^Receipt$/i });
    fireEvent.click(salesReceiptBtns[0]!);
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /Print \/ Save PDF/i })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /^Close$/i }));

    // Payments & Settlements receipt
    await act(async () => {
      await router.navigate({ to: "/payments" });
    });
    const paymentReceiptBtns = await screen.findAllByRole("button", { name: /^Receipt$/i });
    fireEvent.click(paymentReceiptBtns[0]!);
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /Print \/ Save PDF/i })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: /^Close$/i }));

    // History receipt
    await act(async () => {
      await router.navigate({ to: "/history" });
    });
    const historyReceiptBtns = await screen.findAllByRole("button", { name: /^Receipt$/i });
    fireEvent.click(historyReceiptBtns[0]!);
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /Print \/ Save PDF/i })).toBeInTheDocument();
  });

  it("allows adding a new buyer directly from an existing Direct Sale card", async () => {
    const { router } = renderFishReoAt("/");

    const boatBtn = await screen.findByRole("button", { name: /MV Sea Hawk/i });
    fireEvent.click(boatBtn);
    await screen.findByText(/KL-07-FV-2041/i);

    await act(async () => {
      await router.navigate({ to: "/sales" });
    });

    expect(await screen.findByText(/Harbour Bulk Split · Oil Sardines/i)).toBeInTheDocument();
    const addBuyerButtons = await screen.findAllByRole("button", { name: /^Add Buyer$/i });
    fireEvent.click(addBuyerButtons[0]!);

    const addDialog = await screen.findByRole("dialog");
    expect(within(addDialog).getByText(/Add Buyer to Direct Sale/i)).toBeInTheDocument();

    fireEvent.change(within(addDialog).getByLabelText(/Buyer Company \/ Shop Name/i), {
      target: { value: "Cochin Marine Distributors" },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Buyer Contact Name/i), {
      target: { value: "Nikhil Thomas" },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Mobile Number/i), {
      target: { value: "+91 98470 77889" },
    });
    fireEvent.change(within(addDialog).getByLabelText(/Allocated Weight \(kg\)/i), {
      target: { value: "50" },
    });

    fireEvent.click(within(addDialog).getByRole("button", { name: /Add Buyer to Sale/i }));

    expect(await screen.findByText("Cochin Marine Distributors")).toBeInTheDocument();
    expect(screen.getByText(/Nikhil Thomas/i)).toBeInTheDocument();
  });

  it("renders Demo Mode cleanly without crashing when Supabase env vars are missing", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "");
    vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
    vi.resetModules();

    try {
      const { FishReoProvider: FreshProvider, useFishReo: useFreshFishReo } =
        await import("@/context/FishReoContext");

      function StatusProbe() {
        const { isHydrated, demoAccounts } = useFreshFishReo();
        return (
          <div>
            <span>{isHydrated ? "hydrated" : "loading"}</span>
            <span>accounts:{demoAccounts.length}</span>
          </div>
        );
      }

      render(
        <FreshProvider>
          <StatusProbe />
        </FreshProvider>,
      );

      expect(await screen.findByText("hydrated")).toBeInTheDocument();
      expect(screen.getByText(/accounts:[1-9]\d*/)).toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
