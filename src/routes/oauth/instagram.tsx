import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { useInstagramSignup } from "@/queries/useInstagramSignup";
import OnboardLimitNotice from "@/components/OnboardLimitNotice";
import OnboardLayout, {
  recallOnboardOrganization,
} from "@/components/OnboardLayout";
import {
  IG_OAUTH_AGENT_KEY,
  IG_OAUTH_STATE_KEY,
  IG_ONBOARD_STATE_PREFIX,
  IG_REDIRECT_PATH,
} from "@/hooks/useInstagramConnect";

// Standalone (outside the `_auth` layout) so the return page is a bare
// "connecting" screen instead of the whole app shell — and so it opens without
// a session, for the onboarding links.
export const Route = createFileRoute("/oauth/instagram")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search.code === "string" ? search.code : undefined,
    state: typeof search.state === "string" ? search.state : undefined,
    // Instagram sends `error=access_denied` when the user cancels/denies.
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  component: InstagramOAuthCallback,
});

function InstagramOAuthCallback() {
  const { state } = Route.useSearch();

  return state?.startsWith(IG_ONBOARD_STATE_PREFIX) ? (
    <OnboardCallback token={state.slice(IG_ONBOARD_STATE_PREFIX.length)} />
  ) : (
    <InAppCallback />
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-9 justify-center items-center bg-background text-foreground h-dvh w-screen">
      <div className="text-primary tracking-tighter font-bold text-[36px]">
        OpenBSP
      </div>

      <div className="flex flex-col items-center gap-4 w-[320px] text-center">
        {children}
      </div>
    </div>
  );
}

/** The connect page sent this same tab to Instagram and back. */
function InAppCallback() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { code, state, error } = Route.useSearch();
  const { mutate: signup } = useInstagramSignup();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  // The token exchange runs here, scoped to the (persisted) active org.
  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const expected = localStorage.getItem(IG_OAUTH_STATE_KEY);
    localStorage.removeItem(IG_OAUTH_STATE_KEY);

    // Whose account this is, chosen before the redirect. Absent is the
    // organization's.
    const agent_id = localStorage.getItem(IG_OAUTH_AGENT_KEY) ?? undefined;
    localStorage.removeItem(IG_OAUTH_AGENT_KEY);

    // User canceled/denied: quietly return to the connect screen.
    if (error === "access_denied") {
      void navigate({ to: "/integrations/instagram/new", hash: "" });
      return;
    }

    if (error || !code || !state || state !== expected) {
      setFailed(true);
      return;
    }

    const redirect_uri = `${window.location.origin}${IG_REDIRECT_PATH}`;
    signup(
      { code, redirect_uri, agent_id },
      {
        onSuccess: (data) =>
          navigate({
            to: "/integrations/instagram/$orgAddressId",
            params: { orgAddressId: data?.address ?? "" },
            // Drop the `#_=_` artifact Instagram appends to the redirect.
            hash: "",
          }),
        onError: () => setFailed(true),
      },
    );
  }, [code, state, error, signup, navigate]);

  return (
    <Shell>
      {failed ? (
        <>
          <p className="text-destructive font-medium">
            {t("No se pudo conectar la cuenta de Instagram.")}
          </p>
          <button
            type="button"
            className="text-primary font-medium cursor-pointer"
            onClick={() =>
              navigate({ to: "/integrations/instagram/new", hash: "" })
            }
          >
            {t("Reintentar")}
          </button>
        </>
      ) : (
        <p className="text-muted-foreground">
          {t("Conectando tu cuenta de Instagram...")}
        </p>
      )}
    </Shell>
  );
}

type OnboardResult =
  | { status: "working" }
  | { status: "success" }
  | { status: "capped" }
  | { status: "error" };

/** An onboarding link sent a third party to Instagram and back, with no session. */
function OnboardCallback({ token }: { token: string }) {
  const { translate: t } = useTranslation();
  const { code } = Route.useSearch();
  const [result, setResult] = useState<OnboardResult>({ status: "working" });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (!code || !token) {
      setResult({ status: "error" });
      return;
    }

    const redirect_uri = `${window.location.origin}${IG_REDIRECT_PATH}`;
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/instagram-management/onboard`;

    fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token, code, redirect_uri }),
    })
      .then((res) => {
        // The cap filled up between the link page and Instagram's return.
        if (res.status === 402) return setResult({ status: "capped" });
        if (!res.ok) throw new Error("Onboard failed");
        setResult({ status: "success" });
      })
      .catch(() => setResult({ status: "error" }));
  }, [code, token]);

  return (
    <OnboardLayout
      service="instagram"
      organizationName={recallOnboardOrganization(token)}
    >
      {result.status === "working" && (
        <p className="text-muted-foreground">
          {t("Conectando tu cuenta de Instagram...")}
        </p>
      )}

      {result.status === "success" && (
        <div className="flex flex-col gap-2">
          <p className="text-foreground font-medium text-[18px]">
            {t("Tu cuenta de Instagram fue conectada exitosamente.")}
          </p>
          <p className="text-muted-foreground text-[14px]">
            {t("Podés cerrar esta página.")}
          </p>
        </div>
      )}

      {result.status === "capped" && <OnboardLimitNotice />}

      {result.status === "error" && (
        <p className="text-destructive font-medium">
          {t("Error al conectar. Intentá de nuevo o contactá al proveedor.")}
        </p>
      )}
    </OnboardLayout>
  );
}
