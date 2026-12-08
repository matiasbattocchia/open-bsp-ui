import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";
import {
  contactBio,
  contactHandle,
  contactPhone,
  contactUsername,
  useContactAddress,
} from "@/queries/useContactsAddresses";
import SectionBody from "@/components/SectionBody";
import SectionFooter from "@/components/SectionFooter";
import CopyButton from "@/components/CopyButton";
import { ContactPicture } from "@/components/ContactAvatar";
import { keyTitle, useAccountsByKey } from "@/components/AccountFilter";
import { accountKey } from "@/hooks/useChatRows";
import useBoundStore from "@/stores/useBoundStore";
import { openConversation } from "@/utils/ConversationUtils";
import { type ContactAddressRow, contactName } from "@/supabase/client";
import { formatPhoneNumber } from "@/utils/FormatUtils";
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
      <SectionHeader title={name || contactHandle(entry)} />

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
      </SectionBody>

      {CHAT_BY_ADDRESS.includes(entry.service) && (
        <SectionFooter>
          <button
            type="button"
            className="primary"
            onClick={() => void openChat().catch(console.error)}
          >
            {t("Enviar mensaje")}
          </button>
        </SectionFooter>
      )}
    </>
  );
}

// Members only read contacts: the services file them (contacts_addresses is
// read only). Editing a name and deleting wait for the contacts table, with
// this form; it imports useForm, Button, useDeleteContactAddress,
// useUpdateContactAddress and WhatsAppContactAddressExtra.
/*
function ContactEdit() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { addressId } = Route.useParams();
  const [service, orgAddress, ...rest] = addressId.split("~");
  const address = rest.join("~");

  const { data: entry } = useContactAddress(
    orgAddress,
    service as Service,
    address,
  );
  const deleteAddress = useDeleteContactAddress();
  const updateAddress = useUpdateContactAddress();

  // A synced entry mirrors the service's address book — only the service
  // writes it (RLS refuses member updates and deletes).
  const synced =
    (entry?.extra as WhatsAppContactAddressExtra | null)?.synced?.action ===
    "add";

  const name = contactName(entry?.extra);

  const {
    register,
    handleSubmit,
    formState: { isDirty, isValid },
  } = useForm<{ name: string }>({
    values: { name: name ?? "" },
  });

  return (
    entry && (
      <>
        <SectionHeader
          title={name || t("Sin nombre")}
          onDelete={
            synced
              ? undefined
              : () => {
                  deleteAddress.mutate(entry, {
                    onSuccess: () =>
                      navigate({ to: "..", hash: (prevHash) => prevHash! }),
                  });
                }
          }
          deleteLoading={deleteAddress.isPending}
        />

        <SectionBody>
          <form
            id="contact-form"
            onSubmit={handleSubmit((data) =>
              updateAddress.mutate({
                organization_address: entry.organization_address,
                service: entry.service,
                address: entry.address,
                extra: { name: data.name },
              }),
            )}
          >
            <label>
              <div className="label">
                {t("Nombre")} {synced ? "(" + t("Sincronizado") + ")" : ""}
              </div>
              <input
                type="text"
                className="text"
                placeholder={t("Nombre del contacto")}
                readOnly={synced}
                {...register("name")}
              />
            </label>

            <label>
              <div className="label">{t("Teléfono")}</div>
              <input
                type="tel"
                className="text"
                value={
                  entry.service === "whatsapp" ||
                  entry.service === "whatsapp-web"
                    ? formatPhoneNumber(entry.address)
                    : entry.address
                }
                readOnly
              />
            </label>

            <label>
              <div className="label">{t("Cuenta")}</div>
              <input
                type="text"
                className="text"
                value={
                  entry.service === "whatsapp" ||
                  entry.service === "whatsapp-web"
                    ? formatPhoneNumber(entry.organization_address)
                    : entry.organization_address
                }
                readOnly
              />
            </label>
          </form>
        </SectionBody>

        {!synced && (
          <SectionFooter>
            <Button
              form="contact-form"
              type="submit"
              invalid={!isValid || !isDirty}
              loading={updateAddress.isPending}
              className="primary"
            >
              {t("Actualizar")}
            </Button>
          </SectionFooter>
        )}
      </>
    )
  );
}
*/
