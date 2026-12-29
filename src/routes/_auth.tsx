import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import useBoundStore from "@/stores/useBoundStore";
import Menu from "@/components/Menu";
import Chat from "@/components/Chat";
import ChatHeader from "@/components/ChatHeader";
import ChatFooter from "@/components/ChatFooter";
import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import FilePicker from "@/components/FileUploader/FilePicker";
import FilePreviewer from "@/components/FilePreviewer";
import ActionCard from "@/components/ActionCard";
import { useTranslation } from "@/hooks/useTranslation";
import { Bot, Building2, MessageSquarePlus, Settings } from "lucide-react";
import { useResizable } from "@/hooks/useResizable";
import { useCurrentAgents } from "@/queries/useAgents";

export const Route = createFileRoute("/_auth")({
  component: AppLayout,
});

const MIN_PANEL_WIDTH = 300;

function getMenuWidth() {
  return window.innerWidth >= 1024 ? 64 : 48;
}

function getMaxPanelWidth() {
  // Max is 1/2 of available space (equal to chat panel)
  const availableSpace = window.innerWidth - getMenuWidth();
  return Math.floor(availableSpace / 2);
}

function AppLayout() {
  const { translate: t } = useTranslation();
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const { data: agents } = useCurrentAgents();
  const hasAiAgents = agents?.some((a) => a.user_id === null);
  const activeConvId = useBoundStore((state) => state.ui.activeConvId);
  const setActiveConv = useBoundStore((state) => state.ui.setActiveConv);
  const inPublication = useBoundStore(
    (state) =>
      state.chat.conversations.get(activeConvId || "")?.type === "publication",
  );
  // A post not published yet (being written, scheduled, or failed) is on no
  // platform: there is nothing to comment on, while it isn't being edited.
  const unpublished = useBoundStore((state) => {
    const id = activeConvId || "";
    return (
      inPublication &&
      !state.chat.conversations.get(id)?.external_id &&
      !state.chat.scheduleDrafts.get(id)?.replaces
    );
  });
  const location = useLocation();
  const navigate = useNavigate();

  const [isHoveringFiles, setIsHoveringFiles] = useState(false);

  const {
    width: panelWidth,
    panelRef,
    handleMouseDown,
  } = useResizable({
    minWidth: MIN_PANEL_WIDTH,
    getMaxWidth: getMaxPanelWidth,
  });

  // Sync fragment identifier with activeConvId
  // i.e. /conversations#1234
  // A chat opened before the database had it goes by its stored id after.
  const storedId = useBoundStore((state) =>
    state.chat.storedIds.get(location.hash),
  );
  useEffect(() => {
    if (storedId) void navigate({ hash: storedId, replace: true });
    else setActiveConv(location.hash);
  }, [location.hash, storedId]);

  console.log("--------");
  console.log("active org ", activeOrgId);
  console.log("active conv", activeConvId);

  const showCenterPanel = activeConvId;

  return (
    <div
      className="app-grid"
      style={
        panelWidth !== null
          ? { gridTemplateColumns: `${getMenuWidth()}px ${panelWidth}px 1fr` }
          : undefined
      }
    >
      {/* Menu - Fixed width */}
      <div className={showCenterPanel ? "hidden md:flex" : "flex"}>
        <Menu />
      </div>
      {/* Left Panel - Router Outlet */}
      <div
        ref={panelRef}
        className={
          "flex-col overflow-hidden md:border-r border-border bg-background text-foreground col-span-2 md:col-span-1 relative " +
          (showCenterPanel ? "hidden md:flex" : "flex")
        }
      >
        <Outlet />
        {/* Resize Handle */}
        <div className="resize-handle z-[60]" onMouseDown={handleMouseDown} />
      </div>

      {/* Center Panel */}
      <div
        className={
          "flex-col min-w-0 relative overflow-hidden col-span-full md:col-span-1" +
          (activeConvId ? " flex bg-chat" : " hidden md:flex bg-muted")
        }
        // Files dragged in from outside, not things dragged within the page.
        onDragEnter={(event) =>
          event.dataTransfer.types.includes("Files") && setIsHoveringFiles(true)
        }
        // Dropped where nothing takes them, the browser would open them.
        onDragOver={(event) =>
          event.dataTransfer.types.includes("Files") && event.preventDefault()
        }
        onDrop={(event) => {
          if (event.dataTransfer.types.includes("Files"))
            event.preventDefault();
          setIsHoveringFiles(false);
        }}
      >
        {activeConvId ? (
          <>
            {/* A publication's files are its post's, chosen before it opens. */}
            {isHoveringFiles && !inPublication && (
              <FilePicker setHovering={setIsHoveringFiles} />
            )}
            <FilePreviewer />
            <ChatHeader />
            <Chat />
            {!unpublished && <ChatFooter />}
          </>
        ) : (
          <div className="flex gap-[32px] items-center justify-center h-full">
            {!activeOrgId && (
              <ActionCard
                icon={<Building2 className="w-[24px] h-[24px]" />}
                title={t("Crear organización")}
                to="/settings/organization/new"
              />
            )}
            {activeOrgId && (
              <>
                {!hasAiAgents && (
                  <ActionCard
                    icon={<Bot className="w-[24px] h-[24px]" />}
                    title={t("Crear agente")}
                    to="/agents/new"
                  />
                )}
                {hasAiAgents && (
                  <ActionCard
                    icon={<MessageSquarePlus className="w-[24px] h-[24px]" />}
                    title={t("Iniciar conversación")}
                    to="/conversations/new"
                  />
                )}
                <ActionCard
                  icon={<Settings className="w-[24px] h-[24px]" />}
                  title={t("Configurar WhatsApp")}
                  to="/integrations/whatsapp/new"
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
