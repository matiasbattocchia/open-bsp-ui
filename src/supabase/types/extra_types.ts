//===================================
// Mirrored from open-bsp-api/.../_shared/types/extra_types.ts
//
// To re-sync: paste the API file over this one, then re-apply each line tagged
// `// @ui-divergence` below (run `scripts/check-type-sync.sh` to list them).
// Pure UI-only additions (no API counterpart) live in ./ui_types.ts.
//===================================

// @ui-divergence: declare SQLToolConfig here instead of importing it. The API
// infers it from a zod schema in a server-only module (agent-client/tools/sql)
// that the UI does not vendor; this is that schema in plain TS.
export type SQLToolConfig =
  | { driver: "libsql"; url: string; token?: string }
  | {
      driver: "postgres" | "mysql";
      host: string;
      port?: number;
      user?: string;
      password?: string;
      database?: string;
    };

export type Memory = {
  [key: string]: string | undefined | Memory;
};

export type PreprocessingConfig = {
  mode?: "active" | "inactive";
  /** A Google model; on our key, one offered for media (useCreditModels). */
  model?: string;
  // @ui-divergence: the form's place for the vault's key (OrganizationVault),
  // as extra refuses it.
  api_key?: string;
  language?: string;
  extra_prompt?: string;
};

export type OrganizationExtra = {
  media_preprocessing?: PreprocessingConfig;
  error_messages_direction?: "internal" | "outgoing";
  // Days messages and logs are kept, a whole number from 1 to 365. Absent
  // keeps them, which only the system sets: an update can't remove it.
  retention_days?: number | null;
};

export type WhatsAppOrganizationAddressExtra = {
  waba_id?: string;
  business_id?: string;
  phone_number?: string;
  verified_name?: string;
  flow_type?: "only_waba" | "new_phone_number" | "existing_phone_number";
  callback_url?: string | null;
  verify_token?: string | null;
  // The onboarding link (onboarding_tokens.id) it last connected through;
  // null or absent when a member connected it in the app. Every signup writes
  // it. The link may be deleted since, and the account still says it came by
  // one.
  onboarding_token_id?: string | null;
  // How many days of its past messages a number of the WhatsApp Business app
  // brought when it connected, 0 being none. Absent on one connected before it
  // was asked, which brought all Meta had.
  history_days?: number;
  // What WhatsApp shows of the account, read when it connects and daily
  // since: the Business Profile API's on the Cloud API, the bridge's read on
  // whatsapp-web (also when WhatsApp says the account's picture or about
  // changed).
  profile?: WhatsAppBusinessProfile | WhatsAppWebProfile;
  // whatsapp-web only: the name its person goes by, read with the profile.
  name?: string;
};

// A Cloud API number's business profile, as the Business Profile API says it.
export type WhatsAppBusinessProfile = {
  about?: string;
  description?: string;
  address?: string;
  email?: string;
  websites?: string[];
  vertical?: string;
  picture?: string; // the picture as stored (internal://)
  read_at: string; // ISO
};

export type InstagramOrganizationAddressExtra = {
  ig_user_id?: string;
  username?: string;
  name?: string;
  biography?: string;
  // The service's link to the picture, which expires within days.
  profile_picture_url?: string;
  // The picture as stored (internal://), kept at each profile read.
  picture?: string;
  // ISO; the profile's last read: at connect, then daily on the refresh sweep.
  profile_read_at?: string;
  token_expires_at?: string; // ISO; when the long-lived token expires
  token_refreshed_at?: string; // ISO; last successful refresh (or initial issue)
  scopes?: string[]; // granted permissions
  // What the login asked for when the account last connected (absent from an
  // account connected before it was kept: what it granted stands for it);
  // one asked for and not granted was declined.
  requested_scopes?: string[];
  // What the login asks for now and did not ask then: connecting again
  // grants it. Marked by the token sweep; a login clears it.
  new_scopes?: string[];
  // The onboarding link (onboarding_tokens.id) it last connected through;
  // null or absent when a member connected it in the app. Every signup writes
  // it. The link may be deleted since, and the account still says it came by
  // one.
  onboarding_token_id?: string | null;
  // The confirmation code Meta was given when the account's owner asked for
  // their data to be deleted: the status URL finds the request by it. Gone
  // when the account is connected again.
  deletion_code?: string;
};

