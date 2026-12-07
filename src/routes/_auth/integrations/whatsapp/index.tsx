import { createFileRoute } from "@tanstack/react-router";
import ConnectOrInvite from "@/components/ConnectOrInvite";

export const Route = createFileRoute("/_auth/integrations/whatsapp/")({
  component: WhatsAppIndex,
});

function WhatsAppIndex() {
  return <ConnectOrInvite service="whatsapp" />;
}
