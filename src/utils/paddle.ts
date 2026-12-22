/** The part of Paddle.js the app uses. */
type Paddle = {
  Environment: { set: (environment: "sandbox") => void };
  Initialize: (options: {
    token: string;
    eventCallback: (event: { name?: string }) => void;
  }) => void;
  Checkout: {
    open: (options: {
      transactionId: string;
      customer?: { email: string };
      settings: {
        variant: "one-page";
        theme: "light" | "dark";
        locale: string;
        allowLogout: boolean;
        showAddDiscounts: boolean;
      };
    }) => void;
    close: () => void;
  };
};

declare global {
  interface Window {
    Paddle?: Paddle;
  }
}

// Paddle asks for its script to be loaded from it, not bundled.
const SCRIPT = "https://cdn.paddle.com/paddle/v2/paddle.js";
const LOCALES = ["en", "es", "fr", "pt"];

let loading: Promise<Paddle> | undefined;
// What the checkout open now does with Paddle's events.
let onEvent: (name: string) => void = () => {};

function loadPaddle(token: string): Promise<Paddle> {
  loading ??= new Promise<Paddle>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.onload = () => {
      const paddle = window.Paddle!;
      if (token.startsWith("test_")) paddle.Environment.set("sandbox");
      paddle.Initialize({
        token,
        eventCallback: ({ name }) => name && onEvent(name),
      });
      resolve(paddle);
    };
    script.onerror = () => {
      loading = undefined;
      reject(new Error("Paddle.js could not be loaded"));
    };
    document.head.append(script);
  });

  return loading;
}

/**
 * Opens Paddle's checkout over the page for a transaction the API opened
 * (POST /billing/checkout). Resolves to whether it was paid, once it is or
 * once it is closed.
 */
export async function payAtPaddle({
  transaction_id,
  client_token,
  email,
  language,
}: {
  transaction_id: string;
  client_token: string;
  /** Who pays, when Paddle doesn't know yet. */
  email?: string;
  language: string;
}): Promise<boolean> {
  const paddle = await loadPaddle(client_token);

  return new Promise((resolve, reject) => {
    onEvent = (name) => {
      if (name === "checkout.completed") resolve(true);
      if (name === "checkout.closed") resolve(false);
      if (name === "checkout.error") {
        reject(new Error("Paddle could not open the checkout"));
      }
    };

    paddle.Checkout.open({
      transactionId: transaction_id,
      ...(email && { customer: { email } }),
      settings: {
        variant: "one-page",
        theme: document.documentElement.classList.contains("dark")
          ? "dark"
          : "light",
        locale: LOCALES.includes(language) ? language : "en",
        allowLogout: false,
        // The amount is the API's: a discount is in it already.
        showAddDiscounts: false,
      },
    });
  });
}

/** Closes the checkout, which stays on its thanks after a payment. */
export function closePaddle() {
  window.Paddle?.Checkout.close();
}
