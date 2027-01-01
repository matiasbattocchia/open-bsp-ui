import type { SignupPayload } from "@/contexts/WhatsAppIntegrationContext";

/**
 * Opens the window of Meta's Embedded Signup. Meta answers in two parts that
 * can come one without the other: what the person did in it, as messages to the
 * page (the listener in WhatsAppIntegrationContext), and the code OpenBSP
 * connects the number with, as the window closes. Without the code nothing is
 * connected, though Meta may have finished.
 */
export function openEmbeddedSignup({
  config_id,
  report,
  onCode,
  onNoResult,
}: {
  config_id: string | undefined;
  /** Records how the window ended when no code came (public.logs). */
  report: (event: string, data: unknown) => void;
  onCode: (signup: SignupPayload) => void;
  /** It closed with no code, and Meta didn't say the person left or why. */
  onNoResult: () => void;
}) {
  let cancelled = false;

  window.__waSessionInfo = undefined;
  window.__waSignupReport = (event, data) => {
    if (event === "CANCEL") cancelled = true;
    report(event, data);
  };

  window.FB?.login(
    (response) => {
      const code = response.authResponse?.code;

      if (code) {
        onCode({
          code,
          application_id: import.meta.env.VITE_META_APP_ID,
          ...window.__waSessionInfo,
        });
      } else if (!cancelled) {
        // What Meta finished, if it did, tells this from a window just closed.
        report("CLOSED", window.__waSessionInfo);
        onNoResult();
      }
    },
    {
      // A Facebook Login for Business configuration with products selected, which
      // is what makes the flow Embedded Signup v4: https://developers.facebook.com/apps/629323992623834/business-login/configurations/?business_id=153181867762503
      config_id,
      response_type: "code", // Must be set to 'code' for System User access token
      override_default_response_type: true,
      extras: {
        setup: {},
        // Coexistence: offers connecting an existing WhatsApp Business app
        // number; the v4 configuration does not carry this on its own.
        featureType: "whatsapp_business_app_onboarding",
        // Still in Meta's coexistence sample for v4; the
        // FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING event is version 3.
        sessionInfoVersion: "3",
      },
    },
  );
}
