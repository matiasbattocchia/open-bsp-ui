import { createContext } from "react";
import type { MessageRow } from "@/supabase/client";

/** The message a bubble shows, for what deep inside it needs the row (the
 * status icon's retry). */
export const MessageContext = createContext<MessageRow | undefined>(undefined);
