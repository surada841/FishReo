import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each([
    "/",
    "/dashboard",
    "/auctions",
    "/auctions/auc-live-tuna",
    "/sales",
    "/fishermen",
    "/payments",
    "/history",
    "/reports",
    "/profile",
    "/super-admin",
    "/super-admin/login",
    "/super-admin/dashboard",
    "/super-admin/users",
    "/super-admin/users/user-123",
    "/super-admin/auctions",
    "/super-admin/transactions",
    "/super-admin/payments",
    "/super-admin/reports",
    "/super-admin/audit-logs",
    "/super-admin/profile",
    "/super-admin/settings",
  ])("matches route %s instead of falling back to not found", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
