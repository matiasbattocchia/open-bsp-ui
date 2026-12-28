import { useEffect, useState } from "react";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";

/** How long opening the session may take before the page says it is slow. */
const SLOW_MS = 10_000;

/**
 * What the app shows while it has no session to open with yet: that it is
 * loading, then, if the server takes long or `failed` to answer, that and a
 * way to try again. Onboarding links show it too: it doesn't say OpenBSP.
 */
export default function SessionLoading({ failed }: { failed?: boolean }) {
  const { translate: t } = useTranslation();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <div className="flex flex-col gap-6 justify-center items-center bg-background text-foreground h-dvh w-screen p-6">
      {!failed && (
        <div role="status" className="flex items-center gap-2 text-[14px]">
          <Spinner />
          {t("Cargando...")}
        </div>
      )}

      {(failed || slow) && (
        <div
          role="alert"
          className="flex flex-col gap-6 w-full max-w-[300px] text-center"
        >
          <FormError>
            {t(
              "El servidor tarda en responder. Revisá tu conexión a internet o probá de nuevo en un momento.",
            )}
          </FormError>

          {/* A reload: the client has one refresh at a time, so asking again
              would wait on the request that hangs. */}
          <Button
            type="button"
            className="primary w-full"
            onClick={() => window.location.reload()}
          >
            {t("Reintentar")}
          </Button>
        </div>
      )}
    </div>
  );
}
