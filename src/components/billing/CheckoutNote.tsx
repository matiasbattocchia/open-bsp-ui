import FormError from "@/components/FormError";
import { useTranslation } from "@/hooks/useTranslation";
import { functionStatus, type useCheckout } from "@/queries/useBilling";

const COMMUNITY_URL = "https://chat.whatsapp.com/Ch6AwZizSDt5quzHodcYh5";

/**
 * How a payment is going, above its button: being confirmed, or why it could
 * not be opened. Where online payments aren't set up, whom to ask instead.
 */
export default function CheckoutNote({
  checkout,
}: {
  checkout: ReturnType<typeof useCheckout>;
}) {
  const { translate: t } = useTranslation();

  if (checkout.data === "confirming") {
    return (
      <p className="hint">
        {t(
          "Recibimos el pago y lo estamos confirmando: puede tardar unos minutos.",
        )}
      </p>
    );
  }

  if (!checkout.error) return null;

  if (functionStatus(checkout.error) === 501) {
    return (
      <div className="instructions">
        <p>{t("Todavía no hay pagos en línea.")}</p>
        <p>{t("Escribinos en la comunidad de WhatsApp y lo activamos.")}</p>
        <a
          href={COMMUNITY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="chip"
        >
          {t("Ir a la comunidad")}
        </a>
      </div>
    );
  }

  return (
    <FormError>
      {functionStatus(checkout.error) === 409
        ? t("Hay un cobro en curso: probá de nuevo en un rato.")
        : t("No se pudo abrir el pago")}
    </FormError>
  );
}
