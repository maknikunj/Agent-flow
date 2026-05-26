// src/app/api/runs/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runAgent, AgentStep } from "@/lib/agents/executor";
import { v4 as uuidv4 } from "uuid";

export const runtime = "nodejs";
export const maxDuration = 120;

// POST /api/runs — start a new agent run
export async function POST(req: NextRequest) {
  const { agentId, goal, tools, model } = await req.json();

  const agent = await prisma.agent.findUnique({ where: { id: agentId } });
  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  const runId = uuidv4();

  await prisma.agentRun.create({
    data: {
      id: runId,
      agentId,
      goal: goal || agent.defaultGoal,
      status: "RUNNING",
      startedAt: new Date(),
    },
  });

  // Return run ID immediately — client polls /api/runs/[runId] for SSE
  return NextResponse.json({ runId });
}

// GET /api/runs/[runId]/stream — SSE stream of agent steps
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const runId = url.searchParams.get("runId");

  if (!runId) {
    return NextResponse.json({ error: "runId required" }, { status: 400 });
  }

  const run = await prisma.agentRun.findUnique({
    where: { id: runId },
    include: { agent: true },
  });

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  // Server-Sent Events stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        send({ type: "started", runId });

        const finalAnswer = await runAgent({
          agentId: run.agentId,
          runId,
          goal: run.goal,
          tools: run.agent.tools,
          model: run.agent.model,
          onStep: (step: AgentStep) => {
            send({ type: "step", ...step });
          },
        });

        await prisma.agentRun.update({
          where: { id: runId },
          data: {
            status: "COMPLETED",
            result: finalAnswer,
            finishedAt: new Date(),
          },
        });

        send({ type: "completed", result: finalAnswer });
      } catch (err) {
        const message = (err as Error).message;
        await prisma.agentRun.update({
          where: { id: runId },
          data: { status: "FAILED", error: message, finishedAt: new Date() },
        });
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
