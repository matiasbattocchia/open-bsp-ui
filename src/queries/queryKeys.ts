type NullableId = string | null | undefined;

/**
 * Detail queries cache the raw Supabase response and unwrap it with `select`,
 * so a mutation has to merge the fresh row into that wrapper — writing a bare
 * row would make `select` read `undefined`.
 */
export type CachedResponse<T> = { data: T; error: null };

export const queryKeys = {
  agents: {
    all: (orgId: NullableId) => [orgId, "agents"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "agents", id] as const,
    current: (orgId: NullableId) => [orgId, "agents", "current"] as const,
  },
  invitations: {
    mine: () => ["invitations", "mine"] as const,
    all: (orgId: NullableId) => [orgId, "invitations"] as const,
  },
  apiKeys: {
    all: (orgId: NullableId) => [orgId, "api_keys"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "api_keys", id] as const,
  },
  contacts: {
    all: (orgId: NullableId) => [orgId, "contacts"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "contacts", id] as const,
  },
  contactsAddresses: {
    all: (orgId: NullableId) => [orgId, "contacts_addresses"] as const,
    list: (
      orgId: NullableId,
      search: string,
      account: NullableId,
      limit: number,
    ) => [orgId, "contacts_addresses", "list", search, account, limit] as const,
    // The addresses a contact's entries are, by the entries' keys.
    matching: (orgId: NullableId, keys: string[]) =>
      [orgId, "contacts_addresses", "matching", keys] as const,
    // contacts_addresses PK is (organization_id, organization_address,
    // service, address): an entry belongs to ONE connection's address book,
    // and the same phone digits may exist under whatsapp AND whatsapp-web.
    addressDetail: (
      orgId: NullableId,
      orgAddress: NullableId,
      service: NullableId,
      address: NullableId,
    ) => [orgId, "contacts_addresses", orgAddress, service, address] as const,
  },
  organizations: {
    all: () => ["organizations"] as const,
    detail: (id: NullableId) => ["organizations", id] as const,
    vault: (id: NullableId) => ["organizations", id, "vault"] as const,
    addresses: (orgId: NullableId) =>
      [orgId, "organizations_addresses"] as const,
    addressDetail: (orgId: NullableId, address: NullableId) =>
      [orgId, "organizations_addresses", address] as const,
  },
  webhooks: {
    all: (orgId: NullableId) => [orgId, "webhooks"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "webhooks", id] as const,
  },
  onboardingTokens: {
    all: (orgId: NullableId, service: string) =>
      [orgId, "onboarding_tokens", service] as const,
  },
  // The services a bridge holds: whatsapp-web and telegram.
  bridge: {
    pairing: (orgId: NullableId, service: string, sessionId: NullableId) =>
      [orgId, "bridge", service, "pairing", sessionId] as const,
    health: (orgId: NullableId, service: string, address: NullableId) =>
      [orgId, "bridge", service, "health", address] as const,
  },
  // The chats a search finds, by the addresses of the people it names.
  chatSearch: (orgId: NullableId, term: string, peers: string[]) =>
    [orgId, "chat_search", term, peers] as const,
  testScopes: (service: string) => ["test_scopes", service] as const,
  textLimit: (service: NullableId, type: string) =>
    ["text_limit", service, type] as const,
  // A publication's comments, counted again as the store holds more of them.
  commentCount: (orgId: NullableId, convId: NullableId, held: number) =>
    [orgId, "comment_count", convId, held] as const,
  billing: {
    products: () => ["billing", "products"] as const,
    plans: () => ["billing", "plans"] as const,
    tiers: () => ["billing", "tiers"] as const,
    models: () => ["billing", "models"] as const,
    // Everything an organization reads of its billing.
    all: (orgId: NullableId) => [orgId, "billing"] as const,
    allUsage: (orgId: NullableId) => [orgId, "billing", "usage"] as const,
    usage: (orgId: NullableId, interval: string, since?: string) =>
      [orgId, "billing", "usage", interval, since] as const,
    subscription: (orgId: NullableId) =>
      [orgId, "billing", "subscription"] as const,
    tierLimits: (orgId: NullableId) =>
      [orgId, "billing", "tier_limits"] as const,
    planProducts: (orgId: NullableId) =>
      [orgId, "billing", "plan_products"] as const,
    scheduledChange: (orgId: NullableId) =>
      [orgId, "billing", "scheduled_change"] as const,
    account: (orgId: NullableId) => [orgId, "billing", "account"] as const,
    invoices: (orgId: NullableId) => [orgId, "billing", "invoices"] as const,
    upcomingInvoice: (orgId: NullableId) =>
      [orgId, "billing", "upcoming_invoice"] as const,
    upgradeInvoice: (orgId: NullableId, planId: string) =>
      [orgId, "billing", "upgrade_invoice", planId] as const,
  },
  metrics: {
    all: (orgId: NullableId) => [orgId, "metrics"] as const,
    // An account's values from a day on (see newest_metrics), by what is
    // asked of them: its days, its totals, its posts, its audience.
    account: (
      orgId: NullableId,
      account: NullableId,
      part: string,
      since?: string,
    ) => [orgId, "metrics", account, part, since] as const,
    // One publication's post, as last read.
    post: (orgId: NullableId, convId: NullableId) =>
      [orgId, "metrics", "post", convId] as const,
  },
  media: {
    // A stored file by its internal uri, which names its organization.
    file: (uri: NullableId) => ["media", uri] as const,
  },
  messages: {
    // A message a reply quotes, by its re_message_id, when the chat has not
    // loaded it.
    quoted: (
      orgId: NullableId,
      organizationAddress: string,
      service: string,
      ref: NullableId,
    ) =>
      [orgId, "messages", "quoted", organizationAddress, service, ref] as const,
  },
};
