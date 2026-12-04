import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  addCloudTransactionBuyerFallback,
  cancelCloudAuction,
  confirmCloudAuction,
  createCloudAuction,
  createCloudTransaction,
  deleteCloudFisherman,
  fetchCloudWorkspace,
  placeCloudBid,
  publishCloudAuction,
  recordCloudPayment,
  signInCloud,
  signOutCloud,
  signUpCloud,
  updateCloudProfile,
  upsertCloudFisherman,
  type CloudWorkspaceData,
} from "@/lib/fishreo-cloud";
import {
  addDemoTransactionBuyerInDb,
  cancelDemoAuctionInDb,
  confirmDemoAuctionInDb,
  createDemoAuctionInDb,
  createDemoTransactionInDb,
  decideDemoAuctionWeightInDb,
  deleteDemoFishermanInDb,
  getAuctionBidsForUser,
  getBuyerDirectory,
  getSavedDemoUserId,
  getTransactionBuyerSummaries,
  getTransactionSummaries,
  getVisibleAuctionPayments,
  getVisibleAuctionsForUser,
  getVisiblePayments,
  loadDemoDatabase,
  placeDemoBidInDb,
  publishDemoAuctionInDb,
  recordDemoAuctionPaymentInDb,
  recordDemoPaymentInDb,
  registerDemoAccountInDb,
  resetDemoDatabase,
  saveDemoDatabase,
  setSavedDemoUserId,
  submitDemoAuctionWeightInDb,
  updateDemoProfileInDb,
  upsertDemoFishermanInDb,
} from "@/lib/fishreo-demo-engine";
import { DEMO_SUPER_ADMIN_PROFILE } from "@/lib/fishreo-sample-data";
import {
  appendDemoAuditLog,
  getDemoSuperAdminProfile,
  getDemoSuperAdminSettings,
} from "@/lib/super-admin-demo-engine";
import type {
  AddTransactionBuyerInput,
  AuctionBidRecord,
  AuctionPaymentRecord,
  AuctionRecord,
  AuthMode,
  BuyerDirectoryEntry,
  CreateAuctionInput,
  CreateTransactionInput,
  DemoDatabaseState,
  DemoImpersonationSessionRow,
  FishermanRecord,
  FishReoProfile,
  PaymentRecord,
  RecordAuctionPaymentInput,
  RecordPaymentInput,
  RegisterAccountInput,
  TransactionBuyerSummary,
  TransactionSummary,
  UpdateProfileInput,
  UpsertFishermanInput,
} from "@/lib/fishreo-types";
import type { ExtendedAccountRole, ImpersonationState } from "@/lib/super-admin-types";
import {
  addTransactionBuyerFn,
  decideAuctionWeightFn,
  getAuctionExtensionsFn,
  recordAuctionPaymentFn,
  submitAuctionWeightFn,
} from "@/functions/auction-settlement.functions";
import {
  getImpersonatedWorkspaceFn,
  getSessionContextFn,
  resolveAdminLoginEmailFn,
  returnToSuperAdminFn,
  runImpersonatedMutationFn,
  startImpersonationFn,
} from "@/functions/super-admin.functions";

