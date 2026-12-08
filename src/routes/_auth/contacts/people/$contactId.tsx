import { createFileRoute, useNavigate } from "@tanstack/react-router";
import SectionHeader from "@/components/SectionHeader";
import ContactForm from "@/components/ContactForm";
import { useContact, useDeleteContact } from "@/queries/useContacts";

export const Route = createFileRoute("/_auth/contacts/people/$contactId")({
  component: ContactPage,
});

function ContactPage() {
  const navigate = useNavigate();
  const { contactId } = Route.useParams();
  const { data: contact } = useContact(contactId);
  const deleteContact = useDeleteContact();

  if (!contact) return null;

  return (
    <>
      <SectionHeader
        title={contact.name}
        back="/contacts"
        onDelete={() =>
          deleteContact.mutate(contact.id, {
            onSuccess: () =>
              navigate({ to: "/contacts", hash: (prevHash) => prevHash! }),
          })
        }
        deleteLoading={deleteContact.isPending}
      />
      <ContactForm contact={contact} />
    </>
  );
}
