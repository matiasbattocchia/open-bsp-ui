import { useTranslation } from "@/hooks/useTranslation";
import Fold from "./Fold";

/**
 * What to check when Meta's window refuses a number of the WhatsApp Business
 * app: Meta tells the person little, and OpenBSP only sometimes. The causes are
 * those of Meta's Embedded Signup errors (3441073, 3441079, 3441060, 3441061,
 * 3441077), the menus as WhatsApp's help names them in each language:
 * https://faq.whatsapp.com/8122483904494954 (apps and services),
 * https://faq.whatsapp.com/1326310392254030 (the AI) and
 * https://faq.whatsapp.com/1492919362154215 (the lists).
 */
export default function RefusedNumber() {
  const { translate: t } = useTranslation();

  return (
    <Fold label={t("Si Meta rechaza tu número")}>
      <div className="instructions text-left">
        <p>
          {t(
            "Meta puede rechazar un número de la app WhatsApp Business sin decirnos por qué. Revisá esto en la app y volvé a intentar:",
          )}
        </p>
        <ul>
          <li>{t("Actualizá la app a la versión 2.24.17 o posterior.")}</li>
          <li>
            {t(
              "En Ajustes > Cuenta > Aplicaciones y servicios comerciales, desconectá la bandeja de Meta Business Suite y cualquier otra plataforma, y esperá 15 minutos.",
            )}
          </li>
          <li>
            {t(
              "Si usás la IA de Meta: en Herramientas > Meta Business Agent > Ajustes de respuesta, tocá Desconectar IA y elegí Desconectar y eliminar mi IA. Pausarla no alcanza.",
            )}
          </li>
          <li>
            {t(
              "En Herramientas > Listas, desactivá las listas creadas automáticamente.",
            )}
          </li>
        </ul>
        <p>
          {t(
            "Nada de esto borra tu número ni tus chats. Si Meta dice que el número todavía no es elegible, seguí usándolo en la app y probá más adelante.",
          )}
        </p>
      </div>
    </Fold>
  );
}