interface FishReoContextValue {
  isHydrated: boolean;
  isLoading: boolean;
  authMode: AuthMode | null;
  cloudRole: ExtendedAccountRole | null;
  impersonation: ImpersonationState | null;
  currentUser: FishReoProfile | null;
  demoAccounts: FishReoProfile[];
  demoDb: DemoDatabaseState | null;
  commitDemoDb: (nextDb: DemoDatabaseState) => void;
  auctions: AuctionRecord[];
  bids: AuctionBidRecord[];
  fishermen: FishermanRecord[];
  buyerDirectory: BuyerDirectoryEntry[];
  transactionSummaries: TransactionSummary[];
  transactionBuyerSummaries: TransactionBuyerSummary[];
  payments: PaymentRecord[];
  auctionPayments: AuctionPaymentRecord[];
  loginDemo: (userId: string) => void;
  loginDemoSuperAdmin: () => void;
  signInWithPassword: (email: string, password: string, mode: AuthMode) => Promise<void>;
  signInSuperAdmin: (identifier: string, password: string) => Promise<void>;
  beginImpersonation: (targetUserId: string) => Promise<void>;
  returnToSuperAdmin: () => Promise<void>;
  registerAccount: (
    input: RegisterAccountInput,
    mode: AuthMode,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetSampleData: () => void;
  refreshWorkspace: () => Promise<void>;
  createAuction: (input: CreateAuctionInput) => Promise<string>;
  publishAuction: (auctionId: string) => Promise<void>;
  placeBid: (auctionId: string, amount: number) => Promise<void>;
  confirmAuction: (auctionId: string) => Promise<void>;
  submitAuctionWeight: (auctionId: string, weighedKg: number, note?: string) => Promise<void>;
  decideAuctionWeight: (
    auctionId: string,
    decision: "accept" | "reject",
    note?: string,
  ) => Promise<void>;
  cancelAuction: (auctionId: string) => Promise<void>;
  createTransaction: (input: CreateTransactionInput) => Promise<string>;
  addTransactionBuyer: (input: AddTransactionBuyerInput) => Promise<string>;
  recordPayment: (input: RecordPaymentInput) => Promise<string>;
  recordAuctionPayment: (input: RecordAuctionPaymentInput) => Promise<string>;
  upsertFisherman: (input: UpsertFishermanInput) => Promise<void>;
  deleteFisherman: (fishermanId: string) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
}

const FishReoContext = createContext<FishReoContextValue | null>(null);

export function FishReoProvider({ children }: { children: React.ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [cloudRole, setCloudRole] = useState<ExtendedAccountRole | null>(null);
  const [impersonation, setImpersonation] = useState<ImpersonationState | null>(null);
  const [demoDb, setDemoDb] = useState<DemoDatabaseState | null>(null);
  const [demoUserId, setDemoUserId] = useState<string | null>(null);

  const [cloudProfile, setCloudProfile] = useState<FishReoProfile | null>(null);
  const [cloudAuctions, setCloudAuctions] = useState<AuctionRecord[]>([]);
  const [cloudBids, setCloudBids] = useState<AuctionBidRecord[]>([]);
  const [cloudFishermen, setCloudFishermen] = useState<FishermanRecord[]>([]);
  const [cloudBuyerDirectory, setCloudBuyerDirectory] = useState<BuyerDirectoryEntry[]>([]);
  const [cloudTxSummaries, setCloudTxSummaries] = useState<TransactionSummary[]>([]);
  const [cloudTxBuyerSummaries, setCloudTxBuyerSummaries] = useState<TransactionBuyerSummary[]>([]);
  const [cloudPayments, setCloudPayments] = useState<PaymentRecord[]>([]);
  const [cloudAuctionPayments, setCloudAuctionPayments] = useState<AuctionPaymentRecord[]>([]);

  const applyCloudWorkspace = useCallback((workspace: CloudWorkspaceData) => {
    setCloudProfile(workspace.profile);
    setCloudAuctions(workspace.auctions);
    setCloudBids(workspace.bids);
    setCloudFishermen(workspace.fishermen);
    setCloudBuyerDirectory(workspace.buyerDirectory);
    setCloudTxSummaries(workspace.transactionSummaries);
    setCloudTxBuyerSummaries(workspace.transactionBuyerSummaries);
    setCloudPayments(workspace.payments);
    setCloudAuctionPayments([]);

    const completedIds = workspace.auctions
      .filter((a) => a.status === "completed" && a.winner_user_id)
      .map((a) => a.id);
    if (completedIds.length > 0) {
      void getAuctionExtensionsFn({ data: { auctionIds: completedIds } })
        .then((extMap) => {
          const allPays: AuctionPaymentRecord[] = [];
          setCloudAuctions((prev) =>
            prev.map((a) => {
              const ext = extMap[a.id];
              if (!ext) return a;
              if (ext.payments) {
                allPays.push(...ext.payments);
              }
              return {
                ...a,
                winning_rate_per_kg: ext.winning_rate_per_kg ?? a.winning_price,
                proposed_weight_kg: ext.proposed_weight_kg ?? null,
                actual_weight_kg: ext.actual_weight_kg ?? null,
                weight_status:
                  ext.weight_status ?? (a.winner_user_id ? "awaiting_buyer" : "not_started"),
                weight_note: ext.weight_note ?? null,
                weight_submitted_at: ext.weight_submitted_at ?? null,
                weight_accepted_at: ext.weight_accepted_at ?? null,
                final_total_price: ext.final_total_price ?? null,
              };
            }),
          );
          setCloudAuctionPayments(
            allPays.sort(
              (x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime(),
            ),
          );
        })
        .catch(() => {});
    }
  }, []);

  const clearCloudState = useCallback(() => {
    setCloudRole(null);
    setImpersonation(null);
    setCloudProfile(null);
    setCloudAuctions([]);
    setCloudBids([]);
    setCloudFishermen([]);
    setCloudBuyerDirectory([]);
    setCloudTxSummaries([]);
    setCloudTxBuyerSummaries([]);
    setCloudPayments([]);
    setCloudAuctionPayments([]);
  }, []);

  const commitDemoDb = useCallback((nextDb: DemoDatabaseState) => {
    saveDemoDatabase(nextDb);
    setDemoDb(nextDb);
  }, []);

  const hydrateCloudWorkspace = useCallback(
    async (userId: string, recordLogin: boolean = false) => {
      setIsLoading(true);
      try {
        let sessionCtx;
        try {
          sessionCtx = await getSessionContextFn({ data: { recordLogin } });
        } catch {
          // Fallback to direct user workspace fetch if server function context fails for regular boat/buyer
          const workspace = await fetchCloudWorkspace(userId);
          applyCloudWorkspace(workspace);
          setCloudRole(workspace.profile.role);
          setImpersonation(null);
          setAuthMode("cloud");
          return;
        }

        if (sessionCtx.impersonationExpired) {
          toast.warning("Impersonation session expired. Restored Super Admin session.");
        }

        if (sessionCtx.impersonation) {
          const impData = await getImpersonatedWorkspaceFn();
          applyCloudWorkspace(impData.workspace);
          setImpersonation(impData.impersonation);
          setCloudRole(impData.impersonation.targetRole);
          setAuthMode("cloud");
          return;
        }

        if (sessionCtx.accountStatus === "inactive") {
          await signOutCloud();
          clearCloudState();
          setAuthMode(null);
          throw new Error("Your account has been deactivated. Contact a Super Admin.");
        }

        if (sessionCtx.role === "super_admin") {
          clearCloudState();
          setCloudRole("super_admin");
          setAuthMode("cloud");
          return;
        }

        const workspace = await fetchCloudWorkspace(userId);
        applyCloudWorkspace(workspace);
        setCloudRole(workspace.profile.role);
        setImpersonation(null);
        setAuthMode("cloud");
      } finally {
        setIsLoading(false);
      }
    },
    [applyCloudWorkspace, clearCloudState],
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const db = loadDemoDatabase();
      if (!active) return;
      setDemoDb(db);

      const savedDemoId = getSavedDemoUserId();
      if (savedDemoId === DEMO_SUPER_ADMIN_PROFILE.user_id) {
        setDemoUserId(savedDemoId);
        setCloudRole("super_admin");
        setImpersonation(null);
        setAuthMode("demo");
        setIsHydrated(true);
        return;
      }
      const savedProfile = savedDemoId
        ? db.profiles.find((p) => p.user_id === savedDemoId && p.account_status !== "inactive")
        : undefined;
      if (savedProfile) {
        setDemoUserId(savedProfile.user_id);
        setCloudRole(savedProfile.role);
        setImpersonation(null);
        setAuthMode("demo");
        setIsHydrated(true);
        return;
      }
      if (savedDemoId) {
        setSavedDemoUserId(null);
      }

      try {
        const { data } = await supabase.auth.getSession();
        if (active && data.session?.user) {
          await hydrateCloudWorkspace(data.session.user.id, false);
        }
      } catch {
        // Offline or Supabase unconfigured; stay ready for Demo Mode login
      } finally {
        if (active) setIsHydrated(true);
      }
    }

    void bootstrap();

    let unsubscribeAuth: (() => void) | undefined;
    try {
      const { data: authSubscription } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
          clearCloudState();
          if (!getSavedDemoUserId()) {
            setAuthMode(null);
          }
        } else if (event === "SIGNED_IN" && session?.user && !getSavedDemoUserId()) {
          void hydrateCloudWorkspace(session.user.id, false).catch(() => {});
        }
      });
      unsubscribeAuth = () => authSubscription.subscription.unsubscribe();
    } catch {
      // Offline or Supabase unconfigured; Demo Mode remains available
    }

