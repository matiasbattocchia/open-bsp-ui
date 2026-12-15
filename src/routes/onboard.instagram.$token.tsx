import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import Button from "@/components/Button";
import OnboardLimitNotice from "@/components/OnboardLimitNotice";
import OnboardLayout, {
  rememberOnboardOrganization,
} from "@/components/OnboardLayout";
import { getInstagramAuthorizeUrl } from "@/queries/useInstagramSignup";
import {
  IG_ONBOARD_STATE_PREFIX,
  IG_REDIRECT_PATH,
} from "@/hooks/useInstagramConnect";

export const Route = createFileRoute("/onboard/instagram/$token")({
  component: OnboardInstagram,
});

type TokenValidation =
  | { status: "loading" }
  | { status: "valid"; organization_name: string; can_connect: boolean }
  | { status: "invalid" };

/** What GET /instagram-management/onboard answers. */
type OnboardToken = {
  valid: boolean;
  organization_name?: string;
  /** Room under the organization's connections cap; absent before the API
   * answered it, which then has the final word. */
  can_connect?: boolean;
};

async function validateToken(token: string): Promise<TokenValidation> {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/instagram-management/onboard?token=${token}`;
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
      }
    : { status: "invalid" };
}

function OnboardInstagram() {
  const { token } = Route.useParams();
  const { translate: t } = useTranslation();
  const [state, setState] = useState<TokenValidation>({ status: "loading" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    validateToken(token)
      .then(setState)
      .catch(() => setState({ status: "invalid" }));
  }, [token]);

  const handleConnect = async () => {
    setLoading(true);
    if (state.status === "valid") {
      rememberOnboardOrganization(token, state.organization_name);
    }
    try {
      // Instagram comes back to the app's one redirect URI; the onboarding
      // token rides in `state`, which tells that page this is an onboarding
      // link.
      const redirect_uri = `${window.location.origin}${IG_REDIRECT_PATH}`;
      const url = await getInstagramAuthorizeUrl(
        redirect_uri,
        `${IG_ONBOARD_STATE_PREFIX}${token}`,
      );
      window.location.assign(url);
    } catch {
      setLoading(false);
    }
  };

  return (
    <OnboardLayout
      service="instagram"
      organizationName={
        state.status === "valid" ? state.organization_name : undefined
      }
    >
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
              {t("Conectá tu cuenta de Instagram a")}{" "}
              <strong>{state.organization_name}</strong>
            </p>

            <div className="instructions text-left text-[14px] text-muted-foreground">
              <p>
                {t(
                  "Iniciá sesión con la cuenta de Instagram profesional (empresa o creador) que querés conectar. Vas a ser redirigido a Instagram para autorizar.",
                )}
              </p>
            </div>

            {!state.can_connect && <OnboardLimitNotice />}

            <Button
              loading={loading}
              disabled={!state.can_connect}
              className="primary bg-[#E1306C] hover:bg-[#E1306C]/90 text-white w-full"
              onClick={handleConnect}
            >
              {t("Continuar con Instagram")}
            </Button>
          </div>
        )}
      </div>
    </OnboardLayout>
  );
}
