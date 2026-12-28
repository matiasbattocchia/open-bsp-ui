import {
  InstagramOutlined,
  SlackOutlined,
  TikTokOutlined,
  WhatsAppOutlined,
} from "@ant-design/icons";

// Brand colors per service. whatsapp-web (the unofficial whatsmeow bridge) uses
// the WhatsApp glyph in Go's brand color to set it apart from Cloud-API WhatsApp.
export const SERVICE_COLORS = {
  whatsapp: "#25D366",
  "whatsapp-web": "#00ADD8",
  instagram: "#E1306C",
  telegram: "#26A5E4",
} as const;

/** Telegram's paper plane, which ant's icons don't have. */
function TelegramOutlined({ size, color }: { size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      className="anticon"
      aria-hidden="true"
    >
      <path d="M21.5 3.5 2.5 11l5.5 2.2L18 6.5l-7.5 8.3 7 4.7z" />
      <path d="M8 13.2V20l2.5-5.2" />
    </svg>
  );
}

export default function ServiceIcon({
  service,
  size = 14,
}: {
  service: string;
  size?: number;
}) {
  const fontSize = `${size}px`;

  if (service === "instagram") {
    return (
      <InstagramOutlined
        style={{ fontSize, color: SERVICE_COLORS.instagram }}
      />
    );
  }

  // TikTok's mark is black on white: the foreground color keeps it visible in
  // dark mode.
  if (service === "tiktok") {
    return <TikTokOutlined className="text-foreground" style={{ fontSize }} />;
  }

  // Slack's mark is four colors: one, the foreground, keeps it visible in
  // either mode.
  if (service === "slack") {
    return <SlackOutlined className="text-foreground" style={{ fontSize }} />;
  }

  if (service === "telegram") {
    return <TelegramOutlined size={size} color={SERVICE_COLORS.telegram} />;
  }

  if (service === "whatsapp-web") {
    return (
      <WhatsAppOutlined
        style={{ fontSize, color: SERVICE_COLORS["whatsapp-web"] }}
      />
    );
  }

  return (
    <WhatsAppOutlined style={{ fontSize, color: SERVICE_COLORS.whatsapp }} />
  );
}