// address = the account's open_id. The access token lives 24 hours, the
// refresh token a year.
export type TikTokOrganizationAddressExtra = {
  open_id?: string;
  username?: string;
  name?: string; // display name
  biography?: string; // TikTok's bio_description
  // The service's link to the picture, which expires within days.
  profile_picture_url?: string;
  // The picture as stored (internal://), kept at each profile read.
  picture?: string;
  // ISO; the profile's last read: at connect, then daily on the refresh sweep.
  profile_read_at?: string;
  token_expires_at?: string; // ISO
  refresh_token_expires_at?: string; // ISO
  token_refreshed_at?: string; // ISO; last successful refresh (or initial issue)
  scopes?: string[]; // granted scopes
  // What the login asked for when the account last connected (absent from an
  // account connected before it was kept: what it granted stands for it);
  // one asked for and not granted was declined.
  requested_scopes?: string[];
  // What the login asks for now and did not ask then: connecting again
  // grants it. Marked by the token sweep; a login clears it.
  new_scopes?: string[];
  // The onboarding link (onboarding_tokens.id) it last connected through;
  // null or absent when a member connected it in the app. Every signup writes
  // it. The link may be deleted since, and the account still says it came by
  // one.
  onboarding_token_id?: string | null;
};

// organizations_addresses.issue: what the service broke, when it was the
// service and not a member — a WhatsApp Web device logged out or barred, a
// token that died, a WhatsApp Business account Meta unshared, deleted,
// flagged, disabled, restricted or locked — or another organization
// connecting the account since (moved). Over once `until` has passed.
export type OrganizationAddressIssue = {
  reason:
    | "logged_out"
    | "banned"
    | "expired"
    | "removed"
    | "offboarded"
    | "deleted"
    | "violation"
    | "restricted"
    | "locked"
    | "moved"
    | "replaced" // whatsapp-web: another connection took the session over
    | "outdated" // whatsapp-web: WhatsApp refuses the bridge's client
    | "payment"; // whatsapp: Meta refuses its paid messages for its billing
  until?: string; // ISO; when a ban or a restriction lifts
  detail?: string; // the provider's word for it, e.g. a violation's type (SCAM)
  url?: string; // where the provider says to fix it (payment: Meta's billing)
};

// Slack has two row shapes: the workspace anchor (address = team id,
// agent_id null) and per-member identities (address = `${team}:${user}`,
// agent_id set) — the latter's vault holds the member's xoxp user token.
export type SlackOrganizationAddressExtra = {
  // anchor
  team_name?: string;
  enterprise_id?: string | null;
  bot_user_id?: string;
  bot_scopes?: string; // comma-separated granted bot scopes
  // personal
  team_id?: string;
  slack_user_id?: string;
  expires_at?: string; // ISO; rotated-token expiry
  scopes?: string; // comma-separated granted user scopes
  // Both: what the install asked for (the bot's on the anchor, the member's
  // here). Slack grants it all or nothing.
  requested_scopes?: string[];
  // What the install asks for now and did not ask then: installing again
  // grants it. Marked by the token sweep; an install clears it.
  new_scopes?: string[];
};

// The address is the account's user id on Telegram.
export type TelegramOrganizationAddressExtra = {
  phone_number?: string; // digits, without the +
  // What Telegram shows of the account, as the bridge reads it when it
  // connects, daily since, and when Telegram says it changed.
  name?: string;
  username?: string; // without the @
  profile?: TelegramProfile;
};

