import { Popover } from "antd";
import { Copy, ExternalLink, List, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";
import type {
  InteractiveList,
  OutgoingInteractiveObject,
} from "@/supabase/types/whatsapp_endpoint_types";

const ICON = "w-[16px] h-[16px] shrink-0";

function Label({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-[6px]">
      {icon}
      {children}
    </span>
  );
}

/**
 * A list's button. The contact taps it to choose among its rows; here it
 * shows them, so whoever reads the conversation knows what was offered.
 */
function ListButton({ action }: { action: InteractiveList["action"] }) {
  return (
    <Popover
      trigger="click"
      placement="top"
      title={action.button}
      content={
        <div className="max-w-[280px] max-h-[360px] overflow-y-auto">
          {action.sections.map((section, i) => (
            <div key={i} className={i ? "mt-[8px]" : undefined}>
              {section.title && (
                <div className="text-[12px] text-muted-foreground">
                  {section.title}
                </div>
              )}
              {section.rows.map((row) => (
                <div key={row.id} className="py-[4px]">
                  <div className="text-[14px]">{row.title}</div>
                  {row.description && (
                    <div className="text-[12px] text-muted-foreground">
                      {row.description}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      }
    >
      <button type="button" className="w-full cursor-pointer">
        <Label icon={<List className={ICON} />}>{action.button}</Label>
      </button>
    </Popover>
  );
}

/** A button that opens a link, here too. */
function LinkButton({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a
      href={/^https?:\/\//i.test(url) ? url : undefined}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
    >
      <Label icon={<ExternalLink className={ICON} />}>{children}</Label>
    </a>
  );
}

const TEMPLATE_ICONS: Partial<Record<string, ReactNode>> = {
  phone_number: <Phone className={ICON} />,
  copy_code: <Copy className={ICON} />,
};

/** The buttons under a template, each with what it does; a quick reply bare. */
export function templateButtons(
  buttons: { type: string; title: string; url?: string }[] | undefined,
): ReactNode[] | undefined {
  return buttons?.map(({ type, title, url }, index) =>
    url ? (
      <LinkButton key={index} url={url}>
        {title}
      </LinkButton>
    ) : (
      <Label key={index} icon={TEMPLATE_ICONS[type]}>
        {title}
      </Label>
    ),
  );
}

/**
 * The buttons under an interactive message we sent, as its reader sees them:
 * each reply button, a list's button (its rows on a click), the URL button
 * (a link) or the one that asks for a location. A reply button has no icon,
 * as a template's quick reply has none.
 */
export function sentInteractiveButtons(
  data: OutgoingInteractiveObject,
  t: (key: string) => string,
): ReactNode[] {
  switch (data.type) {
    case "button":
      return data.action.buttons.map((button) => button.reply.title);
    case "list":
      return [<ListButton key="list" action={data.action} />];
    case "cta_url": {
      const { display_text, url } = data.action.parameters;
      return [
        <LinkButton key="url" url={url}>
          {display_text}
        </LinkButton>,
      ];
    }
    case "location_request_message":
      return [
        <Label key="location" icon={<MapPin className={ICON} />}>
          {t("Enviar ubicación")}
        </Label>,
      ];
    default:
      return [];
  }
}
