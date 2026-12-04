import {
  formatCurrency,
  formatKg,
  formatPaymentMode,
  formatPaymentStatus,
  getAuctionPricingSummary,
  type AuctionBidRecord,
  type AuctionPaymentRecord,
  type AuctionRecord,
  type PaymentRecord,
  type TransactionBuyerSummary,
  type TransactionSummary,
} from "./fishreo-types";
import {
  buildAuctionSettlementReceiptNumber,
  buildDirectSaleReceiptNumber,
  buildPaymentReceiptNumber,
  type PrintableReceiptData,
} from "./receipt-utils";

export function buildAuctionSettlementReceipt(
  auction: AuctionRecord,
  auctionPayments: AuctionPaymentRecord[],
  bids?: AuctionBidRecord[],
): PrintableReceiptData {
  const pricing = getAuctionPricingSummary(auction, bids);
  const matchingPayments = auctionPayments.filter((p) => p.auction_id === auction.id);
  const paidAmount = Number(matchingPayments.reduce((sum, p) => sum + p.amount, 0).toFixed(2));
  const totalAmount = pricing.displayTotal;
  const balanceDue = Number(Math.max(totalAmount - paidAmount, 0).toFixed(2));
  const varianceKg =
    pricing.actualKg !== null ? Number((pricing.actualKg - pricing.expectedKg).toFixed(2)) : null;

  const lineItems = [
    {
      description: `${auction.fish_name} (${auction.auction_name ?? "Auction Lot"})`,
      quantity:
        pricing.actualKg !== null
          ? `${formatKg(pricing.actualKg)} (Real Weighed)`
          : `${formatKg(pricing.expectedKg)} (Expected)`,
      rate: `${formatCurrency(pricing.ratePerKg)}/kg`,
      amount: formatCurrency(totalAmount),
    },
    ...matchingPayments.map((p) => ({
      description: `Payment via ${formatPaymentMode(p.payment_mode)}${
        p.reference_number ? ` · ${p.reference_number}` : ""
      }`,
      quantity: undefined,
      rate: undefined,
      amount: `-${formatCurrency(p.amount)}`,
    })),
  ];

  return {
    receiptNumber: buildAuctionSettlementReceiptNumber(auction.id),
    title: "Auction Lot Settlement Receipt",
    subtitle: `${auction.fish_name} · ${auction.boat_name}`,
    issuedAt: auction.weight_accepted_at ?? auction.ends_at ?? auction.created_at,
    statusLabel: pricing.isFinalized
      ? balanceDue <= 0
        ? "Settled in Full"
        : paidAmount > 0
          ? "Real Weight Finalized · Partial Paid"
          : "Real Weight Finalized · Payment Pending"
      : pricing.weightStatus === "pending_boat_approval"
        ? "Weighment Pending Boat Approval"
        : "Provisional Estimate (Awaiting Weighment)",
    sellerLabel: auction.boat_name,
    sellerDetails: `Owner: ${auction.owner_name}`,
    buyerLabel: auction.winner_name ?? "Winning Buyer",
    buyerDetails: auction.auction_name ?? undefined,
    highlights: [
      { label: "Expected Weight", value: formatKg(pricing.expectedKg) },
      {
        label: "Real Accepted Weight",
        value:
          pricing.actualKg !== null
            ? `${formatKg(pricing.actualKg)}${
                varianceKg !== null && varianceKg !== 0
                  ? ` (${varianceKg > 0 ? "+" : ""}${varianceKg} kg)`
                  : ""
              }`
            : pricing.proposedKg !== null
              ? `${formatKg(pricing.proposedKg)} (Pending)`
              : "Awaiting Weighment",
      },
      { label: "Winning Rate / kg", value: `${formatCurrency(pricing.ratePerKg)}/kg` },
      {
        label: pricing.isFinalized ? "Final Auction Price" : "Estimated Lot Value",
        value: formatCurrency(totalAmount),
      },
    ],
    lineItems,
    totalAmount,
    paidAmount,
    balanceDue,
    notes: auction.weight_note ?? auction.description ?? undefined,
  };
}