// A vault column as it reads: `true` for each value held, at its place.
export type VaultKeys<T> = {
  [K in keyof T]?: NonNullable<T[K]> extends string
    ? true
    : VaultKeys<NonNullable<T[K]>>;
};

// A vault column as it is written, merging: a string sets a value, null
// removes it, `true` keeps the value held, and an object merges into the one
// held. null for the whole column removes them all.
export type VaultWrite<T> = {
  [K in keyof T]?: NonNullable<T[K]> extends string
    ? T[K] | null | true
    : VaultWrite<NonNullable<T[K]>> | null;
};

// agents.decrypted_vault: an AI agent's secrets. A tool's are under its
// label, and go with it. Read when selected, by admins and owners.
export type AgentVault = {
  // The provider's key (absent: ours, and the agent's use is billed).
  api_key?: string;
  tools?: Record<string, AgentToolVault>;
};

// An agent's tool's secrets: the headers of an MCP server or HTTP client, a
// SQL database's password or token.
export type AgentToolVault = {
  headers?: Record<string, string>;
  password?: string;
  token?: string;
};

// organizations.decrypted_vault: the organization's secrets. Read when
// selected, by admins and owners.
export type OrganizationVault = {
  media_preprocessing?: {
    // The Google key (absent: ours, and preprocessing is billed).
    api_key?: string;
  };
};

// webhooks.decrypted_vault: the owner's token, and the signing secrets
// OpenBSP makes. Read when selected, by owners.
export type WebhookVault = {
  token?: string;
  signing_secret?: string;
  previous_signing_secret?: string;
};

// api_keys.decrypted_vault: the key, which OpenBSP makes at insert and never
// changes. Read when selected, by owners.
export type ApiKeyVault = {
  key?: string;
};

// organizations_addresses.decrypted_vault: the account's credentials, kept in
// Supabase Vault. Read when selected (`select("*, decrypted_vault")`), and
// only by owners: null for everyone else, and on a member's personal account.
export type OrganizationAddressVault = {
  access_token?: string;
  refresh_token?: string;
};

// Union — the column accepts either shape; consumers narrow via the row's
// `service` column (or via a cast at service-specific read sites).
export type OrganizationAddressExtra =
  | WhatsAppOrganizationAddressExtra
  | InstagramOrganizationAddressExtra
  | SlackOrganizationAddressExtra
  | TikTokOrganizationAddressExtra
  | TelegramOrganizationAddressExtra;

/**
 * Only the service role writes this on every service but `local` — RLS grants
 * members no UPDATE on conversations elsewhere (see 05-03), which is what lets
 * ingestor-owned facts share the bag with cosmetic ones.
 *
 * The channel's SHAPE is not here: it is the `type` column, in one
 * cross-service vocabulary (direct/multiple/group/channel/broadcast).
 */
export type ConversationExtra = {
  memory?: Memory;
  /**
   * UI preferences, org-wide — which is not what they mean. Per-member is
   * where they belong, and not on conversations_agents: rows there GRANT
   * VISIBILITY, so members write that table on `local` alone (05-12), while a
   * preference must be settable on anything you can see. They need a table of
   * their own.
   *
   * `archived` is when a member did it; true or false, as `muted` is, where a
   * bridge says how the account has the chat on its phone.
   */
  archived?: string | boolean;
  pinned?: string;
  muted?: boolean;
  /**
   * A group's, as its bridge says: whether only its admins may write in it,
   * and whether the account is one of them.
   */
  announce?: boolean;
  admin?: boolean;
  /**
   * A member-defined room (`type` = 'direct') with more than two people —
   * Slack's mpim. The arity a mirror service's opaque channel id cannot show;
   * only ever written true, absent means 1:1. `local` never writes it: a
   * roster address carries its own arity.
   */
  is_multiple?: boolean;
  // Slack (service = 'slack'; address = channel id)
  /**
   * Whether our bot is a member of this channel. The whole shared-inbox
   * decision for Slack: the workspace anchor is ownerless, so it is the bot's
   * presence — not the account — that makes a conversation org-visible.
   * Absent means absent (fail closed), so the webhook writes it on every
   * conversation it creates, including `false`.
   */
  is_bot_member?: boolean;
  /** Slack channel archived. Named apart from the `archived` UI preference above. */
  channel_archived?: boolean;
  topic?: string;
  purpose?: string;
  /** im only: the counterpart Slack user id */
  user?: string;
  // TikTok (service = 'tiktok'; address = the customer's unique_identifier)
  /** The conversation's id at TikTok, which sends address. */
  tiktok_conversation_id?: string;
};

