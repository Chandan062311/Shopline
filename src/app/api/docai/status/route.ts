import { getAuth, unauthorized } from "@/lib/auth";
import { docAiResults, docAiStatus, errorResponse, SarvamError } from "@/lib/sarvam";
import type { ExtractResult } from "@/lib/types";

export const maxDuration = 60;

const TERMINAL = new Set(["completed", "partially_completed", "failed", "rejected"]);

export async function GET(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const jobId = new URL(request.url).searchParams.get("jobId");
    if (!jobId) throw new SarvamError("Missing jobId.", 400, "missing_job_id");

    const status = await docAiStatus(jobId);
    const payload: Record<string, unknown> = {
      jobId,
      status: status.status,
      usage: status.usage,
      documents: status.documents,
      terminal: TERMINAL.has(status.status),
    };

    if (status.status === "completed" || status.status === "partially_completed") {
      const results = await docAiResults(jobId);
      payload.result = results.result as unknown as ExtractResult;
      payload.annotations = results.annotations;
      payload.resultUsage = results.usage;
    }

    return Response.json(payload);
  } catch (err) {
    return errorResponse(err);
  }
}
