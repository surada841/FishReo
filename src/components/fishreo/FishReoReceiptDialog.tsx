import { Download, Printer, ReceiptText } from "lucide-react";
import { FishReoLogo } from "@/components/fishreo/FishReoBadges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateTime } from "@/lib/fishreo-types";
import { downloadReceiptTextFile, type PrintableReceiptData } from "@/lib/receipt-utils";

export function FishReoReceiptDialog({
  receipt,
  open,
  onOpenChange,
}: {
  receipt: PrintableReceiptData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!receipt) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="print:pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <FishReoLogo />
            <div className="text-right">
              <p className="font-mono text-xs font-semibold text-primary">
                {receipt.receiptNumber}
              </p>
              <Badge variant="outline" className="mt-0.5 text-[11px]">
                {receipt.statusLabel}
              </Badge>
            </div>
          </div>
          <DialogTitle className="flex items-center gap-2 pt-2 text-xl">
            <ReceiptText className="h-5 w-5 text-primary" />
            {receipt.title}
          </DialogTitle>
          <DialogDescription>
            {receipt.subtitle} · Issued {formatDateTime(receipt.issuedAt)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* Seller / Buyer Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border bg-muted/25 p-3">
              <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Seller (Vessel / Boat)
              </p>
              <p className="mt-1 font-semibold">{receipt.sellerLabel}</p>
              {receipt.sellerDetails && (
                <p className="text-xs text-muted-foreground">{receipt.sellerDetails}</p>
              )}
            </div>
            <div className="rounded-lg border bg-muted/25 p-3">
              <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Buyer
              </p>
              <p className="mt-1 font-semibold">{receipt.buyerLabel}</p>
              {receipt.buyerDetails && (
                <p className="text-xs text-muted-foreground">{receipt.buyerDetails}</p>
              )}
            </div>
          </div>

          {/* Highlights */}
          {receipt.highlights.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {receipt.highlights.map((h) => (
                <div key={h.label} className="rounded-lg border p-2.5">
                  <p className="text-[11px] text-muted-foreground">{h.label}</p>
                  <p className="mt-0.5 font-mono text-xs font-semibold sm:text-sm">{h.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Line Items */}
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Description</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Rate</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipt.lineItems.map((item, idx) => (
                  <TableRow key={`${item.description}-${idx}`}>
                    <TableCell className="font-medium">{item.description}</TableCell>
                    <TableCell className="text-xs">{item.quantity ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{item.rate ?? "—"}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {item.amount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Financial Totals */}
          <div className="space-y-2 rounded-xl border bg-muted/30 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total / Billed Amount</span>
              <span className="font-mono font-semibold text-foreground">
                {formatCurrency(receipt.totalAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Paid / Settled</span>
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {formatCurrency(receipt.paidAmount)}
              </span>
            </div>
            <Separator />
            <div className="flex items-center justify-between text-sm font-bold">
              <span>Balance Due</span>
              <span
                className={`font-mono ${
                  receipt.balanceDue > 0
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-emerald-700 dark:text-emerald-400"
                }`}
              >
                {formatCurrency(receipt.balanceDue)}
              </span>
            </div>
          </div>

          {receipt.notes && (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Notes:</span> {receipt.notes}
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 print:hidden">
          <Button type="button" variant="outline" onClick={() => downloadReceiptTextFile(receipt)}>
            <Download className="h-4 w-4" />
            Download Receipt
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.print();
            }}
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
