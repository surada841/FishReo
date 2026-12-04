import { formatCurrency, formatDateTime, formatKg } from "./fishreo-types";

export interface ReceiptLineItem {
  description: string;
  quantity?: string | undefined;
  rate?: string | undefined;
  amount: string;
}

export interface PrintableReceiptData {
  receiptNumber: string;
  title: string;
  subtitle: string;
  issuedAt: string;
  statusLabel: string;
  sellerLabel: string;
  sellerDetails?: string | undefined;
  buyerLabel: string;
  buyerDetails?: string | undefined;
  highlights: Array<{ label: string; value: string }>;
  lineItems: ReceiptLineItem[];
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  notes?: string | undefined;
}

export function buildAuctionSettlementReceiptNumber(auctionId: string): string {
  return `FR-AUC-${auctionId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-8)
    .toUpperCase()}`;
}

export function buildPaymentReceiptNumber(paymentId: string): string {
  return `FR-PAY-${paymentId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-8)
    .toUpperCase()}`;
}

export function buildDirectSaleReceiptNumber(txId: string): string {
  return `FR-TXN-${txId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-8)
    .toUpperCase()}`;
}

export function downloadReceiptTextFile(receipt: PrintableReceiptData): void {
  if (typeof window === "undefined") return;
  const lines = [
    "============================================================",
    "                  FISHREO HARBOUR EXCHANGE                  ",
    `                  ${receipt.title.toUpperCase()}`,
    "============================================================",
    `Receipt No   : ${receipt.receiptNumber}`,
    `Issued At    : ${formatDateTime(receipt.issuedAt)}`,
    `Status       : ${receipt.statusLabel}`,
    "",
    `From (Seller): ${receipt.sellerLabel}${receipt.sellerDetails ? ` — ${receipt.sellerDetails}` : ""}`,
    `To (Buyer)   : ${receipt.buyerLabel}${receipt.buyerDetails ? ` — ${receipt.buyerDetails}` : ""}`,
    "",
    "--- Summary ---",
    ...receipt.highlights.map((h) => `${h.label}: ${h.value}`),
    "",
    "--- Line Items ---",
    ...receipt.lineItems.map(
      (item, idx) =>
        `${idx + 1}. ${item.description}` +
        `${item.quantity ? ` | Qty: ${item.quantity}` : ""}` +
        `${item.rate ? ` | Rate: ${item.rate}` : ""}` +
        ` => ${item.amount}`,
    ),
    "",
    "--- Settlement Totals ---",
    `Gross / Billed Total : ${formatCurrency(receipt.totalAmount)}`,
    `Total Paid           : ${formatCurrency(receipt.paidAmount)}`,
    `Balance Due          : ${formatCurrency(receipt.balanceDue)}`,
    ...(receipt.notes ? ["", `Notes: ${receipt.notes}`] : []),
    "============================================================",
    `Generated via FishReo · ${formatKg(0).replace("0 kg", "Official Digital Receipt")}`,
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${receipt.receiptNumber.toLowerCase()}.txt`;
  anchor.click();
  URL.revokeObjectURL(url);
}
