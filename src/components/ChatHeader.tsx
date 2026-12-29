import { usePublication } from "@/hooks/usePublication";
import { formatPhoneNumber, nameInitials } from "@/utils/FormatUtils";
import Avatar from "./Avatar";
import useBoundStore from "@/stores/useBoundStore";
import { useTranslation } from "@/hooks/useTranslation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import {
  contactHandle,
  contactPicture,
  senderHandle,
  useContactAddress,
} from "@/queries/useContactsAddresses";
import { useMediaUrl } from "@/queries/useStoredImage";
import { useContactName } from "@/queries/useContacts";
import {
  contactName,
  type InstagramContactAddressExtra,
  type TikTokContactAddressExtra,
  peerAddress,
} from "@/supabase/client";
import { CHAT_TYPE_ICONS } from "@/utils/chatTypes";
import { useCommentCount } from "@/queries/useCommentCount";
import { useAccountsByKey } from "./AccountFilter";
import { accountLabel } from "./ConnectionIssue";
import { accountKey } from "@/hooks/useChatRows";

export default function Header() {
  const navigate = useNavigate();

  const activeConvId = useBoundStore((state) => state.ui.activeConvId);

  const conversation = useBoundStore((state) =>
    state.chat.conversations.get(state.ui.activeConvId || ""),
  );

  const service = conversation?.service;
  // Only a direct chat is with a contact: its address IS the peer's. See
  // peerAddress.
  const peer = peerAddress(conversation);
  const isGroup = conversation?.type === "group";

  const { data: contactAddress } = useContactAddress(
    conversation?.organization_address,
    service,
    peer,
  );
  const personName = useContactName(
    service && peer
      ? { service, address: peer, extra: contactAddress?.extra }
      : null,
  );

  // Instagram and TikTok contacts both read as @username.
  const publication = usePublication(conversation);
  const { data: comments } = useCommentCount(conversation);
  const accounts = useAccountsByKey();
  const account = conversation && accounts.get(accountKey(conversation));
  const igExtra =
    service === "instagram" || service === "tiktok"
      ? (contactAddress?.extra as
          | InstagramContactAddressExtra
          | TikTokContactAddressExtra
          | null)
      : null;
  // A publication's is its post's image.
  const picture = useMediaUrl(
    publication ? publication.image : contactPicture(contactAddress),
    true,
  );

  // Nearest name first: the contact a member keeps (see useContactName), the
  // address-book entry (saved name over push name, see contactName), then the
  // conversation. A group or channel finds no entry, so its subject wins by
  // falling through.
  const convName =
    publication?.name ||
    personName ||
    contactName(contactAddress?.extra) ||
    (igExtra?.username ? `@${igExtra.username}` : undefined) ||
    conversation?.name ||
    // An id tells nothing where the service gives a number or a username.
    (service === "telegram" && contactAddress
      ? contactHandle(contactAddress)
      : undefined);

  const address = conversation?.address;

  // Nameless: show the address. Only a peer's address is a phone number worth
  // formatting — a group or channel addresses a container, not a person.
  const displayName =
    convName ||
    (peer && service ? senderHandle(service, peer, null) : address) ||
    "?";

  const convInitials = nameInitials(convName || "?");
  const KindIcon = publication && CHAT_TYPE_ICONS[publication.kind];

  const { translate: t } = useTranslation();

  if (!activeConvId) {
    return null;
  }

  return (
    <div className="header border-b border-border bg-background z-30 shadow-md">
      {/* Back button */}
      <button
        className="mr-4 md:hidden"
        title={t("Volver")}
        onClick={() => navigate({ hash: undefined })}
      >
        <ArrowLeft className="w-[24px] h-[24px] text-foreground" />
      </button>

      {/* Contact info */}
      <div className="profile-picture pr-[15px]">
        <Avatar
          src={picture}
          fallback={
            KindIcon ? (
              <KindIcon className="h-[18px] w-[18px] text-muted-foreground" />
            ) : (
              convInitials
            )
          }
          square={!!publication}
          size={40}
          className="bg-accent text-accent-foreground border border-border text-[16px]"
        />
      </div>
      <div className="info flex flex-col justify-center mr-[12px] truncate">
        <div
          className="text-[16px] text-foreground truncate"
          title={displayName}
        >
          {displayName}
        </div>
        <div className="text-[13px] text-muted-foreground truncate">
          {/* A publication: what it is, on which account, how many comments
              it has (a story takes none: its replies are DMs), and where it
              is. A new post says only its account: the rest is being chosen. */}
          {publication &&
            [
              publication.post && publication.label,
              account && accountLabel(account),
              publication.post &&
                publication.kind !== "story" &&
                comments !== undefined &&
                `${comments} ${comments === 1 ? t("comentario") : t("comentarios")}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          {publication?.url && (
            <>
              {" · "}
              <a
                href={publication.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {service === "tiktok"
                  ? t("Ver en TikTok")
                  : t("Ver en Instagram")}
                <ExternalLink className="inline h-[12px] w-[12px] ml-[3px] -mt-[2px]" />
              </a>
            </>
          )}
          {isGroup && t("Grupo")}
          {(service === "whatsapp" || service === "whatsapp-web") &&
            peer &&
            formatPhoneNumber(peer)}
          {(service === "instagram" || service === "tiktok") &&
            igExtra?.username &&
            `@${igExtra.username}`}
          {service === "telegram" &&
            contactAddress &&
            contactHandle(contactAddress)}
        </div>
      </div>

      {/* Options button - Hidden, does nothing yet. */}
      <div className="options flex justify-end w-full hidden">
        <button className="p-[8px] ml-[10px] rounded-full active:bg-gray-icon-bg">
          <svg className="w-[24px] h-[24px] text-foreground">
            <use href="/icons.svg#options" />
          </svg>
        </button>
      </div>
    </div>
  );
}