export function buildAuctionPaymentReceipt(
  payment: AuctionPaymentRecord,
  auction: AuctionRecord,
  allAuctionPayments: AuctionPaymentRecord[],
): PrintableReceiptData {
  const pricing = getAuctionPricingSummary(auction);
  const lotPayments = allAuctionPayments.filter((p) => p.auction_id === auction.id);
  const paidAmount = Number(lotPayments.reduce((sum, p) => sum + p.amount, 0).toFixed(2));
  const totalAmount = pricing.displayTotal;
  const balanceDue = Number(Math.max(totalAmount - paidAmount, 0).toFixed(2));

  return {
    receiptNumber: buildPaymentReceiptNumber(payment.id),
    title: "Auction Payment Receipt",
    subtitle: `${auction.fish_name} · ${formatPaymentMode(payment.payment_mode)}`,
    issuedAt: payment.created_at,
    statusLabel: balanceDue <= 0 ? "Fully Paid" : "Partial Settlement",
    sellerLabel: auction.boat_name,
    sellerDetails: `Owner: ${auction.owner_name}`,
    buyerLabel: auction.winner_name ?? "Winning Buyer",
    buyerDetails: payment.reference_number ? `Ref: ${payment.reference_number}` : undefined,
    highlights: [
      { label: "Lot Weight (Real)", value: formatKg(pricing.effectiveKg) },
      { label: "Winning Rate / kg", value: `${formatCurrency(pricing.ratePerKg)}/kg` },
      { label: "Payment Mode", value: formatPaymentMode(payment.payment_mode) },
      { label: "Receipt Amount", value: formatCurrency(payment.amount) },
    ],
    lineItems: [
      {
        description: `${auction.fish_name} Auction Settlement (${
          auction.auction_name ?? auction.id
        })`,
        quantity: formatKg(pricing.effectiveKg),
        rate: `${formatCurrency(pricing.ratePerKg)}/kg`,
        amount: formatCurrency(totalAmount),
      },
      {
        description: `This Payment Receipt (${formatPaymentMode(payment.payment_mode)}${
          payment.reference_number ? ` · ${payment.reference_number}` : ""
        })`,
        quantity: undefined,
        rate: undefined,
        amount: formatCurrency(payment.amount),
      },
    ],
    totalAmount,
    paidAmount,
    balanceDue,
    notes: payment.notes ?? undefined,
  };
}

export function buildDirectSalePaymentReceipt(
  payment: PaymentRecord,
  allocation: TransactionBuyerSummary,
): PrintableReceiptData {
  return {
    receiptNumber: buildPaymentReceiptNumber(payment.id),
    title: "Payment Settlement Receipt",
    subtitle: `${allocation.transaction_name} · ${allocation.fish_name}`,
    issuedAt: payment.created_at,
    statusLabel: formatPaymentStatus(allocation.payment_status),
    sellerLabel: allocation.owner_boat_name,
    sellerDetails: allocation.transaction_name,
    buyerLabel: allocation.buyer_company_name,
    buyerDetails: `${allocation.buyer_name} · ${allocation.mobile}`,
    highlights: [
      { label: "Allocated Weight", value: formatKg(allocation.purchased_kg) },
      { label: "Agreed Rate / kg", value: `${formatCurrency(allocation.price_per_kg)}/kg` },
      { label: "Payment Mode", value: formatPaymentMode(payment.payment_mode) },
      { label: "This Payment", value: formatCurrency(payment.amount) },
    ],
    lineItems: [
      {
        description: `${allocation.fish_name} (${allocation.transaction_name})`,
        quantity: formatKg(allocation.purchased_kg),
        rate: `${formatCurrency(allocation.price_per_kg)}/kg`,
        amount: formatCurrency(allocation.total_amount),
      },
      {
        description: `Payment Received via ${formatPaymentMode(payment.payment_mode)}${
          payment.reference_number ? ` · Ref: ${payment.reference_number}` : ""
        }`,
        quantity: undefined,
        rate: undefined,
        amount: formatCurrency(payment.amount),
      },
    ],
    totalAmount: allocation.total_amount,
    paidAmount: allocation.total_paid,
    balanceDue: allocation.outstanding_amount,
    notes: payment.notes ?? undefined,
  };
}

