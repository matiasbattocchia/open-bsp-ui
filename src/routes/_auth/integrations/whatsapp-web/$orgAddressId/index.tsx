import { createFileRoute } from "@tanstack/react-router";
import BridgeAccount from "@/components/BridgeAccount";

export const Route = createFileRoute(
  "/_auth/integrations/whatsapp-web/$orgAddressId/",
)({
  component: WhatsAppWebDetails,
});

function WhatsAppWebDetails() {
  const { orgAddressId } = Route.useParams();
  return <BridgeAccount service="whatsapp-web" address={orgAddressId} />;
}
