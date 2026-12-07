import { createFileRoute } from "@tanstack/react-router";
import ConnectOrInvite from "@/components/ConnectOrInvite";

export const Route = createFileRoute("/_auth/integrations/tiktok/")({
  component: TikTokIndex,
});

function TikTokIndex() {
  return <ConnectOrInvite service="tiktok" />;
}
