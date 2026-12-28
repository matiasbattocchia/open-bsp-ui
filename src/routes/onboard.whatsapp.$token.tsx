import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useCallback } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import Button from "@/components/Button";
import OnboardLimitNotice from "@/components/OnboardLimitNotice";
import OnboardLayout from "@/components/OnboardLayout";
import HistoryToggle, {
  DEFAULT_HISTORY_DAYS,
} from "@/components/HistoryToggle";
import type { SignupPayload } from "@/contexts/WhatsAppIntegrationContext";

export const Route = createFileRoute("/onboard/whatsapp/$token")({
  component: Onboard,
});

type TokenValidation =
  | { status: "loading" }
  | {
      status: "valid";
      organization_name: string;
      can_connect: boolean;
      callback_ready: boolean;
      own_callback: boolean;
    }
  | { status: "invalid" }
  | { status: "success" }
  | { status: "error"; message: string };

/** What GET /whatsapp-management/onboard answers. */
type OnboardToken = {
  valid: boolean;
  organization_name?: string;
  /** Room under the organization's connections cap; absent before the API
   * answered it, which then has the final word. */
  can_connect?: boolean;
  /** Whether the link's callback URL answers Meta's check (true for a link
   * without one); absent before the API answered it, and Meta has the final
   * word at signup. */
  callback_ready?: boolean;
  /** Whether the messages go to the provider's own URL, all the history Meta
   * has included; absent before the API answered it. */
  own_callback?: boolean;
};

async function validateToken(token: string): Promise<TokenValidation> {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-management/onboard?token=${token}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
    },
  });
  const data = (await res.json()) as OnboardToken;

  return data.valid
    ? {
        status: "valid",
        organization_name: data.organization_name ?? "",
        can_connect: data.can_connect ?? true,
        callback_ready: data.callback_ready ?? true,
        own_callback: data.own_callback ?? false,
      }
    : { status: "invalid" };
}

