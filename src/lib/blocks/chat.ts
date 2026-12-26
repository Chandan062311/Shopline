import type { AuthStore } from "../auth";
import {
  processIncomingMessage,
  type ProcessIncomingResult,
} from "../chat-service";
import { getOrCreateConversation, type Conversation } from "../repo";
import type { LangCode } from "../types";
import type { ChannelId } from "./channels";

export interface ConversationTurnRequest {
  store: AuthStore;
  channel: ChannelId;
  localKey: string;
  message: string;
  detectedLang?: string | null;
  kind?: "text" | "voice";
  customerPhone?: string;
  customerName?: string;
  /** Optional per-request language preference (e.g. from the web language picker). */
  customerLang?: LangCode;
}

export interface ConversationTurnResult extends ProcessIncomingResult {
  conversation: Conversation;
}

/**
 * Conversation turn block — shared by EVERY channel (web, WhatsApp, phone agent).
 * It finds/creates the conversation, runs the order brain, persists messages, draft and
 * any order, and returns the updated conversation. New channels should call this block
 * rather than duplicating conversation handling.
 */
export async function runConversationTurnBlock(
  request: ConversationTurnRequest
): Promise<ConversationTurnResult> {
  const conversation = await getOrCreateConversation(
    request.store.id,
    request.channel,
    request.localKey
  );
  const effectiveConversation = request.customerLang
    ? { ...conversation, customerLang: request.customerLang }
    : conversation;

  const result = await processIncomingMessage({
    store: request.store,
    conversation: effectiveConversation,
    message: request.message,
    detectedLang: request.detectedLang,
    kind: request.kind,
    channel: request.channel,
    customerPhone: request.customerPhone,
    customerName: request.customerName,
  });

  return { ...result, conversation: effectiveConversation };
}
