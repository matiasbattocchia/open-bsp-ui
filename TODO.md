# TODO

> Internal tracking file for UI polish items. Core functionality is production-ready.

## Before Product Hunt Launch

- [x] (enhancement) Translations

- [x] (feat) Templates

- [x] (enhancement) Media messages colors

## General

- [x] (feat) Users onboard their own clients flow (add org address without giving access to org)

- [x] (enhancement) Free AI providers API keys instructions (in the UI)

- [ ] (enhancement) Auth headers / tokens
  - Webhooks -> token, the back prepends Bearer
  - API keys -> confusing: Supa client vs cURL / Supa API vs Edge Functions
  - HTTP tool -> front sets the auth header but says "token" in the UI
  - MCP tool -> same
  - SQL tool (Turso) -> ok

- [x] (enhancement) Test conversation names

- [x] (feat) Respond to invitation

- [ ] (enhancement) Eliminated agent messages display name
  - Deleting an agent sets `messages.agent_id` to null (`on delete set null`): the author is gone, so the fix starts in the API (soft-delete agents, or keep the name on the message)

- [ ] (enhancement) Display form errors (like in /templates)

- [ ] (enhancement) Not found section message for conversations, contacts, etc. (like in /templates)
  - Lists have empty states (chats, contacts search); detail routes (contact, agent, webhook, API key, member) still show nothing for an unknown id

- [ ] (enhancement) Loader (spinner or skeleton) for list and detail views (like in /templates)

- [x] (enhancement) Internal messages preview

- [x] (bug) Error internal messages are shown as incoming in test conversations

- [x] (feat) Modals (delete confirmation)
  - Done without modals: the trash arms, a second click deletes; deleting the organization asks for its name typed back

- [x] (feat) Annotator configuration

- [ ] (feat) Client-side cache using IndexedDB
  - `src/utils/IdbUtils.ts` has a message cache (idb-keyval) that nothing uses; only `resetAuthorizedCache` is called

- [x] (enhancement) Hide empty conversations from the chat list

- [x] (enhancement) General feedback / spinner (delete, accept invitation, ...)

- [x] (enhancement) Primary button spinner placement to the left of the text

- [ ] (enhancement) Active conversation or resource in path from another organization
  - The conversation is not in the store
  - Also contacts / contacts_addresses depend on the organization to which the conversation belongs

- [ ] (bug) Google login redirect does not respect hash identifier. It seems Supabase drops it or replaces it with an access token

https://develop.open-bsp-ui.pages.dev/settings/organization/new#access_token=eyJhbGciOiJFU...tQugBjxzngiNVg&expires_at=1767219571&expires_in=3600&provider_token=ya...nw0293&refresh_token=ktzzl77plo42&token_type=bearer

If redirected to organizations/new from this URL, the cancel button returns to SSO

- [ ] (bug) Re-login does not initializes data, needs to refresh

- [ ] (bug) Signing out leaves the loaded chats in memory. The email form (`/login?email=true`) doesn't reload the page, so whoever signs in next on that tab finds them if they are in the same organization. Google and GitHub sign-in do reload it
  - `reset()` (`src/stores/useBoundStore.ts`) is there for this, but nothing calls it, and it leaves the drafts and the archived and pinned state (`membershipExtras`)

- [ ] (enhancement) Display email in member view (should be made available at extra so we don't need RLS to read auth.users)

- [x] (enhancement) Show more... could improve (it counts chars but many new lines can make it show more than expected)
  - Measures the rendered height now

- [x] (feat) Video messages

- [x] (enhancement) Manual contact creation hardcodes `service: "whatsapp"` for new addresses (useCreateContact / useUpdateContact). A manually created contact won't auto-link to a `whatsapp-web` conversation row — add a service selector or infer it. "Same human" linking across services is the backend's `contacts.contact_id` job.
  - A new contact picks the account it belongs to, and takes its service

- [x] (bug) A received location renders as JSON (seed: Fox's chat)
  - Shared contacts too: both show as cards

- [x] (feat) Older messages: scrolling up a chat, or down the list, loads the ones before
  - Comments read in a contact's direct chat still come only with their publication's messages
  - Filters look only in the chats loaded; the search, in all of them, by name, username and number, not by what the messages say

- [ ] (enhancement) WhatsApp Web bridge menus show only their body: the options (`data.options`) and links (`data.links`) don't render (seed: Villager Bank's chat)

- [ ] (enhancement) The chat search can leave active chats out: past 100 results, it keeps the chats created or renamed last, not those with the latest messages (the list says that there may be more)
  - Needs an RPC in the API that orders them by their latest message, campaigns' left out, as the `latest` CTE of `init_data` does. reefshape takes it, in a PR of its own ([thread](https://github.com/matiasbattocchia/open-bsp-ui/pull/22#discussion_r5078133206))

- [ ] (bug) Coming back to an organization that got some 400 messages or more meanwhile leaves chats with their old preview and place, until the list is scrolled to its end
  - `loadOlderChats` (`src/hooks/useOlderChats.ts`) stops at the first window with 10 chats to add. On return, it should go on until it reaches the moment the organization was left

- [ ] (enhancement) Check pull-to-refresh on Android: `overscroll-behavior-y: none` (`src/global.css`) should turn it off, and the installed app has no other way to reload

- [ ] (enhancement) Seed a shared contact: `../open-bsp-api/supabase/seed.sql` has a location but no `contacts` message. It can go in the search RPC's PR
