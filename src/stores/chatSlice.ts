import type {
  ConversationAgentExtra,
  ConversationRow,
  MessageRow,
} from "@/supabase/client";
import type { AppState } from "./useBoundStore";
import type { StateCreator } from "zustand";
// @ts-expect-error no type declarations for the core-js-pure submodule
import groupByUntyped from "core-js-pure/actual/object/group-by";

// Object.groupBy, polyfilled — it is not in the ES2022 lib this project targets.
const groupBy = groupByUntyped as <T>(
  items: Iterable<T>,
  keySelector: (item: T, index: number) => string,
) => Partial<Record<string, T[]>>;
import { type MessageRowV0, toV1 } from "@/supabase/messages-v0";

export function timestampDescending(a?: MessageRow, b?: MessageRow) {
  // Valid comparator: returns a signed number and 0 on ties. The previous
  // version returned only -1/1 (never 0), which is non-antisymmetric for equal
  // timestamps and makes V8's sort produce engine-dependent, unstable order.
  const ta = +new Date(a?.timestamp || 0);
  const tb = +new Date(b?.timestamp || 0);
  if (ta !== tb) return tb - ta;

  // Ties are common: WhatsApp delivers whole-second timestamps, and echoed
  // outgoing messages get their ms-disambiguated timestamp overwritten by
  // Meta's second-resolution one. created_at preserves the true insertion
  // order in those cases; id is the final, fully deterministic fallback.
  const ca = +new Date(a?.created_at || 0);
  const cb = +new Date(b?.created_at || 0);
  if (ca !== cb) return cb - ca;

  return (b?.id || "").localeCompare(a?.id || "");
}

/**
 * A message written to go out later: its timestamp is ahead of its row's last
 * change, until the dispatcher sends or fails it. The store keeps these apart
 * (`scheduled`): they date no chat and are no chat's latest message.
 */
export function isScheduled(message: MessageRow) {
  return Date.parse(message.timestamp) > Date.parse(message.updated_at);
}

/**
 * Files rows in the chats they are read in besides their own conversation's,
 * the rule _shared/chat.ts holds on the server: a contact's comment, filed in
 * its post's publication, is read in their direct conversation too, and so is
 * the account's answer under it. Others' comments stay out: Bob's reply under
 * Ana's comment is read in Bob's chat, quoting Ana's.
 *
 * `messages` is the store's map, copied by the caller; the chats' own maps are
 * copied here before they change.
 */
function fileInChats(
  rows: Iterable<MessageRow>,
  conversations: Map<string, ConversationRow>,
  messages: Map<string, Map<string, MessageRow>>,
) {
  const directs = new Map<string, string>();
  for (const [id, conv] of conversations) {
    if (!conv.type || conv.type === "direct") {
      directs.set(
        `${conv.organization_address}|${conv.service}|${conv.address}`,
        id,
      );
    }
  }

  const changed = new Set<string>();

  for (const msg of rows) {
    if (msg.content.kind !== "comment") continue;
    if (conversations.get(msg.conversation_id)?.type !== "publication") {
      continue;
    }

    // An answer is read in the chat of whoever wrote the comment it answers.
    let author = msg.sender_address;
    if (!author && msg.content.re_message_id) {
      for (const m of messages.get(msg.conversation_id)?.values() || []) {
        if (m.external_id === msg.content.re_message_id) {
          author = m.sender_address;
          break;
        }
      }
    }

    const chat =
      author &&
      directs.get(`${msg.organization_address}|${msg.service}|${author}`);
    if (!chat) continue;

    const filed = changed.has(chat)
      ? messages.get(chat)!
      : new Map(messages.get(chat));
    const cachedUpdatedAt = filed.get(msg.id)?.updated_at;
    if (
      cachedUpdatedAt &&
      +new Date(cachedUpdatedAt) > +new Date(msg.updated_at)
    ) {
      continue;
    }
    filed.set(msg.id, msg);
    messages.set(chat, filed);
    changed.add(chat);
  }

  for (const chat of changed) {
    messages.set(
      chat,
      new Map(
        Array.from(messages.get(chat)!.values())
          .sort(timestampDescending)
          .map((msg) => [msg.id, msg]),
      ),
    );
  }
}

export type FileDraft = {
  file: File;
  caption?: string;
};

/** The message a conversation's next message answers, chosen with Reply. */
export type ReplyDraft = { message: MessageRow };

/**
 * When the composer's next message goes out, and the scheduled message it
 * replaces, when it was opened to edit one: sending deletes that one, which
 * is how a scheduled message changes (members never update messages).
 */
