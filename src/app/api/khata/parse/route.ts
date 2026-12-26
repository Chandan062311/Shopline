import { parseKhataEntry } from "@/lib/assistant";
import { getAuth, unauthorized } from "@/lib/auth";
import { khataBalances } from "@/lib/catalog";
import { getStoreSnapshot } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

interface KhataParseBody {
  message?: string;
  detectedLang?: string | null;
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const body = (await request.json()) as KhataParseBody;
    const message = (body.message ?? "").trim();
    if (!message) throw new SarvamError("Missing message.", 400, "missing_message");

    const snapshot = await getStoreSnapshot(auth.store);
    const result = await parseKhataEntry({
      message: message.slice(0, 1000),
      ownerLang: auth.store.ownerLang,
      detectedLang: body.detectedLang,
      knownCustomers: khataBalances(snapshot.khata).slice(0, 100),
    });
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
