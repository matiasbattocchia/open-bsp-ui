import type { CheckoutEvent, DodoPayments as Sdk } from "dodopayments-checkout";

type DodoPayments = typeof Sdk;

let loading: Promise<DodoPayments> | undefined;
// What the checkout open now does with its events.
let onEvent: (event: CheckoutEvent) => void = () => {};

/** Loaded only by whoever pays: it adds Dodo Payments' frame to the page. */
function loadDodo(mode: "test" | "live"): Promise<DodoPayments> {
  loading ??= import("dodopayments-checkout").then(
    ({ DodoPayments }) => {
      DodoPayments.Initialize({
        mode,
        displayType: "overlay",
        onEvent: (event) => onEvent(event),
      });
      return DodoPayments;
    },
    (error) => {
      loading = undefined;
      throw error;
    },
  );

  return loading;
}

/**
 * Opens Dodo Payments' checkout over the page for a payment the API asked for
 * (POST /billing/checkout). Resolves to how it ended: paid, declined, or closed
 * before paying.
 */
export async function payAtDodo({
  checkout_url,
  mode,
}: {
  checkout_url: string;
  mode: "test" | "live";
}): Promise<"paid" | "declined" | "closed"> {
  const { Checkout } = await loadDodo(mode);

  return new Promise((resolve, reject) => {
    onEvent = ({ event_type, data }) => {
      const message = data?.message as { status?: string } | undefined;

      switch (event_type) {
        case "checkout.status":
          // A checkout takes one payment: refused, the next try is another's.
          resolve(message?.status === "failed" ? "declined" : "paid");
          Checkout.close();
          break;
        case "checkout.closed":
          resolve("closed");
          break;
        case "checkout.link_expired":
        case "checkout.error":
          reject(new Error("Dodo Payments could not open the checkout"));
          Checkout.close();
          break;
      }
    };

    Checkout.open({
      checkoutUrl: checkout_url,
      options: { manualRedirect: true, showTimer: false },
    });
  });
}
