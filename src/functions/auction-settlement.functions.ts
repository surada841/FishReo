import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AddTransactionBuyerInput, PaymentMode } from "@/lib/fishreo-types";

export const getAuctionExtensionsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { auctionIds: string[] }) => data)
  .handler(async ({ data }) => {
    const { getCloudAuctionExtensions } = await import("@/lib/auction-settlement.server");
    return getCloudAuctionExtensions(data.auctionIds);
  });

export const submitAuctionWeightFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { auctionId: string; weighedKg: number; note?: string | undefined }) => data)
  .handler(async ({ context, data }) => {
    const { submitCloudAuctionWeight } = await import("@/lib/auction-settlement.server");
    return submitCloudAuctionWeight(context.userId, data);
  });

export const decideAuctionWeightFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (data: { auctionId: string; decision: "accept" | "reject"; note?: string | undefined }) => data,
  )
  .handler(async ({ context, data }) => {
    const { decideCloudAuctionWeight } = await import("@/lib/auction-settlement.server");
    return decideCloudAuctionWeight(context.userId, data);
  });

export const recordAuctionPaymentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (data: {
      auctionId: string;
      amount: number;
      paymentMode: PaymentMode;
      referenceNumber?: string | undefined;
      notes?: string | undefined;
    }) => data,
  )
  .handler(async ({ context, data }) => {
    const { recordCloudAuctionPayment } = await import("@/lib/auction-settlement.server");
    return recordCloudAuctionPayment(context.userId, data);
  });

export const addTransactionBuyerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: AddTransactionBuyerInput) => data)
  .handler(async ({ context, data }) => {
    const { addCloudTransactionBuyer } = await import("@/lib/auction-settlement.server");
    return addCloudTransactionBuyer(context.userId, data);
  });
