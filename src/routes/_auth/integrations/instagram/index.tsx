import { createFileRoute } from "@tanstack/react-router";
import ConnectOrInvite from "@/components/ConnectOrInvite";

export const Route = createFileRoute("/_auth/integrations/instagram/")({
  component: InstagramIndex,
});

function InstagramIndex() {
  return <ConnectOrInvite service="instagram" />;
}
