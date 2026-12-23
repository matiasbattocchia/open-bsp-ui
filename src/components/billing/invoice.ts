import type { Invoice } from "@/queries/useBilling";
import { countryName } from "@/components/billing/countries";
import { planName } from "@/components/plans/plan";
import { formatNumber } from "@/i18n/numbers";
import useBoundStore from "@/stores/useBoundStore";

type Translate = (s: string) => string;
type Item = Invoice["invoices_items"][number];
type Payment = Invoice["payments"][number];

/**
 * An amount in its currency, to the cent: "$8.12" for dollars, as the plans
 * show prices, and the ISO code after the figure for any other. A discount's
 * minus sign goes first: "−$1.00".
 */
export function money(amount: number, currency: string, maxDecimals = 2) {
  const figure = formatNumber(Math.abs(amount), {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  });
  const sign = amount < 0 ? "−" : "";
  return currency === "USD"
    ? `${sign}$${figure}`
    : `${sign}${figure} ${currency}`;
}

/** A day of billing, UTC like the cycles: "1 nov 2026", or "1 nov". */
export function billingDay(at: string, withYear = true) {
  return new Date(at).toLocaleDateString(useBoundStore.getState().ui.language, {
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

/**
 * A period as its first and last day, the year once when both share it: the
 * stored end is the day after it, the next period's first.
 */
export function billingPeriod(start: string, end: string) {
  const last = new Date(`${end}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() - 1);
  const sameYear = start.slice(0, 4) === String(last.getUTCFullYear());
  return `${billingDay(start, !sameYear)} – ${billingDay(last.toISOString())}`;
}

/**
 * Who an invoice is made out to, as it was when issued: its name, tax ID and
 * country in a line.
 */
export function billedTo(invoice: Invoice, language: string) {
  return [
    invoice.bill_to_name,
    invoice.bill_to_tax_id,
    invoice.bill_to_country && countryName(invoice.bill_to_country, language),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What the succeeded payments have not covered yet. */
export function balanceDue(invoice: Invoice) {
  const paid = invoice.payments
    .filter((p) => p.status === "succeeded")
    .reduce((sum, p) => sum + p.amount, 0);
  return Math.max(0, Math.round((invoice.subtotal - paid) * 100) / 100);
}

/** What the organization owes in all: its unpaid invoices. */
export function outstanding(invoices: Invoice[]) {
  return invoices
    .filter((invoice) => invoice.status === "issued")
    .reduce((sum, invoice) => sum + balanceDue(invoice), 0);
}

/** Whether its payment is on its way: nobody has to pay it by hand. */
export function isBeingCharged(invoice: Invoice) {
  return invoice.status === "issued" && !invoice.awaits_payment;
}

/** The invoice to ask its owners for: of theirs to pay, the first to expire. */
export function invoiceToPay(invoices: Invoice[]) {
  return invoices
    .filter((invoice) => invoice.awaits_payment)
    .sort((a, b) => a.due_on.localeCompare(b.due_on))
    .at(0);
}

export function invoiceStatus(invoice: Invoice, t: Translate) {
  switch (invoice.status) {
    case "paid":
      return t("Pagada");
    case "void":
      return t("Anulada");
    default:
      return isBeingCharged(invoice)
        ? t("Cobro en curso")
        : t("Pendiente de pago");
  }
}

/**
 * The newest period first, and in each the plan, its discount under it, then
 * extra use: an upgrade's invoice has the new plan over what it settles.
 */
export function sortedItems(invoice: Pick<Invoice, "invoices_items">) {
  const order = ["plan", "discount", "overage", "credit"];
  return [...invoice.invoices_items].sort(
    (a, b) =>
      (b.period_start ?? "").localeCompare(a.period_start ?? "") ||
      order.indexOf(a.type) - order.indexOf(b.type),
  );
}

export function itemTitle(item: Item, t: Translate) {
  if (item.type === "plan") return `${t("Plan")} ${planName(item.plan_id!)}`;
  if (item.type === "discount") return t("Bonificación");
  if (item.type === "credit") {
    return `${t("Días sin usar de")} ${planName(item.plan_id!)}`;
  }
  switch (item.product_id) {
    case "messages":
      return t("Mensajes adicionales");
    case "storage":
      return t("Almacenamiento adicional");
    default:
      return item.product_id ?? "";
  }
}

/**
 * How a line comes to its amount: what was used past the plan, at its price,
 * then the period it pays for; or a discount's label and share of the plan.
 */
export function itemDetail(item: Item, currency: string) {
  const period =
    item.period_start && item.period_end
      ? billingPeriod(item.period_start, item.period_end)
      : "";

  // A discount's period is its plan line's, just above it. A share of the
  // plan line is its `quantity`; a fixed amount is 1.
  if (item.type === "discount") {
    const share =
      item.quantity !== 1 &&
      `${formatNumber(item.quantity * 100, { maximumFractionDigits: 2 })}% × ${money(-item.unit_price, currency)}`;
    return [item.description, share].filter(Boolean).join(" · ");
  }

  if (item.type !== "overage") return period;

  const unit = item.product_id === "storage" ? " GB" : "";
  const quantity = formatNumber(item.quantity, { maximumFractionDigits: 3 });
  const price = money(item.unit_price, currency, 4);
  return [`${quantity}${unit} × ${price}`, period].filter(Boolean).join(" · ");
}

export function paymentMethod(method: string | null, t: Translate) {
  switch (method) {
    case "bank_transfer":
      return t("Transferencia bancaria");
    case "card":
      return t("Tarjeta");
    case "paddle":
      return "Paddle";
    case "paypal":
      return "PayPal";
    case "apple_pay":
      return "Apple Pay";
    case "google_pay":
      return "Google Pay";
    case "pix":
      return "Pix";
    default:
      return method ?? t("Pago");
  }
}

export function paymentStatus(payment: Payment, t: Translate) {
  switch (payment.status) {
    case "succeeded":
      return t("Acreditado");
    case "failed":
      return t("Rechazado");
    case "refunded":
      return t("Reintegrado");
    default:
      return t("Pendiente");
  }
}
