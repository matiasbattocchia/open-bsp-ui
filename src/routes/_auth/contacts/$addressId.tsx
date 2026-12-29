import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  contactBio,
  contactHandle,
  contactPhone,
  contactUsername,
  useContactAddress,
  useContactsAddresses,
  useDeleteContactAddress,
} from "@/queries/useContactsAddresses";
import { useCurrentAgent } from "@/queries/useAgents";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import CopyButton from "@/components/CopyButton";
import { ContactPicture, PersonAvatar } from "@/components/ContactAvatar";
import SectionItem from "@/components/SectionItem";
import SearchBar from "@/components/SearchBar";
import {
  contactPictures,
  contactsHolding,
  entryOf,
  useContacts,
  useUpdateContact,
} from "@/queries/useContacts";
import { keyTitle, useAccountsByKey } from "@/components/AccountFilter";
import { accountKey } from "@/hooks/useChatRows";
import useBoundStore from "@/stores/useBoundStore";
import { openConversation } from "@/utils/ConversationUtils";
import { type ContactAddressRow, contactName } from "@/supabase/client";
import { formatPhoneNumber, isIncludedIn } from "@/utils/FormatUtils";
import type { Database } from "@/supabase/db_types";

type Service = Database["public"]["Enums"]["service"];

// The row's PK within the org, as one path segment. Safe to join on "~":
// services are a closed set and no service mints addresses containing it.
export function addressId(
  row: Pick<ContactAddressRow, "service" | "organization_address" | "address">,
): string {
  return [row.service, row.organization_address, row.address].join("~");
}

// The services whose direct chat with a contact is addressed to them. Slack's
// is a DM channel of its own (D…), not the user (U…).
const CHAT_BY_ADDRESS: Service[] = [
  "whatsapp",
  "whatsapp-web",
  "instagram",
  "tiktok",
  "telegram",
];

export const Route = createFileRoute("/_auth/contacts/$addressId")({
  component: ContactDetail,
});

function ContactDetail() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { addressId } = Route.useParams();
  const [service, orgAddress, ...rest] = addressId.split("~");
  const address = rest.join("~");
  const activeOrgId = useBoundStore((state) => state.ui.activeOrgId);
  const byKey = useAccountsByKey();

  const { data: entry } = useContactAddress(
    orgAddress,
    service as Service,
    address,
  );
  const { data: contacts } = useContacts();
  const { data: agent } = useCurrentAgent();
  const isAdmin = ["admin", "owner"].includes(agent?.role || "");
  const erase = useDeleteContactAddress();
  // Choosing the contact to add the address to.
  const [picking, setPicking] = useState(false);

  if (!entry) return null;

  const name = contactName(entry.extra);
  const username = contactUsername(entry);
  const phone = contactPhone(entry);
  const bio = contactBio(entry);
  const key = accountKey(entry);

  // The chat with them, as it is, else a new one their first message starts.
  const openChat = async () => {
    if (!activeOrgId) return;
    const convId = await openConversation({
      organization_id: activeOrgId,
      organization_address: entry.organization_address,
      service: entry.service,
      address: entry.address,
      name: name || contactHandle(entry),
    });
    void navigate({ hash: convId });
  };

  return (
    <>
      <SectionHeader
        title={name || contactHandle(entry)}
        onDelete={() =>
          erase.mutate(entry, {
            onSuccess: () =>
              navigate({ to: "/contacts", hash: (prevHash) => prevHash! }),
          })
        }
        deleteDisabled={!isAdmin}
        deleteDisabledReason={t("Requiere permisos de administrador")}
        deleteLoading={erase.isPending}
        deleteConfirmName={name || contactHandle(entry)}
        deleteWarning={t(
          "Se borra el contacto con todos sus mensajes en esta cuenta, también los de grupos y sus comentarios. No se puede deshacer.",
        )}
      />

      <SectionBody>
        <ContactPicture row={entry} />
        <form>
          {name && (
            <label>
              <div className="label">{t("Nombre")}</div>
              <input type="text" className="text" value={name} readOnly />
            </label>
          )}

          {username && (
            <label>
              <div className="label">{t("Usuario")}</div>
              <div className="flex items-center gap-2">
                <input type="text" className="text" value={username} readOnly />
                <CopyButton value={username} />
              </div>
            </label>
          )}

          {phone && (
            <label>
              <div className="label">{t("Teléfono")}</div>
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  className="text"
                  value={formatPhoneNumber(phone)}
                  readOnly
                />
                <CopyButton value={`+${phone}`} />
              </div>
            </label>
          )}

          {bio && (
            <label>
              <div className="label">
                {entry.service === "instagram"
                  ? t("Biografía")
                  : t("Acerca de")}
              </div>
              <textarea className="text" value={bio} readOnly />
            </label>
          )}

          <label>
            <div className="label">{t("ID de cuenta")}</div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                className="text"
                value={entry.address}
                readOnly
              />
              <CopyButton value={entry.address} />
            </div>
          </label>

          <label>
            <div className="label">{t("Cuenta")}</div>
            <input
              type="text"
              className="text"
              value={keyTitle(key, byKey.get(key))}
              readOnly
            />
          </label>
        </form>

        <ContactsOf
          row={entry}
          picking={picking}
          onPicked={() => setPicking(false)}
        />
      </SectionBody>

      <SectionFooter>
        <div className="flex gap-[12px]">
          <button
            type="button"
            className="secondary flex-1"
            onClick={() =>
              navigate({
                to: "/contacts/new",
                search: { address: addressId },
                hash: (prevHash) => prevHash!,
              })
            }
          >
            {t("Crear contacto")}
          </button>
          {!!contacts?.length && (
            <button
              type="button"
              className="secondary flex-1"
              onClick={() => setPicking(!picking)}
            >
              {t("Agregar a contacto")}
            </button>
          )}
        </div>
        {CHAT_BY_ADDRESS.includes(entry.service) && (
          <button
            type="button"
            className="primary"
            onClick={() => void openChat().catch(console.error)}
          >
            {t("Enviar mensaje")}
          </button>
        )}
      </SectionFooter>
    </>
  );
}

