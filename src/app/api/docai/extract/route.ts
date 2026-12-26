import { getAuth, unauthorized } from "@/lib/auth";
import { checkRateLimit } from "@/lib/repo";
import { docAiExtract, errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`docai:${auth.store.id}`, 20, 60);
    if (!limit.allowed) throw new SarvamError("Too many scans. Try again in a minute.", 429, "rate_limited");

    const form = await request.formData();
    const file = form.get("document");
    if (!(file instanceof File)) {
      throw new SarvamError("Missing document file.", 400, "missing_document");
    }
    if (file.size === 0) throw new SarvamError("Document file is empty.", 400, "empty_document");
    if (file.size > 50 * 1024 * 1024) {
      throw new SarvamError("Document is too large (max 50 MB).", 413, "document_too_large");
    }
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/tiff", "application/pdf"];
    if (!allowed.includes(file.type)) {
      throw new SarvamError(
        "Please upload a PNG, JPEG, TIFF or PDF file.",
        415,
        "unsupported_document_type"
      );
    }

    const languageField = form.get("language");
    const language = typeof languageField === "string" && languageField ? languageField : "en-IN";

    const job = await docAiExtract(file, language);
    return Response.json({ jobId: job.job_id, status: job.status });
  } catch (err) {
    return errorResponse(err);
  }
}
