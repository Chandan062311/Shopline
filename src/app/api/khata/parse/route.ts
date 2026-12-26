import { parseKhataEntry } from "@/lib/assistant";
import { errorResponse, SarvamError } from "@/lib/sarvam";
import type { LangCode } from "@/lib/types";

export const maxDuration = 60;

interface KhataParseBody {
  message?: string;
  ownerLang?: LangCode;
  detectedLang?: string | null;
  knownCustomers?: { customer: string; balance: number }[];
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as KhataParseBody;
    const message = (body.message ?? "").trim();
    if (!message) throw new SarvamError("Missing message.", 400, "missing_message");

    const result = await parseKhataEntry({
      message: message.slice(0, 1000),
      ownerLang: body.ownerLang ?? "hi-IN",
      detectedLang: body.detectedLang,
      knownCustomers: (body.knownCustomers ?? []).slice(0, 100),
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
