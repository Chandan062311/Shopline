import type { AuthStore } from "../auth";
import {
  processIncomingMessage,
  type ProcessIncomingResult,
} from "../chat-service";
import { getOrCreateConversation, getRecentHistory, type Conversation } from "../repo";
import { identifyLanguage } from "../sarvam";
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
  /**
   * For text-only channels without a language signal (WhatsApp text, phone agent
   * transcripts), detect the language on the first substantive message via Sarvam LID.
   */
  autoDetectLanguage?: boolean;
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

  let detectedLang = request.detectedLang;
  if (!detectedLang && request.autoDetectLanguage && request.channel !== "web") {
    const words = request.message.trim().split(/\s+/).filter(Boolean).length;
    if (words >= 2) {
      try {
        const history = await getRecentHistory(conversation.id, 1);
        if (history.length === 0) {
          const lid = await identifyLanguage(request.message);
          if (lid.languageCode) detectedLang = lid.languageCode;
        }
      } catch (err) {
        console.error("[chat-block] language detection failed", err);
      }
    }
  }

  const result = await processIncomingMessage({
    store: request.store,
    conversation: effectiveConversation,
    message: request.message,
    detectedLang,
    kind: request.kind,
    channel: request.channel,
    customerPhone: request.customerPhone,
    customerName: request.customerName,
  });

  return { ...result, conversation: effectiveConversation };
}
