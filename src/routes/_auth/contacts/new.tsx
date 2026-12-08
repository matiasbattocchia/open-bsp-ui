import { createFileRoute } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import ContactForm from "@/components/ContactForm";
import { useTranslation } from "@/hooks/useTranslation";
import { useContactAddress } from "@/queries/useContactsAddresses";
import { entryOf } from "@/queries/useContacts";
import { contactName } from "@/supabase/client";
import type { Database } from "@/supabase/db_types";

type Service = Database["public"]["Enums"]["service"];

// `address`: the contact address (an addressId) the contact starts from, with
// its name and itself as the first address.
export const Route = createFileRoute("/_auth/contacts/new")({
  validateSearch: (search): { address?: string } => ({
    address: typeof search.address === "string" ? search.address : undefined,
  }),
  component: NewContact,
});

function NewContact() {
  const { translate: t } = useTranslation();
  const { address: from } = Route.useSearch();
  const [service, orgAddress, ...rest] = from?.split("~") ?? [];
  const { data: row, isLoading } = useContactAddress(
    orgAddress,
    service as Service | undefined,
    rest.join("~") || undefined,
  );

  // The form takes its first values once: wait for the address it starts from.
  if (from && isLoading) return null;

  return (
    <>
      <SectionHeader title={t("Nuevo contacto")} />
      <ContactForm
        initial={
          row
            ? { name: contactName(row.extra) ?? "", addresses: [entryOf(row)] }
            : undefined
        }
      />
    </>
  );
}
