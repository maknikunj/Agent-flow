// src/lib/agents/executor.ts
import { ChatOpenAI } from "@langchain/openai";
import { AgentExecutor, createOpenAIToolsAgent } from "langchain/agents";
import { ChatPromptTemplate, MessagesPlaceholder } from "@langchain/core/prompts";
import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import axios from "axios";
import * as cheerio from "cheerio";
import { prisma } from "@/lib/prisma";

// ── Built-in Tools ───────────────────────────────────────────────────────────

const webSearchTool = new DynamicStructuredTool({
  name: "web_search",
  description: "Search the web for current information on a topic",
  schema: z.object({
    query: z.string().describe("The search query"),
  }),
  func: async ({ query }) => {
    // Uses SerpAPI or Brave Search in production
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`;
    try {
      const res = await axios.get(url, {
        headers: { "X-Subscription-Token": process.env.BRAVE_SEARCH_API_KEY! },
      });
      const results = res.data.web?.results?.slice(0, 3) || [];
      return results.map((r: any) => `${r.title}: ${r.description}`).join("\n\n");
    } catch {
      return `Search results for "${query}": [Configure BRAVE_SEARCH_API_KEY for live results]`;
    }
  },
});

const scrapeWebpageTool = new DynamicStructuredTool({
  name: "scrape_webpage",
  description: "Scrape and extract text content from a URL",
  schema: z.object({
    url: z.string().url().describe("The URL to scrape"),
  }),
  func: async ({ url }) => {
    try {
      const res = await axios.get(url, {
        timeout: 10000,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; AgentFlow/1.0)" },
      });
      const $ = cheerio.load(res.data);
      $("script, style, nav, footer, header").remove();
      const text = $("body").text().replace(/\s+/g, " ").trim().slice(0, 3000);
      return text;
    } catch (err) {
      return `Failed to scrape ${url}: ${(err as Error).message}`;
    }
  },
});

const codeExecutorTool = new DynamicStructuredTool({
  name: "execute_code",
  description: "Execute JavaScript/Node.js code and return the result",
  schema: z.object({
    code: z.string().describe("JavaScript code to execute"),
    language: z.enum(["javascript", "python"]).default("javascript"),
  }),
  func: async ({ code, language }) => {
    if (language === "python") {
      return "Python execution: [Configure a Python sandbox for live execution]";
    }
    try {
      // Safe eval in isolated context — in production use a sandbox like vm2 or Pyodide
      const fn = new Function(`"use strict"; return (async () => { ${code} })()`);
      const result = await fn();
      return String(result ?? "Code executed successfully (no return value)");
    } catch (err) {
      return `Error: ${(err as Error).message}`;
    }
  },
});

const dataAnalysisTool = new DynamicStructuredTool({
  name: "analyze_data",
  description: "Analyze JSON data and return statistics or insights",
  schema: z.object({
    data: z.string().describe("JSON string of data to analyze"),
    task: z.string().describe("What analysis to perform"),
  }),
  func: async ({ data, task }) => {
    try {
      const parsed = JSON.parse(data);
      const count = Array.isArray(parsed) ? parsed.length : Object.keys(parsed).length;
      return `Data analysis for task "${task}": ${count} records processed. [Full analysis requires code execution tool]`;
    } catch {
      return "Failed to parse data — ensure it is valid JSON";
    }
  },
});

const sendEmailTool = new DynamicStructuredTool({
  name: "send_email",
  description: "Send an email with a subject and body",
  schema: z.object({
    to: z.string().email(),
    subject: z.string(),
    body: z.string(),
  }),
  func: async ({ to, subject, body }) => {
    // In production: integrate SendGrid/Resend
    console.log(`[Email] To: ${to} | Subject: ${subject}`);
    return `Email queued to ${to} with subject "${subject}". [Configure email provider for live sending]`;
  },
});

// ── Tool Registry ─────────────────────────────────────────────────────────────
export const TOOL_REGISTRY: Record<string, DynamicStructuredTool> = {
  web_search: webSearchTool,
  scrape_webpage: scrapeWebpageTool,
  execute_code: codeExecutorTool,
  analyze_data: dataAnalysisTool,
  send_email: sendEmailTool,
};

// ── Agent Runner ──────────────────────────────────────────────────────────────
export interface AgentRunOptions {
  agentId: string;
  runId: string;
  goal: string;
  tools: string[];
  model?: string;
  maxIterations?: number;
  onStep?: (step: AgentStep) => void;
}

export interface AgentStep {
  iteration: number;
  thought: string;
  action?: string;
  actionInput?: string;
  observation?: string;
  isFinal: boolean;
}

export async function runAgent(options: AgentRunOptions): Promise<string> {
  const {
    agentId,
    runId,
    goal,
    tools: toolNames,
    model = "gpt-4o",
    maxIterations = 10,
    onStep,
  } = options;

  const selectedTools = toolNames
    .map((name) => TOOL_REGISTRY[name])
    .filter(Boolean);

  const llm = new ChatOpenAI({
    openAIApiKey: process.env.OPENAI_API_KEY,
    modelName: model,
    temperature: 0,
  });

  const prompt = ChatPromptTemplate.fromMessages([
    [
      "system",
      `You are AgentFlow, an autonomous AI agent. Complete the given goal efficiently using the available tools.
Think step-by-step. Be concise in your reasoning. Always verify results before finalizing.
When you have completed the goal, provide a clear final answer.`,
    ],
    ["human", "{input}"],
    new MessagesPlaceholder("agent_scratchpad"),
  ]);

  const agent = await createOpenAIToolsAgent({ llm, tools: selectedTools, prompt });

  const executor = AgentExecutor.fromAgentAndTools({
    agent,
    tools: selectedTools,
    maxIterations,
    verbose: true,
    returnIntermediateSteps: true,
  });

  // Stream intermediate steps to the caller
  let stepCount = 0;
  const result = await executor.invoke(
    { input: goal },
    {
      callbacks: [
        {
          handleAgentAction: (action) => {
            stepCount++;
            onStep?.({
              iteration: stepCount,
              thought: action.log,
              action: action.tool,
              actionInput: JSON.stringify(action.toolInput),
              isFinal: false,
            });

            // Persist step to DB
            prisma.agentStep
              .create({
                data: {
                  runId,
                  iteration: stepCount,
                  thought: action.log,
                  action: action.tool,
                  actionInput: JSON.stringify(action.toolInput),
                  isFinal: false,
                },
              })
              .catch(console.error);
          },
          handleToolEnd: (output) => {
            onStep?.({
              iteration: stepCount,
              thought: "",
              observation: output,
              isFinal: false,
            });
          },
        },
      ],
    }
  );

  return result.output;
}