function Onboard() {
  const { token } = Route.useParams();
  const { translate: t } = useTranslation();
  const [state, setState] = useState<TokenValidation>({ status: "loading" });
  // Heads the page through success and errors too, which forget the token's.
  const [organizationName, setOrganizationName] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [historyDays, setHistoryDays] = useState(DEFAULT_HISTORY_DAYS);
  const asksHistory = state.status === "valid" && !state.own_callback;
  // The Facebook SDK loads asynchronously from connect.facebook.net, which is
  // commonly blocked by tracking protection / ad blockers. If it fails to load,
  // show the error up front instead of a button that cannot work.
  const [sdkFailed, setSdkFailed] = useState(() => !!window.__fbSdkFailed);

  useEffect(() => {
    const onFail = () => setSdkFailed(true);
    window.addEventListener("fb-sdk-failed", onFail);
    return () => window.removeEventListener("fb-sdk-failed", onFail);
  }, []);

  useEffect(() => {
    validateToken(token)
      .then((validation) => {
        setState(validation);
        if (validation.status === "valid" && validation.organization_name) {
          setOrganizationName(validation.organization_name);
        }
      })
      .catch(() => setState({ status: "invalid" }));
  }, [token]);

  const handleSignup = useCallback(() => {
    const FB = window.FB;

    if (!FB) {
      // The SDK is served from connect.facebook.net, which tracking protection
      // (e.g. Firefox ETP) and ad/privacy blockers commonly block.
      setState({
        status: "error",
        message: t(
          "No se pudo cargar el SDK de Facebook. Desactivá la protección contra rastreo o el bloqueador de anuncios para este sitio, o probá con otro navegador.",
        ),
      });
      return;
    }

    window.__waSignupReport = (event, data) => {
      fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-management/onboard/events`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ token, event, data }),
        },
      ).catch((error: unknown) => {
        console.error("Could not record signup event:", error);
      });
    };

    FB.login(
      function (response: FBLoginResponse) {
        if (response.authResponse) {
          const code = response.authResponse.code;

          if (!code) {
            return;
          }

          setLoading(true);

          const sessionInfo: WASessionInfo = window.__waSessionInfo ?? {};

          const payload: SignupPayload = {
            code,
            application_id: import.meta.env.VITE_META_APP_ID,
            phone_number_id: sessionInfo.phone_number_id,
            waba_id: sessionInfo.waba_id,
            business_id: sessionInfo.business_id,
            flow_type: sessionInfo.flow_type,
            history_days: asksHistory ? historyDays : undefined,
          };

          const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-management/onboard`;

          fetch(url, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ token, ...payload }),
          })
            .then((res) => {
              // The cap filled up since the page loaded: lock it as if it had
              // been full then.
              if (res.status === 402) {
                setState((s) =>
                  s.status === "valid" ? { ...s, can_connect: false } : s,
                );
                return;
              }
              if (!res.ok) throw new Error("Signup failed");
              setState({ status: "success" });
            })
            .catch((error: Error) => {
              console.error("Onboard signup failed:", error);
              setState({
                status: "error",
                message: t(
                  "Error al conectar. Intentá de nuevo o contactá al proveedor.",
                ),
              });
            })
            .finally(() => {
              setLoading(false);
            });
        }
      },
      {
        config_id: import.meta.env.VITE_FB_LOGIN_CONFIG_ID,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          setup: {},
          featureType: "whatsapp_business_app_onboarding",
          sessionInfoVersion: "3",
        },
      },
    );
  }, [token, t, asksHistory, historyDays]);

  return (
    <OnboardLayout service="whatsapp" organizationName={organizationName}>
      <div className="flex flex-col gap-4 w-full">
        {state.status === "loading" && (
          <p className="text-muted-foreground">{t("Validando enlace...")}</p>
        )}

        {state.status === "invalid" && (
          <div className="flex flex-col gap-2">
            <p className="text-destructive font-medium">
              {t("Este enlace es inválido o ha expirado.")}
            </p>
            <p className="text-muted-foreground text-[14px]">
              {t("Solicitá un nuevo enlace a tu proveedor.")}
            </p>
          </div>
        )}

        {state.status === "valid" && (
          <div className="flex flex-col gap-4">
            <p className="text-foreground">
              {t("Conectá tu número de WhatsApp a")}{" "}
              <strong>{state.organization_name}</strong>
            </p>

            <div className="instructions text-left text-[14px] text-muted-foreground">
              <p>
                {t(
                  "Iniciá sesión en tu cuenta de Meta y seguí el proceso de registro.",
                )}
              </p>
              <p>
                <strong>{t("Requisitos importantes")}</strong>
              </p>
              <ul>
                <li>
                  {t(
                    "Si usás la app WhatsApp Business, podés conectar tu número actual y seguir usando la app.",
                  )}
                </li>
                <li>
                  {t(
                    "Si no usás la app, el número a conectar no debe estar activo en otra cuenta de WhatsApp.",
                  )}
                </li>
              </ul>
            </div>

            {asksHistory && (
              <HistoryToggle
                value={historyDays}
                onChange={setHistoryDays}
                appOnly
              />
            )}

            <div className="flex flex-col gap-2">
              {!state.can_connect && <OnboardLimitNotice />}
              {!state.callback_ready && (
                <div className="flex flex-col gap-2">
                  <p className="text-destructive font-medium">
                    {t(
                      "Este enlace todavía no está listo: el servidor de tu proveedor no responde la verificación de Meta.",
                    )}
                  </p>
                  <p className="text-muted-foreground text-[14px]">
                    {t("Avisale a tu proveedor y volvé a abrir el enlace.")}
                  </p>
                </div>
              )}
              {sdkFailed && (
                <p className="text-destructive font-medium">
                  {t(
                    "No se pudo cargar el SDK de Facebook. Desactivá la protección contra rastreo o el bloqueador de anuncios para este sitio, o probá con otro navegador.",
                  )}
                </p>
              )}
              <Button
                disabled={
                  sdkFailed || !state.can_connect || !state.callback_ready
                }
                disabledReason={
                  sdkFailed
                    ? t(
                        "No se pudo cargar el SDK de Facebook. Desactivá la protección contra rastreo o el bloqueador de anuncios para este sitio, o probá con otro navegador.",
                      )
                    : undefined
                }
                loading={loading}
                className="primary bg-[#4267b2] hover:bg-[#4267b2]/90 text-white w-full"
                onClick={handleSignup}
              >
                {t("Continuar con Facebook")}
              </Button>
            </div>
          </div>
        )}

        {state.status === "success" && (
          <div className="flex flex-col gap-2">
            <p className="text-foreground font-medium text-[18px]">
              {t("Tu número de WhatsApp fue conectado exitosamente.")}
            </p>
            <p className="text-muted-foreground text-[14px]">
              {t("Podés cerrar esta página.")}
            </p>
          </div>
        )}

        {state.status === "error" && (
          <div className="flex flex-col gap-3">
            <p className="text-destructive font-medium">{state.message}</p>
            <Button
              className="primary bg-[#4267b2] hover:bg-[#4267b2]/90 text-white w-full"
              onClick={() => {
                setState({
                  status: "valid",
                  organization_name: "",
                  can_connect: true,
                  callback_ready: true,
                  own_callback: false,
                });
                // Re-validate token
                validateToken(token)
                  .then(setState)
                  .catch(() => setState({ status: "invalid" }));
              }}
            >
              {t("Reintentar")}
            </Button>
          </div>
        )}
      </div>
    </OnboardLayout>
  );
}
