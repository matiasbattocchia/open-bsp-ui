import type { StateCreator } from "zustand";
import type { User } from "@supabase/supabase-js";
import type { AppState } from "./useBoundStore";
import { idNow } from "./chatSlice";
import { type Language, LANGUAGES } from "@/i18n/translations";
import type { ChatType } from "@/utils/chatTypes";
import type { HeaderMedia } from "@/utils/TemplateMedia";
import dayjs from "dayjs";
import {
  type ConversationAgentExtra,
  type ConversationRow,
  type MessageRow,
  type TemplateData,
  isIncoming,
  isTeamChat,
} from "@/supabase/client";

export function isArchived(
  extra: ConversationAgentExtra | undefined,
  msg?: MessageRow,
) {
  const archivedTimestamp: string | null | undefined = extra?.archived;

  return +new Date(archivedTimestamp || 0) > +new Date(msg?.timestamp || 0);
}

export const Filters = {
  ALL: "todas",
  UNREAD: "pendientes",
  H24: "24h",
  SCHEDULED: "programadas",
  ARCHIVED: "archivadas",
} as const;

export type Filters = (typeof Filters)[keyof typeof Filters];

export const filters: {
  [key in Filters]: (
    conv: ConversationRow,
    // The latest row that dates the chat; a chat holding only scheduled
    // messages has none, and shows only among them.
    msg?: MessageRow,
    extra?: ConversationAgentExtra,
    // Pending is "someone else spoke last", and in a peerless conversation
    // "someone else" can only be answered relative to the viewer.
    ownAgentId?: string | null,
    // The latest message that is no reaction: a reaction says nothing to
    // answer, nor answers.
    said?: MessageRow,
    // The soonest of the chat's messages waiting for their time.
    scheduled?: MessageRow,
  ) => boolean;
} = {
  todas: (_conv, msg, extra) => !!msg && !isArchived(extra, msg),
  pendientes: (conv, msg, extra, ownAgentId, said) =>
    !isArchived(extra, msg) &&
    !!said &&
    isIncoming(said, ownAgentId, isTeamChat(conv)),
  "24h": (_conv, msg, extra) =>
    !isArchived(extra, msg) &&
    dayjs(msg?.timestamp || 0).isAfter(dayjs().subtract(1, "day")),
  // Archived or not: what is about to go out.
  programadas: (_conv, _msg, _extra, _ownAgentId, _said, scheduled) =>
    !!scheduled,
  archivadas: (_conv, msg, extra) => !!msg && isArchived(extra, msg),
} as const;

export type TemplateDraft = {
  template: TemplateData;
  bodyVarValues: string[];
  headVarValues: string[];
  // A link's end or a coupon's code, in its button's place.
  buttonValues: string[];
  // The header's file, if it takes one: chosen here, or what the scheduled
  // message being edited already sends.
  headFile?: File | HeaderMedia;
};

export function detectDefaultLanguage(): Language {
  const candidates =
    typeof navigator !== "undefined"
      ? [...(navigator.languages ?? []), navigator.language].filter(Boolean)
      : [];

  for (const tag of candidates) {
    const base = tag.toLowerCase().split("-")[0];
    if (base in LANGUAGES) return base as Language;
  }

  return "en";
}

export type UIState = {
  templatePicker: boolean;
  templateDrafts: Map<string, TemplateDraft>;
  activeOrgId: string | null;
  activeConvId: string | null;
  user: User | null;
  filter: keyof typeof filters;
  // The account the list shows the conversations of (see accountKey), or all.
  accountFilter: string | null;
  // The type of chat the list shows (see chatType), or all.
  typeFilter: ChatType | null;
  // The account the contacts list shows the contacts of, or all: its own,
  // apart from the conversations'.
  contactsAccountFilter: string | null;
  searchPattern: string;
  isLoading: boolean;
  language: Language;
};

export type UIActions = {
  toggle: (component: keyof UIState, value?: boolean) => void;
  setActiveOrg: (id: string | null) => void;
  setActiveConv: (id: string | null) => void;
  setUser: (user: User | null) => void;
  setFilter: (filter: keyof typeof filters) => void;
  setAccountFilter: (accountFilter: string | null) => void;
  setTypeFilter: (typeFilter: ChatType | null) => void;
  setContactsAccountFilter: (contactsAccountFilter: string | null) => void;
  setSearchPattern: (searchPattern: string) => void;
  setTemplateDraft: (convId: string, draft: TemplateDraft | null) => void;
  setLanguage: (lang: Language) => void;
};

export type UISlice = UIState & UIActions;

// @ts-expect-error partializing the slice creator's state type
export const createUISlice: StateCreator<Partial<AppState>> = (
  set: (
    partial:
      | AppState
      | Partial<AppState>
      | ((state: AppState) => AppState | Partial<AppState>),
    replace?: boolean,
  ) => void,
) => ({
  templatePicker: false,
  templateDrafts: new Map(),
  activeOrgId: null,
  activeConvId: null,
  user: null,
  filter: "todas" as keyof typeof filters,
  accountFilter: null,
  typeFilter: null,
  contactsAccountFilter: null,
  searchPattern: "",
  isLoading: false,
  language: detectDefaultLanguage(),
  toggle: (component: keyof UIState, value?: boolean) =>
    set((state) => ({
      ui: {
        ...state.ui,
        [component]: value ?? !state.ui[component],
      },
    })),
  setActiveOrg: (activeOrgId: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        activeOrgId,
      },
      // Realtime follows the active organization only: what was loaded without
      // holes in the one left, or in this one before, may have them by now.
      ...(activeOrgId !== state.ui.activeOrgId && {
        chat: { ...state.chat, histories: new Map(), olderChats: new Map() },
      }),
    })),
  setActiveConv: (activeConvId: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        activeConvId,
      },
    })),
  setUser: (user: User | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        user,
      },
    })),
  setFilter: (filter: keyof typeof filters) =>
    set((state) => ({
      ui: {
        ...state.ui,
        filter,
      },
    })),
  setAccountFilter: (accountFilter: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        accountFilter,
      },
    })),
  setTypeFilter: (typeFilter: ChatType | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        typeFilter,
      },
    })),
  setContactsAccountFilter: (contactsAccountFilter: string | null) =>
    set((state) => ({
      ui: {
        ...state.ui,
        contactsAccountFilter,
      },
    })),
  setSearchPattern: (searchPattern: string) =>
    set((state) => ({
      ui: {
        ...state.ui,
        searchPattern,
      },
    })),
  setTemplateDraft: (convId: string, draft: TemplateDraft | null) =>
    set((state) => {
      const id = idNow(state.chat, convId);
      const templateDrafts = new Map(state.ui.templateDrafts);
      if (draft) {
        templateDrafts.set(id, draft);
      } else {
        templateDrafts.delete(id);
      }
      return { ui: { ...state.ui, templateDrafts } };
    }),
  setLanguage: (language: Language) =>
    set((state) => ({
      ui: { ...state.ui, language },
    })),
});