export type WhatsAppContactAddressExtra = {
  name?: string;
  username?: string;
  phone_number?: string;
  bsuid?: string;
  address_type?: "phone" | "bsuid";
  synced?: {
    // if the contact address was synced from WhatsApp
    name: string;
    action: "add" | "remove";
  };
  replaces_address?: string;
  replaced_by_address?: string;
  // whatsapp-web only: what WhatsApp says of the person, as the bridge read it.
  profile?: WhatsAppWebProfile;
};

// A person's profile as the whatsmeow bridge posts it, whole at each read:
// every field is present, empty when WhatsApp says nothing of it.
export type WhatsAppWebProfile = {
  about: string;
  verified_name: string; // a business's
  verified_level: string;
  picture_id: string; // WhatsApp's id of the picture
  picture: string; // the picture as stored (internal://)
  lid: string;
  devices: number;
  read_at: string; // ISO
};

// A person's profile as the Telegram bridge posts it, whole at each read.
export type TelegramProfile = {
  about: string;
  // "YYYY-MM-DD", or "--MM-DD" when it says no year; only on an account's own.
  birthday?: string;
  picture_id: string; // Telegram's id of the picture
  picture: string; // the picture as stored (internal://)
  // Telegram's flags of the picture, when there is one: whether the account
  // set it for them itself (personal), and whether they are its contact.
  visibility?: {
    personal: boolean;
    min: boolean;
    contact: boolean;
    mutual: boolean;
  };
  read_at: string; // ISO
};

// The address is the person's user id on Telegram; their number or @handle for
// one the account wrote to by it first.
export type TelegramContactAddressExtra = {
  name?: string;
  username?: string;
  phone_number?: string; // digits, without the +, when Telegram shows it
  // Their id, on a contact whose address is their number or @handle: what
  // comes from the id is filed under this contact.
  user_id?: string;
  profile?: TelegramProfile;
};

export type InstagramContactAddressExtra = {
  name?: string;
  username?: string;
  biography?: string;
  // The service's link to the picture, which expires within days.
  profile_picture_url?: string;
  // The picture as stored (internal://), kept at each profile read.
  picture?: string;
  // ISO timestamp — set on every fetch (success or failure) so the TTL guard
  // suppresses retries until the refresh window elapses.
  name_fetched_at?: string;
  replaces_address?: string;
  replaced_by_address?: string;
};

export type TikTokContactAddressExtra = {
  name?: string; // display name
  username?: string;
  // The service's link to the picture, which expires within days.
  profile_picture_url?: string;
  // The picture as stored (internal://), kept at each profile read.
  picture?: string;
  // ISO timestamp — set on every fetch (success or failure) so the TTL guard
  // suppresses retries until the refresh window elapses.
  name_fetched_at?: string;
};

export type SlackContactAddressExtra = {
  name?: string;
  picture?: string;
  team_id?: string;
  synced?: {
    // directory sync (same trigger mechanism as WhatsApp)
    name: string;
    action: "add" | "remove";
  };
};

// Union — the column accepts either shape; consumers narrow via the row's
// `service` column (or via the per-service Row/Insert aliases below).
export type ContactAddressExtra =
  | WhatsAppContactAddressExtra
  | InstagramContactAddressExtra
  | SlackContactAddressExtra
  | TikTokContactAddressExtra
  | TelegramContactAddressExtra;

