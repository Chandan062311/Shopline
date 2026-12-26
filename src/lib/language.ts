import type { LangCode } from "./types";

export interface LangMeta {
  code: LangCode;
  label: string;
  native: string;
  promptName: string;
  speaker: string;
}

export const LANGS: LangMeta[] = [
  {
    code: "hi-IN",
    label: "Hindi",
    native: "हिन्दी",
    promptName: "Hindi written in Devanagari script",
    speaker: "shubh_hi_customer",
  },
  {
    code: "en-IN",
    label: "English",
    native: "English",
    promptName: "simple Indian English",
    speaker: "simran_en_customer",
  },
  {
    code: "ta-IN",
    label: "Tamil",
    native: "தமிழ்",
    promptName: "Tamil written in Tamil script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "te-IN",
    label: "Telugu",
    native: "తెలుగు",
    promptName: "Telugu written in Telugu script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "kn-IN",
    label: "Kannada",
    native: "ಕನ್ನಡ",
    promptName: "Kannada written in Kannada script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "mr-IN",
    label: "Marathi",
    native: "मराठी",
    promptName: "Marathi written in Devanagari script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "bn-IN",
    label: "Bengali",
    native: "বাংলা",
    promptName: "Bengali written in Bengali script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "gu-IN",
    label: "Gujarati",
    native: "ગુજરાતી",
    promptName: "Gujarati written in Gujarati script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "pa-IN",
    label: "Punjabi",
    native: "ਪੰਜਾਬੀ",
    promptName: "Punjabi written in Gurmukhi script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "ml-IN",
    label: "Malayalam",
    native: "മലയാളം",
    promptName: "Malayalam written in Malayalam script",
    speaker: "shubh_enhi_ads",
  },
  {
    code: "od-IN",
    label: "Odia",
    native: "ଓଡ଼ିଆ",
    promptName: "Odia written in Odia script",
    speaker: "shubh_enhi_ads",
  },
];

const BY_CODE = new Map(LANGS.map((l) => [l.code, l]));

export function getLang(code: string | null | undefined): LangMeta {
  if (code && BY_CODE.has(code as LangCode)) {
    return BY_CODE.get(code as LangCode)!;
  }
  if (code) {
    // STT may return a stateful variation such as "hi-IN" or "hi"
    const prefix = code.slice(0, 2);
    const match = LANGS.find((l) => l.code.startsWith(prefix));
    if (match) return match;
  }
  return BY_CODE.get("hi-IN")!;
}

export function isSupportedLang(code: string | null | undefined): code is LangCode {
  return !!code && BY_CODE.has(code as LangCode);
}

export function resolveReplyLang(detected: string | null | undefined, fallback: LangCode): LangCode {
  if (isSupportedLang(detected)) return detected;
  return fallback;
}