export type ScheduleDraft = { at: string; replaces?: MessageRow };

type MediaLoad = {
  blob?: Blob;
  type: "upload" | "download";
  status: "pending" | "loading" | "done" | "error";
  error?: string;
  handledOnce?: boolean;
};

/**
 * How far back a conversation's messages are loaded without holes: from the
 * newest to `before`, or to its first when `done`. The store may hold older
 * ones too, from the initial fetch, with others missing in between.
 */
export type ChatHistory = {
  before?: { timestamp: string; id: string };
  done?: boolean;
  status: "idle" | "loading" | "error";
};

/**
 * How far down an organization's list of chats is loaded: those with a message
 * since `until`, or all of them when `done`.
 */
export type OlderChats = {
  until?: string;
  done?: boolean;
  status: "idle" | "loading" | "error";
};

export type ChatState = {
  conversations: Map<string, ConversationRow>;
  // The caller's own agent id in the active org, and their per-conversation
  // state (conversations_agents.extra rows): archived/pinned/draft.
  ownAgentId: string | null;
  membershipExtras: Map<string, ConversationAgentExtra>;
  messages: Map<string, Map<string, MessageRow>>; // TODO: replace the nested maps with a data structure capable of prefix search (a Trie) - cabra 2024/07/26
  // Per conversation, its messages waiting for their time (isScheduled),
  // soonest first.
  scheduled: Map<string, Map<string, MessageRow>>;
  histories: Map<string, ChatHistory>;
  olderChats: Map<string, OlderChats>;
  textDrafts: Map<string, string>;
  fileDrafts: Map<string, FileDraft[]>;
  replyDrafts: Map<string, ReplyDraft>;
  scheduleDrafts: Map<string, ScheduleDraft>;
  // Per conversation, the comment the composer proposed answering and the
  // member closed (see useReplyTo): it is not proposed again.
  dismissedReplies: Map<string, string>;
  mediaLoads: Map<string, MediaLoad>;
};

export type ChatActions = {
  pushConversations: (convs: ConversationRow[]) => void;
  setOwnAgentId: (agentId: string | null) => void;
  setMembershipExtra: (
    convId: string,
    extra: Partial<ConversationAgentExtra>,
  ) => void;
  pushMembershipExtras: (
    rows: { conversation_id: string; extra: ConversationAgentExtra | null }[],
  ) => void;
  pushMessages: (msgs: MessageRow[]) => void;
  setHistory: (convId: string, history: ChatHistory) => void;
  setOlderChats: (orgId: string, olderChats: OlderChats) => void;
  setMediaLoad: (messageId: string, mediaLoad: MediaLoad) => void;
  setConversationTextDraft: (convId: string, textDraft: string) => void;
  setConversationFileDrafts: (convId: string, drafts: FileDraft[]) => void;
  setConversationReplyDraft: (convId: string, draft?: ReplyDraft) => void;
  setConversationScheduleDraft: (convId: string, draft?: ScheduleDraft) => void;
  // A scheduled message cancelled from here (realtime sends no deletes).
  removeMessage: (messageId: string) => void;
  // A publication cancelled from here, its post with it.
  removeConversation: (convId: string) => void;
  dismissReply: (convId: string, messageId: string) => void;
  setConversationFileDraftCaption: (
    convId: string,
    draftIndex: number,
    caption: string,
  ) => void;
};

export type ChatSlice = ChatState & ChatActions;

