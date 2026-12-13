// Status and entry-type badges: always text + shape, so meaning never depends on color alone.
import type { PaymentEntryType, PaymentStatus, SettlementStatus } from "@/lib/payments/types";

const STATUS_STYLE: Record<PaymentStatus, string> = {
  PENDING: "border-[#ece3cf] bg-[#fbf7ee] text-[#896b33]",
  APPROVED: "border-[#d5e6dc] bg-[#eef7f0] text-[#2f6b47]",
  REJECTED: "border-[#edd7d5] bg-[#fff8f7] text-[#a2463c]",
};
const STATUS_ICON: Record<PaymentStatus, string> = { PENDING: "◐", APPROVED: "●", REJECTED: "✕" };
const STATUS_LABEL: Record<PaymentStatus, string> = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected" };

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${STATUS_STYLE[status]}`}>
      <span aria-hidden="true" className="text-[9px]">{STATUS_ICON[status]}</span>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function EntryTypeBadge({ entryType }: { entryType: PaymentEntryType }) {
  if (entryType === "REVERSAL") {
    return (
      <span title="Cancels an approved payment" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#d8e1ee] bg-[#f3f6fb] px-2.5 py-1 text-[11px] font-medium text-[#3d5a80]">
        <span aria-hidden="true">↺</span>
        Reversal
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#e3e6e4] bg-[#f8f9f8] px-2.5 py-1 text-[11px] font-medium text-[#55635b]">
      <span aria-hidden="true">＋</span>
      Payment
    </span>
  );
}

const SETTLEMENT: Record<SettlementStatus, { label: string; style: string; icon: string }> = {
  UNPAID: { label: "Unpaid", style: "border-[#edd7d5] bg-[#fff8f7] text-[#a2463c]", icon: "○" },
  PARTIALLY_PAID: { label: "Partially paid", style: "border-[#ece3cf] bg-[#fbf7ee] text-[#896b33]", icon: "◐" },
  PAID: { label: "Paid", style: "border-[#d5e6dc] bg-[#eef7f0] text-[#2f6b47]", icon: "●" },
  CREDIT: { label: "Credit", style: "border-[#d8e1ee] bg-[#f3f6fb] text-[#3d5a80]", icon: "◆" },
};

export function SettlementBadge({ status }: { status: SettlementStatus }) {
  const s = SETTLEMENT[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${s.style}`}>
      <span aria-hidden="true" className="text-[9px]">{s.icon}</span>
      {s.label}
    </span>
  );
}

export default PaymentStatusBadge;
