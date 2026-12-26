import { clientIp, getAuth, unauthorized } from "@/lib/auth";
import { runShopAgent, type AgentTask } from "@/lib/agent";
import { checkRateLimit } from "@/lib/repo";
import { errorResponse, SarvamError } from "@/lib/sarvam";

export const maxDuration = 60;

const TASKS: AgentTask[] = ["daily_brief", "khata_followup", "restock_plan", "order_triage", "custom"];

export async function POST(request: Request) {
  try {
    const auth = await getAuth();
    if (!auth) return unauthorized();
    const limit = await checkRateLimit(`agent:${auth.store.id}:${clientIp(request)}`, 20, 60);
    if (!limit.allowed) {
      throw new SarvamError("Agent is taking a breather — try again in a minute.", 429, "rate_limited");
    }
    const body = (await request.json()) as { task?: string; prompt?: string };
    const task = (TASKS.includes(body.task as AgentTask) ? body.task : "daily_brief") as AgentTask;
    const prompt = (body.prompt ?? "").trim();
    if (task === "custom" && !prompt) {
      throw new SarvamError("Please type a task for the agent.", 400, "missing_prompt");
    }
    const result = await runShopAgent({ store: auth.store, task, prompt });
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return errorResponse(err);
  }
}