    return () => {
      active = false;
      unsubscribeAuth?.();
    };
  }, [clearCloudState, hydrateCloudWorkspace]);

  // Realtime auction & bid updates when connected to Lovable Cloud (non-impersonated boat/buyer)
  useEffect(() => {
    if (authMode !== "cloud" || !cloudProfile || impersonation) return;

    const channel = supabase
      .channel(`fishreo-live-${cloudProfile.user_id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "auctions" }, () => {
        void hydrateCloudWorkspace(cloudProfile.user_id, false).catch(() => {});
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "auction_bids" }, () => {
        void hydrateCloudWorkspace(cloudProfile.user_id, false).catch(() => {});
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [authMode, cloudProfile, hydrateCloudWorkspace, impersonation]);

  const currentUser = useMemo<FishReoProfile | null>(() => {
    if (authMode === "cloud") return cloudProfile;
    if (authMode === "demo" && demoDb && demoUserId) {
      return demoDb.profiles.find((p) => p.user_id === demoUserId) ?? null;
    }
    return null;
  }, [authMode, cloudProfile, demoDb, demoUserId]);

  const demoAccounts = useMemo(
    () => (demoDb?.profiles ?? []).filter((p) => p.account_status !== "inactive"),
    [demoDb],
  );

  const auctions = useMemo<AuctionRecord[]>(() => {
    if (authMode === "cloud") return cloudAuctions;
    if (authMode === "demo" && demoDb && currentUser) {
      return getVisibleAuctionsForUser(demoDb, currentUser.user_id);
    }
    return [];
  }, [authMode, cloudAuctions, demoDb, currentUser]);

  const bids = useMemo<AuctionBidRecord[]>(() => {
    if (authMode === "cloud") return cloudBids;
    if (authMode === "demo" && demoDb && currentUser) {
      return getAuctionBidsForUser(demoDb, currentUser.user_id, currentUser.role);
    }
    return [];
  }, [authMode, cloudBids, demoDb, currentUser]);

  const fishermen = useMemo<FishermanRecord[]>(() => {
    if (authMode === "cloud") return cloudFishermen;
    if (authMode === "demo" && demoDb && currentUser) {
      return demoDb.fishermen
        .filter((f) => f.owner_user_id === currentUser.user_id)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }
    return [];
  }, [authMode, cloudFishermen, demoDb, currentUser]);

  const buyerDirectory = useMemo<BuyerDirectoryEntry[]>(() => {
    if (authMode === "cloud") return cloudBuyerDirectory;
    if (authMode === "demo" && demoDb) {
      return getBuyerDirectory(demoDb);
    }
    return [];
  }, [authMode, cloudBuyerDirectory, demoDb]);

  const transactionSummaries = useMemo<TransactionSummary[]>(() => {
    if (authMode === "cloud") return cloudTxSummaries;
    if (authMode === "demo" && demoDb && currentUser) {
      return getTransactionSummaries(demoDb, currentUser.user_id);
    }
    return [];
  }, [authMode, cloudTxSummaries, demoDb, currentUser]);

  const transactionBuyerSummaries = useMemo<TransactionBuyerSummary[]>(() => {
    if (authMode === "cloud") return cloudTxBuyerSummaries;
    if (authMode === "demo" && demoDb && currentUser) {
      return getTransactionBuyerSummaries(demoDb, currentUser.user_id);
    }
    return [];
  }, [authMode, cloudTxBuyerSummaries, demoDb, currentUser]);

  const payments = useMemo<PaymentRecord[]>(() => {
    if (authMode === "cloud") return cloudPayments;
    if (authMode === "demo" && demoDb && currentUser) {
      return getVisiblePayments(demoDb, currentUser.user_id);
    }
    return [];
  }, [authMode, cloudPayments, demoDb, currentUser]);

  const auctionPayments = useMemo<AuctionPaymentRecord[]>(() => {
    if (authMode === "cloud") return cloudAuctionPayments;
    if (authMode === "demo" && demoDb && currentUser) {
      return getVisibleAuctionPayments(demoDb, currentUser.user_id);
    }
    return [];
  }, [authMode, cloudAuctionPayments, demoDb, currentUser]);

  const loginDemo = useCallback(
    (userId: string) => {
      const db = demoDb ?? loadDemoDatabase();
      const target = db.profiles.find((p) => p.user_id === userId);
      if (!target) {
        throw new Error("Demo account not found");
      }
      if (target.account_status === "inactive") {
        throw new Error("This account has been deactivated. Contact a Super Admin.");
      }
      const nowIso = new Date().toISOString();
      const nextDb: DemoDatabaseState = {
        ...db,
        profiles: db.profiles.map((p) =>
          p.user_id === target.user_id ? { ...p, last_login_at: nowIso } : p,
        ),
      };
      clearCloudState();
      commitDemoDb(nextDb);
      setDemoUserId(target.user_id);
      setSavedDemoUserId(target.user_id);
      setCloudRole(target.role);
      setImpersonation(null);
      setAuthMode("demo");
    },
    [clearCloudState, commitDemoDb, demoDb],
  );

  const loginDemoSuperAdmin = useCallback(() => {
    const db = demoDb ?? loadDemoDatabase();
    const adminProfile = getDemoSuperAdminProfile(db);
    const nextDb = appendDemoAuditLog(db, {
      actor_user_id: adminProfile.user_id,
      actor_email: adminProfile.email,
      actor_role: "super_admin",
      action: "super_admin_login",
      target_user_id: adminProfile.user_id,
      target_email: adminProfile.email,
      target_name: adminProfile.display_name,
      metadata: { mode: "demo" },
    });
    clearCloudState();
    commitDemoDb(nextDb);
    setDemoUserId(adminProfile.user_id);
    setSavedDemoUserId(adminProfile.user_id);
    setCloudRole("super_admin");
    setImpersonation(null);
    setAuthMode("demo");
  }, [clearCloudState, commitDemoDb, demoDb]);

  const signInWithPassword = useCallback(
    async (email: string, password: string, mode: AuthMode) => {
      const normalized = email.trim().toLowerCase();
      if (mode === "demo" || normalized.endsWith("@fishreo.demo")) {
        const db = demoDb ?? loadDemoDatabase();
        const found = db.profiles.find((p) => p.email.toLowerCase() === normalized);
        if (!found) {
          throw new Error(
            "No demo account matches that email. Pick a demo role button below or register a new account.",
          );
        }
        if (found.account_status === "inactive") {
          throw new Error("Your account has been deactivated. Contact a Super Admin.");
        }
        if (password.length < 6) {
          throw new Error("Password must be at least 6 characters");
        }
        const nowIso = new Date().toISOString();
        const nextDb: DemoDatabaseState = {
          ...db,
          profiles: db.profiles.map((p) =>
            p.user_id === found.user_id ? { ...p, last_login_at: nowIso } : p,
          ),
        };
        clearCloudState();
        commitDemoDb(nextDb);
        setDemoUserId(found.user_id);
        setSavedDemoUserId(found.user_id);
        setCloudRole(found.role);
        setImpersonation(null);
        setAuthMode("demo");
        return;
      }

      setIsLoading(true);
      try {
        setSavedDemoUserId(null);
        setDemoUserId(null);
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error || !data.user) {
          throw new Error(error?.message ?? "Unable to sign in with these credentials");
        }
        await hydrateCloudWorkspace(data.user.id, true);
      } finally {
        setIsLoading(false);
      }
    },
    [clearCloudState, commitDemoDb, demoDb, hydrateCloudWorkspace],
  );

  const signInSuperAdmin = useCallback(
    async (identifier: string, password: string) => {
      const trimmed = identifier.trim();
      const lower = trimmed.toLowerCase();
      const db = demoDb ?? loadDemoDatabase();
      const demoAdmin = getDemoSuperAdminProfile(db);
      const isDemoIdentifier =
        lower === demoAdmin.email.toLowerCase() ||
        lower === demoAdmin.username.toLowerCase() ||
        lower === "superadmin" ||
        lower === "admin@fishreo.demo";

      if (isDemoIdentifier) {
        if (password !== "demo123") {
          throw new Error("Invalid Demo Super Admin password (use demo123).");
        }
        loginDemoSuperAdmin();
        return;
      }

      setIsLoading(true);
      try {
        setSavedDemoUserId(null);
        setDemoUserId(null);
        clearCloudState();

        const email = trimmed.includes("@")
          ? trimmed.toLowerCase()
          : (await resolveAdminLoginEmailFn({ data: { identifier: trimmed } })).email;

        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error || !data.user) {
          throw new Error(error?.message ?? "Invalid Super Admin credentials");
        }

        const sessionCtx = await getSessionContextFn({ data: { recordLogin: true } });
        if (sessionCtx.role !== "super_admin") {
          await signOutCloud();
          clearCloudState();
          setAuthMode(null);
          throw new Error("Access denied: Only authorized Super Admin accounts can sign in here.");
        }
        if (sessionCtx.accountStatus === "inactive") {
          await signOutCloud();
          clearCloudState();
          setAuthMode(null);
          throw new Error("This Super Admin account is deactivated.");
        }

        setCloudRole("super_admin");
        setImpersonation(null);
        setAuthMode("cloud");
      } finally {
        setIsLoading(false);
      }
    },
    [clearCloudState, demoDb, loginDemoSuperAdmin],
  );

  const beginImpersonation = useCallback(
    async (targetUserId: string) => {
      if (authMode === "demo") {
        if (cloudRole !== "super_admin" || impersonation) {
          throw new Error("Only an active Super Admin session can start user impersonation.");
        }
        const db = demoDb ?? loadDemoDatabase();
        const target = db.profiles.find((p) => p.user_id === targetUserId);
        if (!target) {
          throw new Error("Target user profile not found");
        }
        const adminProfile = getDemoSuperAdminProfile(db);
        const settings = getDemoSuperAdminSettings(db);
        const startedAt = new Date();
        const expiresAt = new Date(
          startedAt.getTime() + Math.max(5, settings.impersonationTtlMinutes) * 60_000,
        );
        const sessionId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? `imp-${crypto.randomUUID().slice(0, 8)}`
            : `imp-${Math.random().toString(36).slice(2, 10)}`;

        const sessionRow: DemoImpersonationSessionRow = {
          id: sessionId,
          admin_user_id: adminProfile.user_id,
          target_user_id: target.user_id,
          started_at: startedAt.toISOString(),
          expires_at: expiresAt.toISOString(),
          ended_at: null,
          end_reason: null,
        };

        let nextDb: DemoDatabaseState = {
          ...db,
          impersonation_sessions: [sessionRow, ...(db.impersonation_sessions ?? [])],
        };
        nextDb = appendDemoAuditLog(nextDb, {
          actor_user_id: adminProfile.user_id,
          actor_email: adminProfile.email,
          actor_role: "super_admin",
          action: "impersonation_started",
          target_user_id: target.user_id,
          target_email: target.email,
          target_name: target.display_name,
          metadata: {
            session_id: sessionId,
            target_role: target.role,
            mode: "demo",
          },
        });
        commitDemoDb(nextDb);

        const targetAccountLabel =
          target.role === "boat"
            ? (target.boat_name ?? target.display_name)
            : (target.buyer_company_name ?? target.display_name);

        // Keep impersonation strictly in memory (never in localStorage) and keep Super Admin session preserved.
        setSavedDemoUserId(adminProfile.user_id);
        setDemoUserId(target.user_id);
        setImpersonation({
          sessionId,
          adminUserId: adminProfile.user_id,
          adminEmail: adminProfile.email,
          adminName: adminProfile.display_name,
          targetUserId: target.user_id,
          targetRole: target.role,
          targetDisplayName: target.display_name,
          targetAccountLabel,
          startedAt: startedAt.toISOString(),
          expiresAt: expiresAt.toISOString(),
        });
        setCloudRole(target.role);
        setAuthMode("demo");
        return;
      }

      setIsLoading(true);
      try {
        const impState = await startImpersonationFn({ data: { targetUserId } });
        const impData = await getImpersonatedWorkspaceFn();
        applyCloudWorkspace(impData.workspace);
        setImpersonation(impState);
        setCloudRole(impState.targetRole);
        setAuthMode("cloud");
      } finally {
        setIsLoading(false);
      }
    },
    [applyCloudWorkspace, authMode, cloudRole, commitDemoDb, demoDb, impersonation],
  );

  const returnToSuperAdmin = useCallback(async () => {
    if (authMode === "demo") {
      const db = demoDb ?? loadDemoDatabase();
      const adminProfile = getDemoSuperAdminProfile(db);
      const endedAt = new Date().toISOString();
      const activeImp = impersonation;
      let nextDb: DemoDatabaseState = activeImp
        ? {
            ...db,
            impersonation_sessions: (db.impersonation_sessions ?? []).map((s) =>
              s.id === activeImp.sessionId
                ? { ...s, ended_at: endedAt, end_reason: "manual_return" }
                : s,
            ),
          }
        : db;

      if (activeImp) {
        const targetEmail =
          db.profiles.find((p) => p.user_id === activeImp.targetUserId)?.email ?? null;
        nextDb = appendDemoAuditLog(nextDb, {
          actor_user_id: adminProfile.user_id,
          actor_email: adminProfile.email,
          actor_role: "super_admin",
          action: "impersonation_ended",
          target_user_id: activeImp.targetUserId,
          target_email: targetEmail,
          target_name: activeImp.targetDisplayName,
          metadata: { session_id: activeImp.sessionId, reason: "manual_return", mode: "demo" },
        });
      }

      commitDemoDb(nextDb);
      setImpersonation(null);
      setDemoUserId(adminProfile.user_id);
      setSavedDemoUserId(adminProfile.user_id);
      setCloudRole("super_admin");
      setAuthMode("demo");
      return;
    }

    setIsLoading(true);
    try {
      await returnToSuperAdminFn();
      clearCloudState();
      setCloudRole("super_admin");
      setAuthMode("cloud");
    } finally {
      setIsLoading(false);
    }
  }, [authMode, clearCloudState, commitDemoDb, demoDb, impersonation]);

  // Automatically expire Demo Mode impersonation sessions when TTL elapses
  useEffect(() => {
    if (authMode !== "demo" || !impersonation) return;
    const msLeft = new Date(impersonation.expiresAt).getTime() - Date.now();
    const expireNow = () => {
      const db = loadDemoDatabase();
      const adminProfile = getDemoSuperAdminProfile(db);
      const endedAt = new Date().toISOString();
      let nextDb: DemoDatabaseState = {
        ...db,
        impersonation_sessions: (db.impersonation_sessions ?? []).map((s) =>
          s.id === impersonation.sessionId ? { ...s, ended_at: endedAt, end_reason: "expired" } : s,
        ),
      };
      const targetEmail =
        db.profiles.find((p) => p.user_id === impersonation.targetUserId)?.email ?? null;
      nextDb = appendDemoAuditLog(nextDb, {
        actor_user_id: adminProfile.user_id,
        actor_email: adminProfile.email,
        actor_role: "super_admin",
        action: "impersonation_expired",
        target_user_id: impersonation.targetUserId,
        target_email: targetEmail,
        target_name: impersonation.targetDisplayName,
        metadata: { session_id: impersonation.sessionId, mode: "demo" },
      });
      commitDemoDb(nextDb);
      setImpersonation(null);
      setDemoUserId(adminProfile.user_id);
      setSavedDemoUserId(adminProfile.user_id);
      setCloudRole("super_admin");
      toast.warning("Impersonation session expired. Restored Super Admin session.");
    };

    if (msLeft <= 0) {
      expireNow();
      return;
    }
    const timer = setTimeout(expireNow, msLeft);
    return () => clearTimeout(timer);
  }, [authMode, commitDemoDb, impersonation]);

  const registerAccount = useCallback(
    async (input: RegisterAccountInput, mode: AuthMode) => {
      if (mode === "demo") {
        const db = demoDb ?? loadDemoDatabase();
        const { db: nextDb, profile } = registerDemoAccountInDb(db, input);
        clearCloudState();
        commitDemoDb(nextDb);
        setDemoUserId(profile.user_id);
        setSavedDemoUserId(profile.user_id);
        setCloudRole(profile.role);
        setImpersonation(null);
        setAuthMode("demo");
        return { needsEmailConfirmation: false };
      }

      setIsLoading(true);
      try {
        setSavedDemoUserId(null);
        setDemoUserId(null);
        const res = await signUpCloud(input);
        if (res.profile) {
          await hydrateCloudWorkspace(res.profile.user_id, true);
        }
        return { needsEmailConfirmation: res.needsEmailConfirmation };
      } finally {
        setIsLoading(false);
      }
    },
    [clearCloudState, commitDemoDb, demoDb, hydrateCloudWorkspace],
  );

  const signOut = useCallback(async () => {
    setSavedDemoUserId(null);
    setDemoUserId(null);
    if (authMode === "cloud") {
      if (impersonation) {
        try {
          await returnToSuperAdminFn();
        } catch {
          // Ignore cookie cleanup failures during full sign-out
        }
      }
      try {
        await signOutCloud();
      } catch {
        // Ignore network errors on sign out
      }
    }
    clearCloudState();
    setAuthMode(null);
  }, [authMode, clearCloudState, impersonation]);

  const resetSampleData = useCallback(() => {
    const fresh = resetDemoDatabase();
    setDemoDb(fresh);
    if (authMode === "demo") {
      if (demoUserId === DEMO_SUPER_ADMIN_PROFILE.user_id && !impersonation) {
        setSavedDemoUserId(DEMO_SUPER_ADMIN_PROFILE.user_id);
        return;
      }
      if (demoUserId && !fresh.profiles.some((p) => p.user_id === demoUserId)) {
        const fallback = fresh.profiles[0]?.user_id ?? null;
        setDemoUserId(fallback);
        setSavedDemoUserId(fallback);
        if (fallback && fresh.profiles[0]) {
          setCloudRole(fresh.profiles[0].role);
        }
      }
    }
  }, [authMode, demoUserId, impersonation]);

  const refreshWorkspace = useCallback(async () => {
    if (authMode === "cloud" && impersonation) {
      const impData = await getImpersonatedWorkspaceFn();
      applyCloudWorkspace(impData.workspace);
      setImpersonation(impData.impersonation);
      return;
    }
    if (authMode === "cloud" && cloudProfile) {
      await hydrateCloudWorkspace(cloudProfile.user_id, false);
    } else if (authMode === "demo") {
      setDemoDb(loadDemoDatabase());
    }
  }, [applyCloudWorkspace, authMode, cloudProfile, hydrateCloudWorkspace, impersonation]);

  const requireActiveUser = useCallback((): FishReoProfile => {
    if (!currentUser) throw new Error("Sign in to continue");
    return currentUser;
  }, [currentUser]);

  const createAuction = useCallback(
    async (input: CreateAuctionInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        const res = await runImpersonatedMutationFn({ data: { type: "createAuction", input } });
        await refreshWorkspace();
        return res.id ?? "";
      }
      if (authMode === "cloud") {
        const id = await createCloudAuction(input);
        await hydrateCloudWorkspace(user.user_id, false);
        return id;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb, auctionId } = createDemoAuctionInDb(db, user, input);
      setDemoDb(nextDb);
      return auctionId;
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const publishAuction = useCallback(
    async (auctionId: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud") {
        await publishCloudAuction(auctionId);
        await refreshWorkspace();
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(publishDemoAuctionInDb(db, user, auctionId));
    },
    [authMode, demoDb, refreshWorkspace, requireActiveUser],
  );

  const placeBid = useCallback(
    async (auctionId: string, amount: number) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "placeBid", auctionId, amount } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        await placeCloudBid(auctionId, amount);
        await hydrateCloudWorkspace(user.user_id, false);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb } = placeDemoBidInDb(db, user, auctionId, amount);
      setDemoDb(nextDb);
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const confirmAuction = useCallback(
    async (auctionId: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "confirmAuction", auctionId } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        await confirmCloudAuction(auctionId);
        await hydrateCloudWorkspace(user.user_id, false);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(confirmDemoAuctionInDb(db, user, auctionId));
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const cancelAuction = useCallback(
    async (auctionId: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "cancelAuction", auctionId } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        await cancelCloudAuction(auctionId);
        await hydrateCloudWorkspace(user.user_id, false);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(cancelDemoAuctionInDb(db, user, auctionId));
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const createTransaction = useCallback(
    async (input: CreateTransactionInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        const res = await runImpersonatedMutationFn({ data: { type: "createTransaction", input } });
        await refreshWorkspace();
        return res.id ?? "";
      }
      if (authMode === "cloud") {
        const id = await createCloudTransaction(input);
        await hydrateCloudWorkspace(user.user_id, false);
        return id;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb, transactionId } = createDemoTransactionInDb(db, user, input);
      setDemoDb(nextDb);
      return transactionId;
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const addTransactionBuyer = useCallback(
    async (input: AddTransactionBuyerInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud") {
        let transactionBuyerId = "";
        try {
          const res = await addTransactionBuyerFn({ data: input });
          transactionBuyerId = res.transactionBuyerId;
        } catch (err) {
          if (
            !impersonation &&
            err instanceof Error &&
            err.message.includes("CLOUD_SERVICE_KEY_UNAVAILABLE")
          ) {
            transactionBuyerId = await addCloudTransactionBuyerFallback(input);
          } else {
            throw err;
          }
        }
        await refreshWorkspace();
        return transactionBuyerId;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb, transactionBuyerId } = addDemoTransactionBuyerInDb(db, user, input);
      setDemoDb(nextDb);
      return transactionBuyerId;
    },
    [authMode, demoDb, impersonation, refreshWorkspace, requireActiveUser],
  );

  const recordPayment = useCallback(
    async (input: RecordPaymentInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        const res = await runImpersonatedMutationFn({ data: { type: "recordPayment", input } });
        await refreshWorkspace();
        return res.id ?? "";
      }
      if (authMode === "cloud") {
        const id = await recordCloudPayment(input);
        await hydrateCloudWorkspace(user.user_id, false);
        return id;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb, paymentId } = recordDemoPaymentInDb(db, user, input);
      setDemoDb(nextDb);
      return paymentId;
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const submitAuctionWeight = useCallback(
    async (auctionId: string, weighedKg: number, note?: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud") {
        await submitAuctionWeightFn({ data: { auctionId, weighedKg, note } });
        await refreshWorkspace();
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(submitDemoAuctionWeightInDb(db, user, auctionId, weighedKg, note));
    },
    [authMode, demoDb, refreshWorkspace, requireActiveUser],
  );

  const decideAuctionWeight = useCallback(
    async (auctionId: string, decision: "accept" | "reject", note?: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud") {
        await decideAuctionWeightFn({ data: { auctionId, decision, note } });
        await refreshWorkspace();
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(decideDemoAuctionWeightInDb(db, user, auctionId, decision, note));
    },
    [authMode, demoDb, refreshWorkspace, requireActiveUser],
  );

  const recordAuctionPayment = useCallback(
    async (input: RecordAuctionPaymentInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud") {
        const res = await recordAuctionPaymentFn({
          data: {
            auctionId: input.auction_id,
            amount: input.amount,
            paymentMode: input.payment_mode,
            referenceNumber: input.reference_number,
            notes: input.notes,
          },
        });
        await refreshWorkspace();
        return res.paymentId;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb, paymentId } = recordDemoAuctionPaymentInDb(db, user, input);
      setDemoDb(nextDb);
      return paymentId;
    },
    [authMode, demoDb, refreshWorkspace, requireActiveUser],
  );

  const upsertFisherman = useCallback(
    async (input: UpsertFishermanInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "upsertFisherman", input } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        await upsertCloudFisherman(user.user_id, input);
        await hydrateCloudWorkspace(user.user_id, false);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(upsertDemoFishermanInDb(db, user, input));
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const deleteFisherman = useCallback(
    async (fishermanId: string) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "deleteFisherman", fishermanId } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        await deleteCloudFisherman(user.user_id, fishermanId);
        await hydrateCloudWorkspace(user.user_id, false);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      setDemoDb(deleteDemoFishermanInDb(db, user, fishermanId));
    },
    [authMode, demoDb, hydrateCloudWorkspace, impersonation, refreshWorkspace, requireActiveUser],
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      const user = requireActiveUser();
      if (authMode === "cloud" && impersonation) {
        await runImpersonatedMutationFn({ data: { type: "updateProfile", input } });
        await refreshWorkspace();
        return;
      }
      if (authMode === "cloud") {
        const updated = await updateCloudProfile(user, input);
        setCloudProfile(updated);
        return;
      }
      const db = demoDb ?? loadDemoDatabase();
      const { db: nextDb } = updateDemoProfileInDb(db, user, input);
      setDemoDb(nextDb);
    },
    [authMode, demoDb, impersonation, refreshWorkspace, requireActiveUser],
  );

  // Keep signInCloud reference tree-shaken cleanly if unused directly
  void signInCloud;

  const value: FishReoContextValue = {
    isHydrated,
    isLoading,
    authMode,
    cloudRole,
    impersonation,
    currentUser,
    demoAccounts,
    demoDb,
    commitDemoDb,
    auctions,
    bids,
    fishermen,
    buyerDirectory,
    transactionSummaries,
    transactionBuyerSummaries,
    payments,
    auctionPayments,
    loginDemo,
    loginDemoSuperAdmin,
    signInWithPassword,
    signInSuperAdmin,
    beginImpersonation,
    returnToSuperAdmin,
    registerAccount,
    signOut,
    resetSampleData,
    refreshWorkspace,
    createAuction,
    publishAuction,
    placeBid,
    confirmAuction,
    submitAuctionWeight,
    decideAuctionWeight,
    cancelAuction,
    createTransaction,
    addTransactionBuyer,
    recordPayment,
    recordAuctionPayment,
    upsertFisherman,
    deleteFisherman,
    updateProfile,
  };

  return <FishReoContext.Provider value={value}>{children}</FishReoContext.Provider>;
}

export function useFishReo(): FishReoContextValue {
  const ctx = useContext(FishReoContext);
  if (!ctx) {
    throw new Error("useFishReo must be used inside FishReoProvider");
  }
  return ctx;
}