export function buildDirectSaleAllocationReceipt(
  allocation: TransactionBuyerSummary,
  allPayments: PaymentRecord[],
): PrintableReceiptData {
  const matching = allPayments.filter(
    (p) => p.transaction_buyer_id === allocation.transaction_buyer_id,
  );
  return {
    receiptNumber: buildDirectSaleReceiptNumber(allocation.transaction_buyer_id),
    title: "Direct Catch Allocation Receipt",
    subtitle: `${allocation.transaction_name} · ${allocation.fish_name}`,
    issuedAt: allocation.created_at,
    statusLabel: formatPaymentStatus(allocation.payment_status),
    sellerLabel: allocation.owner_boat_name,
    sellerDetails: "Direct Harbour Sale",
    buyerLabel: allocation.buyer_company_name,
    buyerDetails: `${allocation.buyer_name} · ${allocation.mobile}`,
    highlights: [
      { label: "Purchased Weight", value: formatKg(allocation.purchased_kg) },
      { label: "Rate / kg", value: `${formatCurrency(allocation.price_per_kg)}/kg` },
      { label: "Total Billed", value: formatCurrency(allocation.total_amount) },
      { label: "Receipts Logged", value: String(matching.length) },
    ],
    lineItems: [
      {
        description: `${allocation.fish_name} Allocation`,
        quantity: formatKg(allocation.purchased_kg),
        rate: `${formatCurrency(allocation.price_per_kg)}/kg`,
        amount: formatCurrency(allocation.total_amount),
      },
      ...matching.map((p) => ({
        description: `Payment (${formatPaymentMode(p.payment_mode)})${
          p.reference_number ? ` · ${p.reference_number}` : ""
        }`,
        quantity: undefined,
        rate: undefined,
        amount: `-${formatCurrency(p.amount)}`,
      })),
    ],
    totalAmount: allocation.total_amount,
    paidAmount: allocation.total_paid,
    balanceDue: allocation.outstanding_amount,
  };
}

export function buildDirectTransactionSummaryReceipt(
  tx: TransactionSummary,
  buyers: TransactionBuyerSummary[],
  allPayments: PaymentRecord[],
): PrintableReceiptData {
  const buyerIds = new Set(buyers.map((b) => b.transaction_buyer_id));
  const matchingPayments = allPayments.filter((p) => buyerIds.has(p.transaction_buyer_id));

  return {
    receiptNumber: buildDirectSaleReceiptNumber(tx.transaction_id),
    title: "Direct Sale Split Receipt",
    subtitle: `${tx.transaction_name} · ${tx.fish_name}`,
    issuedAt: tx.created_at,
    statusLabel: formatPaymentStatus(tx.payment_status),
    sellerLabel: tx.owner_boat_name,
    sellerDetails: `Total Catch: ${formatKg(tx.total_kg)} (Base ${formatCurrency(tx.base_price_per_kg)}/kg)`,
    buyerLabel: `${buyers.length} Buyer${buyers.length === 1 ? "" : "s"} Allocated`,
    buyerDetails: buyers.map((b) => b.buyer_company_name).join(", ") || undefined,
    highlights: [
      { label: "Sold / Total Catch", value: `${formatKg(tx.sold_kg)} / ${formatKg(tx.total_kg)}` },
      { label: "Base Rate / kg", value: `${formatCurrency(tx.base_price_per_kg)}/kg` },
      { label: "Total Billed", value: formatCurrency(tx.total_amount) },
      { label: "Receipts Logged", value: String(matchingPayments.length) },
    ],
    lineItems: [
      ...buyers.map((b) => ({
        description: `${b.buyer_company_name} (${b.buyer_name})`,
        quantity: formatKg(b.purchased_kg),
        rate: `${formatCurrency(b.price_per_kg)}/kg`,
        amount: formatCurrency(b.total_amount),
      })),
      ...matchingPayments.map((p) => ({
        description: `Settled (${formatPaymentMode(p.payment_mode)}${
          p.reference_number ? ` · ${p.reference_number}` : ""
        })`,
        quantity: undefined,
        rate: undefined,
        amount: `-${formatCurrency(p.amount)}`,
      })),
    ],
    totalAmount: tx.total_amount,
    paidAmount: tx.total_paid,
    balanceDue: tx.outstanding_amount,
  };
}
