import { useCallback, useMemo } from "react";
import { useFishReo } from "@/context/FishReoContext";
import {
  getGlobalAuctionDetailFn,
  getGlobalTransactionDetailFn,
  getManagedUserDetailFn,
  getSuperAdminDashboardFn,
  getSuperAdminReportsFn,
  getSuperAdminSettingsFn,
  listAuditLogsFn,
  listGlobalAuctionsFn,
  listGlobalPaymentsFn,
  listGlobalTransactionsFn,
  listManagedUsersFn,
  saveSuperAdminSettingsFn,
  setManagedUserStatusFn,
  updateManagedUserFn,
  updateSuperAdminProfileFn,
} from "@/functions/super-admin.functions";
import { loadDemoDatabase } from "@/lib/fishreo-demo-engine";
import type { PaymentMode, PaymentStatus } from "@/lib/fishreo-types";
import {
  getDemoGlobalAuctionDetail,
  getDemoGlobalTransactionDetail,
  getDemoManagedUserDetail,
  getDemoSuperAdminDashboard,
  getDemoSuperAdminProfile,
  getDemoSuperAdminReports,
  getDemoSuperAdminSettings,
  listDemoAuditLogs,
  listDemoGlobalAuctions,
  listDemoGlobalPayments,
  listDemoGlobalTransactions,
  listDemoManagedUsers,
  saveDemoSuperAdminSettingsInDb,
  setDemoManagedUserStatusInDb,
  updateDemoManagedUserInDb,
  updateDemoSuperAdminProfileInDb,
} from "@/lib/super-admin-demo-engine";
import type {
  AccountStatus,
  ListGlobalAuctionsQuery,
  ListGlobalTransactionsQuery,
  ListUsersQuery,
  SuperAdminSettingsPayload,
  UpdateManagedUserInput,
} from "@/lib/super-admin-types";

