import { clientIp, getAuth, unauthorized } from "@/lib/auth";
import { listAgentTaskBlocks, runShopAgent } from "@/lib/agent";
import { checkRateLimit } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

export async function GET() {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    return Response.json({ ok: true, tasks: listAgentTaskBlocks() });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`agent:${auth.store.id}:${clientIp(request)}`, 20, 60);
    if (!limit.allowed) {
      throw new SarvamError("Agent is taking a breather — try again in a minute.", 429, "rate_limited");
    }
    const body = (await request.json()) as { task?: string; prompt?: string };
    const task = (body.task || "daily_brief").trim();
    if (!listAgentTaskBlocks().some((t) => t.id === task)) {
      throw new SarvamError("Unknown agent task.", 400, "unknown_task");
    }
    const result = await runShopAgent({
      store: auth.store,
      task,
      prompt: (body.prompt ?? "").trim(),
    });
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return errorResponse(err);
  }
}