// The display name of a contacts_addresses row: the name the user saved in
// the service's address book (synced) wins over the name the contact set for
// themself (push name, profile).
export function contactName(
  extra: ContactAddressExtra | null | undefined,
): string | undefined {
  if (!extra) return undefined;
  const synced = "synced" in extra ? extra.synced : undefined;
  return synced?.name ?? extra.name;
}

// Function tools have a JSON input (data part).
export type LocalFunctionToolConfig = {
  provider: "local";
  type: "function";
  name: string;
};

// Custom tools have a free-grammar input (text part).
export type LocalCustomToolConfig = {
  provider: "local";
  type: "custom";
  name: string;
};

export type LocalSimpleToolConfig =
  | LocalFunctionToolConfig
  | LocalCustomToolConfig;

export type LocalMCPToolConfig = {
  provider: "local";
  type: "mcp";
  label: string; // server label
  config: {
    url: string;
    // @ui-divergence: `product` includes "openbsp" (API: "calendar" | "sheets").
    product?: "calendar" | "sheets" | "openbsp";
    // Kept in the agent's vault under the label (AgentVault), as extra
    // refuses them: agent-client puts them here to run the tool.
    headers?: Record<string, string>;
    allowed_tools?: string[];
    files?: string[];
    email?: string;
  };
};

export type LocalSQLToolConfig = {
  provider: "local";
  type: "sql";
  label: string; // database label
  config: SQLToolConfig;
};

export type LocalHTTPToolConfig = {
  provider: "local";
  type: "http";
  label: string; // client label
  config: {
    // Kept in the agent's vault under the label (AgentVault), as extra
    // refuses them: agent-client puts them here to run the tool.
    headers?: Record<string, string>;
    url?: string;
    methods?: string[];
  };
};

export type LocalSpecialToolConfig = LocalSQLToolConfig | LocalHTTPToolConfig;

export type ToolConfig =
  | LocalSimpleToolConfig
  | LocalSpecialToolConfig
  | LocalMCPToolConfig;

/**
 * A human agent's `extra`: `role` is a column (access control, typed), and
 * invitations are their own table. What is left is what the remote MCP server
 * (mcp/) remembers for the person in this organization.
 */
export type HumanAgentExtra = {
  mcp?: {
    /** When they last chose to work in this organization: the latest wins. */
    picked_at?: string;
    /** created_at of the last message their inbox read here. */
    inbox_cursor?: string;
  };
};

/**
 * agents.issue: an AI agent on its own provider key that its provider fails.
 * Fewer than three failures warn of nothing.
 */
export type AgentIssue = {
  failures: number; // in a row
  error: string; // the last one's, in the provider's words
};

export type AIAgentExtra = {
  /**
   * The persona — "presupuestador metalúrgico" — not an access-control role.
   * It shared the `extra.role` key with the human one until that moved to a
   * column; this is the half that stayed.
   */
  role?: string;
  mode?: "active" | "inactive";
  /**
   * Debounce: how long to wait for the contact to finish typing before
   * answering, so a burst of messages gets one reply. Was an organization
   * setting; it is the agent's own behaviour.
   */
  response_delay_seconds?: number;
  /**
   * Sent once, on the first inbound message of a conversation, before the
   * agent is asked anything. Also was an organization setting — which meant
   * an organization with no AI agent could still greet; now the greeting
   * belongs to whoever would have answered.
   */
  welcome_message?: string;
  description?: string;
  api_url?: string;
  // @ui-divergence: the form's place for the vault's key (AgentVault), as
  // extra refuses it.
  api_key?: string;
  model?: string;
  protocol?: "chat_completions" | "responses";
  max_messages?: number;
  max_tokens?: number;
  thinking?: "minimal" | "low" | "medium" | "high";
  instructions?: string;
  send_inline_files_up_to_size_mb?: number;
  tools?: ToolConfig[];
};
