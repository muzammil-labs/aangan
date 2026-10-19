// UPI payment links and UTR checks (docs/specs/payments.md §2.1). Money goes straight to the
// society's own business UPI ID; Aangan never touches it. NPCI ended "collect" requests, so we only
// build intent links (tap to pay) and QR codes (scan from any phone).

const VPA_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/;

export function isValidVpa(vpa: string): boolean {
  return VPA_RE.test(vpa.trim());
}

/** "4321 1234 5678" → "432112345678", or null if it isn't a 12-digit UPI reference (UTR / RRN). */
export function normaliseUtr(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** paise → "4100.00" (UPI's am= format, always two decimals, no grouping). */
export function upiAmount(paise: number): string {
  if (!Number.isInteger(paise) || paise <= 0) throw new Error("UPI amount must be a positive number of paise");
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
}

export type UpiLinkInput = {
  vpa: string;
  payeeName: string;
  amountPaise: number;
  /** Shown to the payer and in the society's bank statement; we put the invoice number here. */
  note: string;
};

/** upi://pay link for UPI apps (opens GPay/PhonePe/Paytm on phones; same string encodes the QR code). */
export function upiPayLink({ vpa, payeeName, amountPaise, note }: UpiLinkInput): string {
  if (!isValidVpa(vpa)) throw new Error("Invalid UPI ID");
  const params = new URLSearchParams({
    pa: vpa.trim(),
    pn: payeeName.trim().slice(0, 50),
    am: upiAmount(amountPaise),
    cu: "INR",
    tn: note.trim().slice(0, 50),
  });
  // UPI apps expect %20, not "+", for spaces.
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
