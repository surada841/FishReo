import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { PaymentMode, PaymentStatus } from "@/lib/fishreo-types";
import type { ImpersonatedMutation } from "@/lib/super-admin.server";
import type {
  AccountStatus,
  ListGlobalAuctionsQuery,
  ListGlobalTransactionsQuery,
  ListUsersQuery,
  SuperAdminSettingsPayload,
  UpdateManagedUserInput,
} from "@/lib/super-admin-types";

export const resolveAdminLoginEmailFn = createServerFn({ method: "POST" })
  .validator((data: { identifier: string }) => data)
  .handler(async ({ data }) => {
    const { resolveLoginEmailByIdentifier } = await import("@/lib/super-admin.server");
    return { email: await resolveLoginEmailByIdentifier(data.identifier) };
  });

export const getSessionContextFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { recordLogin?: boolean | undefined } | undefined) => data ?? {})
  .handler(async ({ context, data }) => {
    const { getSessionContextForUser } = await import("@/lib/super-admin.server");
    return getSessionContextForUser(context.supabase, context.userId, Boolean(data?.recordLogin));
  });

export const getSuperAdminDashboardFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getSuperAdminDashboard } = await import("@/lib/super-admin.server");
    return getSuperAdminDashboard(context.userId);
  });

export const listManagedUsersFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: ListUsersQuery) => data)
  .handler(async ({ context, data }) => {
    const { listManagedUsers } = await import("@/lib/super-admin.server");
    return listManagedUsers(context.userId, data);
  });

export const getManagedUserDetailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { userId: string }) => data)
  .handler(async ({ context, data }) => {
    const { getManagedUserDetail } = await import("@/lib/super-admin.server");
    return getManagedUserDetail(context.userId, data.userId);
  });

export const updateManagedUserFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: UpdateManagedUserInput) => data)
  .handler(async ({ context, data }) => {
    const { updateManagedUserProfile } = await import("@/lib/super-admin.server");
    return updateManagedUserProfile(context.userId, data);
  });

export const setManagedUserStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { userId: string; status: AccountStatus }) => data)
  .handler(async ({ context, data }) => {
    const { setManagedUserStatus } = await import("@/lib/super-admin.server");
    return setManagedUserStatus(context.userId, data.userId, data.status);
  });

export const startImpersonationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { targetUserId: string }) => data)
  .handler(async ({ context, data }) => {
    const { startImpersonationSession } = await import("@/lib/super-admin.server");
    return startImpersonationSession(context.userId, data.targetUserId);
  });

export const returnToSuperAdminFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { endImpersonationSession } = await import("@/lib/super-admin.server");
    return endImpersonationSession(context.userId);
  });

export const getImpersonatedWorkspaceFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getImpersonatedWorkspace } = await import("@/lib/super-admin.server");
    return getImpersonatedWorkspace(context.userId);
  });

export const runImpersonatedMutationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: ImpersonatedMutation) => data)
  .handler(async ({ context, data }) => {
    const { runImpersonatedMutation } = await import("@/lib/super-admin.server");
    return runImpersonatedMutation(context.userId, data);
  });

export const listGlobalAuctionsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: ListGlobalAuctionsQuery) => data)
  .handler(async ({ context, data }) => {
    const { listGlobalAuctions } = await import("@/lib/super-admin.server");
    return listGlobalAuctions(context.userId, data);
  });

export const getGlobalAuctionDetailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { auctionId: string }) => data)
  .handler(async ({ context, data }) => {
    const { getGlobalAuctionDetail } = await import("@/lib/super-admin.server");
    return getGlobalAuctionDetail(context.userId, data.auctionId);
  });

export const listGlobalTransactionsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: ListGlobalTransactionsQuery) => data)
  .handler(async ({ context, data }) => {
    const { listGlobalTransactions } = await import("@/lib/super-admin.server");
    return listGlobalTransactions(context.userId, data);
  });

export const getGlobalTransactionDetailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { transactionId: string }) => data)
  .handler(async ({ context, data }) => {
    const { getGlobalTransactionDetail } = await import("@/lib/super-admin.server");
    return getGlobalTransactionDetail(context.userId, data.transactionId);
  });

export const listGlobalPaymentsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (data: {
      mode?: "all" | PaymentMode | undefined;
      status?: "all" | PaymentStatus | undefined;
      search?: string | undefined;
      page?: number | undefined;
      pageSize?: number | undefined;
    }) => data,
  )
  .handler(async ({ context, data }) => {
    const { listGlobalPayments } = await import("@/lib/super-admin.server");
    return listGlobalPayments(context.userId, data);
  });

export const getSuperAdminReportsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { dateFrom?: string | undefined; dateTo?: string | undefined }) => data)
  .handler(async ({ context, data }) => {
    const { getSuperAdminReports } = await import("@/lib/super-admin.server");
    return getSuperAdminReports(context.userId, data);
  });

export const listAuditLogsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (data: {
      action?: string | undefined;
      search?: string | undefined;
      page?: number | undefined;
      pageSize?: number | undefined;
    }) => data,
  )
  .handler(async ({ context, data }) => {
    const { listAuditLogs } = await import("@/lib/super-admin.server");
    return listAuditLogs(context.userId, data);
  });

export const getSuperAdminSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getSuperAdminSettings } = await import("@/lib/super-admin.server");
    return getSuperAdminSettings(context.userId);
  });

export const saveSuperAdminSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: SuperAdminSettingsPayload) => data)
  .handler(async ({ context, data }) => {
    const { saveSuperAdminSettings } = await import("@/lib/super-admin.server");
    return saveSuperAdminSettings(context.userId, data);
  });

export const updateSuperAdminProfileFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { display_name: string; mobile: string; address?: string | undefined }) => data)
  .handler(async ({ context, data }) => {
    const { updateSuperAdminProfile } = await import("@/lib/super-admin.server");
    return updateSuperAdminProfile(context.userId, data);
  });
