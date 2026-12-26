import { docAiExtract, errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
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
