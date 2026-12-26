export type ChannelId = "web" | "whatsapp" | "call";

export interface ChannelBlock {
  id: ChannelId;
  label: string;
  shortLabel: string;
  description: string;
  supportsVoice: boolean;
  badgeClassName: string;
}

/**
 * Channel blocks are the single place where customer-facing channels are described.
 * Add a new channel by registering it here, then create its adapter endpoint that calls
 * runConversationTurnBlock with that channel id.
 */
export const CHANNEL_BLOCKS: ChannelBlock[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    shortLabel: "WhatsApp",
    description: "Customer voice notes or text on the shop's WhatsApp Business number.",
    supportsVoice: true,
    badgeClassName: "border-forest/25 bg-[#DFF1E7] text-forest",
  },
  {
    id: "call",
    label: "Phone call",
    shortLabel: "Phone call",
    description: "Inbound phone orders handled by a Sarvam Voice Agents (Samvaad) agent.",
    supportsVoice: true,
    badgeClassName: "border-ink/20 bg-[#E7E9FA] text-ink/70",
  },
  {
    id: "web",
    label: "Web test window",
    shortLabel: "Test window",
    description: "Shopkeeper test window and shareable web customer link.",
    supportsVoice: true,
    badgeClassName: "border-ink/15 bg-cream text-ink/55",
  },
];

export function getChannelBlock(id: string): ChannelBlock | undefined {
  return CHANNEL_BLOCKS.find((c) => c.id === id);
}
