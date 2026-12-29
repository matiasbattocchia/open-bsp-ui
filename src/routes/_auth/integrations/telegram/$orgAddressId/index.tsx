import { createFileRoute } from "@tanstack/react-router";
import BridgeAccount from "@/components/BridgeAccount";

export const Route = createFileRoute(
  "/_auth/integrations/telegram/$orgAddressId/",
)({
  component: TelegramDetails,
});

function TelegramDetails() {
  const { orgAddressId } = Route.useParams();
  return <BridgeAccount service="telegram" address={orgAddressId} />;
}