/**
 * The contacts that hold this address, each opening its page, and while
 * `picking`, the contacts it can be added to.
 */
function ContactsOf({
  row,
  picking,
  onPicked,
}: {
  row: ContactAddressRow;
  picking: boolean;
  onPicked: () => void;
}) {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { data: contacts } = useContacts();
  const updateContact = useUpdateContact();
  const [term, setTerm] = useState("");
  // The addresses as the contacts list reads them, where a contact finds its
  // picture as the list shows it.
  const { data: rows = [] } = useContactsAddresses({ search: "" });
  const pictureOf = contactPictures([row, ...rows]);

  const holding = contactsHolding(contacts, row);
  const choices = (contacts ?? [])
    .filter(
      (contact) =>
        !holding.includes(contact) && isIncludedIn(term.trim(), contact.name),
    )
    .slice(0, 5);

  const open = (contactId: string) =>
    navigate({
      to: "/contacts/people/$contactId",
      params: { contactId },
      hash: (prevHash) => prevHash!,
    });

  if (!holding.length && !picking) return null;

  return (
    <div className="mt-[24px]">
      <div className="label pl-[10px]">{t("Contacto")}</div>

      {holding.map((contact) => (
        <SectionItem
          key={contact.id}
          title={contact.name}
          description={contact.notes ?? undefined}
          aside={<PersonAvatar name={contact.name} row={pictureOf(contact)} />}
          onClick={() => void open(contact.id)}
        />
      ))}

      {picking && (
        <div className="pt-[4px]">
          <SearchBar
            value={term}
            onChange={setTerm}
            placeholder={t("Buscar contactos")}
            size="small"
            autoFocus
            className="pl-[10px] pb-[8px] flex"
          />
          {choices.map((contact) => (
            <SectionItem
              key={contact.id}
              title={contact.name}
              description={contact.notes ?? undefined}
              aside={
                <PersonAvatar name={contact.name} row={pictureOf(contact)} />
              }
              disabled={updateContact.isPending}
              onClick={() =>
                updateContact.mutate(
                  {
                    id: contact.id,
                    addresses: [...contact.addresses, entryOf(row)],
                  },
                  {
                    onSuccess: () => {
                      onPicked();
                      void open(contact.id);
                    },
                  },
                )
              }
            />
          ))}
          {!choices.length && (
            <div className="pl-[10px] py-[8px] text-[14px] text-muted-foreground">
              {t("Sin resultados para")} "{term}"
            </div>
          )}
        </div>
      )}
    </div>
  );
}