// @ts-expect-error partializing the slice creator's state type
export const createChatSlice: StateCreator<Partial<AppState>> = (
  set: (
    partial:
      | AppState
      | Partial<AppState>
      | ((state: AppState) => AppState | Partial<AppState>),
    replace?: boolean,
  ) => void,
) => ({
  conversations: new Map(),
  ownAgentId: null,
  membershipExtras: new Map(),
  messages: new Map(),
  scheduled: new Map(),
  histories: new Map(),
  olderChats: new Map(),
  textDrafts: new Map(),
  fileDrafts: new Map(),
  replyDrafts: new Map(),
  scheduleDrafts: new Map(),
  dismissedReplies: new Map(),
  mediaLoads: new Map(),
  setOwnAgentId: (agentId: string | null) =>
    set((state) => ({ chat: { ...state.chat, ownAgentId: agentId } })),
  setMembershipExtra: (
    convId: string,
    extra: Partial<ConversationAgentExtra>,
  ) =>
    set((state) => {
      const membershipExtras = new Map(state.chat.membershipExtras);
      membershipExtras.set(convId, {
        ...membershipExtras.get(convId),
        ...extra,
      });
      return { chat: { ...state.chat, membershipExtras } };
    }),
  pushMembershipExtras: (
    rows: { conversation_id: string; extra: ConversationAgentExtra | null }[],
  ) =>
    set((state) => {
      const membershipExtras = new Map(state.chat.membershipExtras);
      for (const row of rows) {
        membershipExtras.set(row.conversation_id, row.extra || {});
      }
      return { chat: { ...state.chat, membershipExtras } };
    }),
  pushConversations: (convs: ConversationRow[]) =>
    set((state) => {
      const conversations = new Map(state.chat.conversations);

      for (const conv of convs) {
        // skip push when the cached conv is more recent than the incoming conv
        const cachedUpdatedAt = conversations.get(conv.id)?.updated_at;

        if (
          cachedUpdatedAt &&
          +new Date(cachedUpdatedAt) > +new Date(conv.updated_at)
        ) {
          continue;
        }

        conversations.set(conv.id, conv);
      }

      // A publication or a contact's direct conversation known only now: the
      // comments that arrived before it are filed in their chats.
      const filing = convs.some(
        (conv) =>
          !state.chat.conversations.has(conv.id) &&
          (conv.service === "instagram" || conv.service === "tiktok"),
      );
      const messages = filing
        ? new Map(state.chat.messages)
        : state.chat.messages;
      if (filing) {
        for (const [id, conv] of conversations) {
          if (conv.type === "publication") {
            fileInChats(
              messages.get(id)?.values() || [],
              conversations,
              messages,
            );
          }
        }
      }

      return {
        chat: {
          ...state.chat,
          conversations,
          messages,
        },
      };
    }),
  pushMessages: (msgsMixedVersions: MessageRow[]) =>
    set((state) => {
      const msgs = msgsMixedVersions
        .map((m) =>
          m.content.version === "1" ? m : toV1(m as unknown as MessageRowV0),
        )
        .filter(Boolean) as MessageRow[];

      const messages = new Map(state.chat.messages);

      // A scheduled message waits apart until a version of it that went out
      // (or failed) arrives, and moves it into its chat.
      const scheduled = new Map(state.chat.scheduled);
      const due: MessageRow[] = [];
      for (const msg of msgs) {
        const waiting = scheduled.get(msg.conversation_id);
        if (!isScheduled(msg)) {
          if (waiting?.has(msg.id)) {
            const rest = new Map(waiting);
            rest.delete(msg.id);
            if (rest.size) scheduled.set(msg.conversation_id, rest);
            else scheduled.delete(msg.conversation_id);
          }
          due.push(msg);
          continue;
        }
        const cached = waiting?.get(msg.id);
        if (
          messages.get(msg.conversation_id)?.has(msg.id) ||
          (cached && +new Date(cached.updated_at) > +new Date(msg.updated_at))
        ) {
          continue;
        }
        const next = new Map(waiting);
        next.set(msg.id, msg);
        scheduled.set(
          msg.conversation_id,
          new Map(
            [...next.values()]
              .sort((a, b) => timestampDescending(b, a))
              .map((m) => [m.id, m]),
          ),
        );
      }

      const msgsByConv = groupBy(due, (msg: MessageRow) => msg.conversation_id);

      for (const [convId, convMsgs] of Object.entries(msgsByConv)) {
        /* PART A: Conciliation */
        const messagesByConv = new Map(messages.get(convId));

        for (const msg of convMsgs!) {
          // skip push when the cached msg is more recent than the incoming msg
          const cachedUpdatedAt = messagesByConv.get(msg.id)?.updated_at;

          if (
            cachedUpdatedAt &&
            +new Date(cachedUpdatedAt) > +new Date(msg.updated_at)
          ) {
            continue;
          }

          messagesByConv.set(msg.id, msg);
        }

        /* PART B: Sorting (most recent first) */
        const sortedMessagesByConv = new Map(
          Array.from(messagesByConv.values())
            .sort(timestampDescending)
            .map((msg) => [msg.id, msg]),
        );

        messages.set(convId, sortedMessagesByConv);
      }

      // Pages come newest first: an answer may have loaded before the comment
      // it answers, which says whose chat it is read in.
      const comments = new Map<string, Set<string>>();
      for (const msg of due) {
        if (msg.content.kind !== "comment" || !msg.sender_address) continue;
        if (!msg.external_id) continue;
        const ids = comments.get(msg.conversation_id) ?? new Set();
        comments.set(msg.conversation_id, ids.add(msg.external_id));
      }
      const answers: MessageRow[] = [];
      for (const [convId, ids] of comments) {
        for (const msg of messages.get(convId)?.values() ?? []) {
          const answered = msg.content.re_message_id;
          if (!msg.sender_address && answered && ids.has(answered)) {
            answers.push(msg);
          }
        }
      }

      fileInChats([...due, ...answers], state.chat.conversations, messages);

      return {
        chat: {
          ...state.chat,
          messages,
          scheduled,
        },
      };
    }),
  setHistory: (convId: string, history: ChatHistory) =>
    set((state) => {
      const histories = new Map(state.chat.histories);
      histories.set(convId, history);
      return { chat: { ...state.chat, histories } };
    }),
  setOlderChats: (orgId: string, older: OlderChats) =>
    set((state) => {
      const olderChats = new Map(state.chat.olderChats);
      olderChats.set(orgId, older);
      return { chat: { ...state.chat, olderChats } };
    }),
  setMediaLoad: (messageId: string, mediaLoad: MediaLoad) => {
    set((state) => {
      const mediaLoads = new Map(state.chat.mediaLoads);

      mediaLoads.set(messageId, { ...mediaLoad });

      return {
        chat: {
          ...state.chat,
          mediaLoads,
        },
      };
    });
  },
  setConversationTextDraft: (convId: string, textDraft: string) => {
    set((state) => {
      const textDrafts = new Map(state.chat.textDrafts);

      textDrafts.set(convId, textDraft);

      return {
        chat: {
          ...state.chat,
          textDrafts,
        },
      };
    });
  },
  setConversationFileDrafts: (convId: string, fileDraftArray: FileDraft[]) => {
    set((state) => {
      const fileDrafts = new Map(state.chat.fileDrafts);

      fileDrafts.set(convId, fileDraftArray);

      return {
        chat: {
          ...state.chat,
          fileDrafts,
        },
      };
    });
  },
  setConversationReplyDraft: (convId: string, draft?: ReplyDraft) => {
    set((state) => {
      const replyDrafts = new Map(state.chat.replyDrafts);

      if (draft) {
        replyDrafts.set(convId, draft);
      } else {
        replyDrafts.delete(convId);
      }

      return { chat: { ...state.chat, replyDrafts } };
    });
  },
  setConversationScheduleDraft: (convId: string, draft?: ScheduleDraft) => {
    set((state) => {
      const scheduleDrafts = new Map(state.chat.scheduleDrafts);

      if (draft) {
        scheduleDrafts.set(convId, draft);
      } else {
        scheduleDrafts.delete(convId);
      }

      return { chat: { ...state.chat, scheduleDrafts } };
    });
  },
  removeConversation: (convId: string) => {
    set((state) => {
      const conversations = new Map(state.chat.conversations);
      const messages = new Map(state.chat.messages);
      const scheduled = new Map(state.chat.scheduled);
      conversations.delete(convId);
      messages.delete(convId);
      scheduled.delete(convId);

      return {
        chat: { ...state.chat, conversations, messages, scheduled },
      };
    });
  },
  removeMessage: (messageId: string) => {
    set((state) => {
      // Only the maps that held it are copied.
      const without = (maps: Map<string, Map<string, MessageRow>>) => {
        let copy: typeof maps | undefined;
        for (const [convId, byId] of maps) {
          if (!byId.has(messageId)) continue;
          copy ??= new Map(maps);
          const rest = new Map(byId);
          rest.delete(messageId);
          if (rest.size) copy.set(convId, rest);
          else copy.delete(convId);
        }
        return copy ?? maps;
      };

      return {
        chat: {
          ...state.chat,
          messages: without(state.chat.messages),
          scheduled: without(state.chat.scheduled),
        },
      };
    });
  },
  dismissReply: (convId: string, messageId: string) => {
    set((state) => {
      const dismissedReplies = new Map(state.chat.dismissedReplies);
      dismissedReplies.set(convId, messageId);
      return { chat: { ...state.chat, dismissedReplies } };
    });
  },
  setConversationFileDraftCaption: (
    convId: string,
    draftIndex: number,
    caption: string,
  ) => {
    set((state) => {
      const fileDrafts = new Map(state.chat.fileDrafts);

      const draft =
        fileDrafts.get(convId) && fileDrafts.get(convId)![draftIndex];

      if (!draft) {
        return {};
      }

      const fileDraftsArray = Array.from(fileDrafts.get(convId)!);

      fileDraftsArray[draftIndex] = { ...draft, caption };

      fileDrafts.set(convId, fileDraftsArray);

      return {
        chat: {
          ...state.chat,
          fileDrafts,
        },
      };
    });
  },
});