export function useSuperAdminApi() {
  const { authMode, cloudRole, impersonation, demoDb, commitDemoDb } = useFishReo();
  const isDemoAdmin = authMode === "demo" && cloudRole === "super_admin" && !impersonation;

  const ensureDemoAdmin = useCallback(() => {
    if (!isDemoAdmin) {
      throw new Error("Super Admin access required.");
    }
    return demoDb ?? loadDemoDatabase();
  }, [demoDb, isDemoAdmin]);

  const getDashboard = useCallback(async () => {
    if (isDemoAdmin) {
      return getDemoSuperAdminDashboard(ensureDemoAdmin());
    }
    return getSuperAdminDashboardFn();
  }, [ensureDemoAdmin, isDemoAdmin]);

  const listUsers = useCallback(
    async (query: ListUsersQuery) => {
      if (isDemoAdmin) {
        return listDemoManagedUsers(ensureDemoAdmin(), query);
      }
      return listManagedUsersFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const getUserDetail = useCallback(
    async (userId: string) => {
      if (isDemoAdmin) {
        return getDemoManagedUserDetail(ensureDemoAdmin(), userId);
      }
      return getManagedUserDetailFn({ data: { userId } });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const updateUser = useCallback(
    async (input: UpdateManagedUserInput) => {
      if (isDemoAdmin) {
        const res = updateDemoManagedUserInDb(ensureDemoAdmin(), input);
        commitDemoDb(res.db);
        return res.user;
      }
      return updateManagedUserFn({ data: input });
    },
    [commitDemoDb, ensureDemoAdmin, isDemoAdmin],
  );

  const setUserStatus = useCallback(
    async (userId: string, status: AccountStatus) => {
      if (isDemoAdmin) {
        const res = setDemoManagedUserStatusInDb(ensureDemoAdmin(), userId, status);
        commitDemoDb(res.db);
        return res.user;
      }
      return setManagedUserStatusFn({ data: { userId, status } });
    },
    [commitDemoDb, ensureDemoAdmin, isDemoAdmin],
  );

  const listGlobalAuctions = useCallback(
    async (query: ListGlobalAuctionsQuery) => {
      if (isDemoAdmin) {
        return listDemoGlobalAuctions(ensureDemoAdmin(), query);
      }
      return listGlobalAuctionsFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const getGlobalAuctionDetail = useCallback(
    async (auctionId: string) => {
      if (isDemoAdmin) {
        return getDemoGlobalAuctionDetail(ensureDemoAdmin(), auctionId);
      }
      return getGlobalAuctionDetailFn({ data: { auctionId } });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const listGlobalTransactions = useCallback(
    async (query: ListGlobalTransactionsQuery) => {
      if (isDemoAdmin) {
        return listDemoGlobalTransactions(ensureDemoAdmin(), query);
      }
      return listGlobalTransactionsFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const getGlobalTransactionDetail = useCallback(
    async (transactionId: string) => {
      if (isDemoAdmin) {
        return getDemoGlobalTransactionDetail(ensureDemoAdmin(), transactionId);
      }
      return getGlobalTransactionDetailFn({ data: { transactionId } });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const listGlobalPayments = useCallback(
    async (query: {
      mode?: "all" | PaymentMode | undefined;
      status?: "all" | PaymentStatus | undefined;
      search?: string | undefined;
      page?: number | undefined;
      pageSize?: number | undefined;
    }) => {
      if (isDemoAdmin) {
        return listDemoGlobalPayments(ensureDemoAdmin(), query);
      }
      return listGlobalPaymentsFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const getReports = useCallback(
    async (query: { dateFrom?: string | undefined; dateTo?: string | undefined }) => {
      if (isDemoAdmin) {
        return getDemoSuperAdminReports(ensureDemoAdmin(), query);
      }
      return getSuperAdminReportsFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const listAuditLogs = useCallback(
    async (query: {
      action?: string | undefined;
      search?: string | undefined;
      page?: number | undefined;
      pageSize?: number | undefined;
    }) => {
      if (isDemoAdmin) {
        return listDemoAuditLogs(ensureDemoAdmin(), query);
      }
      return listAuditLogsFn({ data: query });
    },
    [ensureDemoAdmin, isDemoAdmin],
  );

  const getSettings = useCallback(async () => {
    if (isDemoAdmin) {
      const db = ensureDemoAdmin();
      const admin = getDemoSuperAdminProfile(db);
      return {
        profile: {
          ...admin,
          role: "super_admin" as const,
          account_status: "active" as const,
          last_login_at: new Date().toISOString(),
        },
        settings: getDemoSuperAdminSettings(db),
      };
    }
    return getSuperAdminSettingsFn();
  }, [ensureDemoAdmin, isDemoAdmin]);

  const saveSettings = useCallback(
    async (settings: SuperAdminSettingsPayload) => {
      if (isDemoAdmin) {
        const res = saveDemoSuperAdminSettingsInDb(ensureDemoAdmin(), settings);
        commitDemoDb(res.db);
        return res.settings;
      }
      return saveSuperAdminSettingsFn({ data: settings });
    },
    [commitDemoDb, ensureDemoAdmin, isDemoAdmin],
  );

  const updateProfile = useCallback(
    async (input: { display_name: string; mobile: string; address?: string | undefined }) => {
      if (isDemoAdmin) {
        const res = updateDemoSuperAdminProfileInDb(ensureDemoAdmin(), input);
        commitDemoDb(res.db);
        return res.profile;
      }
      return updateSuperAdminProfileFn({ data: input });
    },
    [commitDemoDb, ensureDemoAdmin, isDemoAdmin],
  );

  return useMemo(
    () => ({
      isDemoAdmin,
      getDashboard,
      listUsers,
      getUserDetail,
      updateUser,
      setUserStatus,
      listGlobalAuctions,
      getGlobalAuctionDetail,
      listGlobalTransactions,
      getGlobalTransactionDetail,
      listGlobalPayments,
      getReports,
      listAuditLogs,
      getSettings,
      saveSettings,
      updateProfile,
    }),
    [
      getDashboard,
      getGlobalAuctionDetail,
      getGlobalTransactionDetail,
      getReports,
      getSettings,
      getUserDetail,
      isDemoAdmin,
      listAuditLogs,
      listGlobalAuctions,
      listGlobalPayments,
      listGlobalTransactions,
      listUsers,
      saveSettings,
      setUserStatus,
      updateProfile,
      updateUser,
    ],
  );
}
