# ⚡ AgentFlow — Autonomous AI Agent Platform

![Next.js](https://img.shields.io/badge/Next.js-14-black?style=flat&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat&logo=typescript)
![LangChain](https://img.shields.io/badge/LangChain_Agents-0.2-green?style=flat)
![OpenAI](https://img.shields.io/badge/GPT--4o-OpenAI-orange?style=flat)
![SSE](https://img.shields.io/badge/Real--time-SSE-purple?style=flat)

> **Production-ready AI agent orchestration platform.** Build, run, and monitor autonomous AI agents with real-time execution streaming using LangChain Agents and GPT-4o function calling.

---

## 🎯 What It Does

Define a goal → select tools → watch the agent autonomously plan, use tools, reason, and complete multi-step tasks in real time with a live execution log.

---

## ✨ Features

| Feature | Details |
|---------|---------|
| **Autonomous agents** | LangChain AgentExecutor with OpenAI Tools API |
| **5 built-in tools** | Web search, webpage scraper, code executor, data analyst, email sender |
| **Real-time streaming** | Server-Sent Events (SSE) stream every agent thought + action live |
| **Tool registry** | Plug-and-play tool system — add new tools in minutes |
| **Run persistence** | Full run history with steps, thoughts, and observations in PostgreSQL |
| **3 preset agents** | Research, Data Analyst, and Outreach agents pre-configured |
| **Max iterations guard** | Prevents runaway agents with configurable iteration limits |

---

## 🏗️ Architecture

```
User sets goal + tools
        │
        ▼
POST /api/runs → creates AgentRun in DB → returns runId
        │
        ▼
GET /api/runs?runId=... → opens SSE stream
        │
        ▼
LangChain AgentExecutor (GPT-4o + OpenAI Tools)
   │
   ├── Thought → SSE event → client terminal
   ├── Tool call → SSE event → client terminal
   ├── Tool result → SSE event → client terminal
   └── Final answer → SSE event → complete
        │
        ▼
PostgreSQL: AgentRun + AgentStep records persisted
```

---

## 🛠️ Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **AI**: OpenAI GPT-4o function calling
- **Agents**: LangChain AgentExecutor + DynamicStructuredTool
- **Streaming**: Server-Sent Events (SSE)
- **Database**: PostgreSQL + Prisma ORM
- **Styling**: Tailwind CSS
- **Tools**: Brave Search, Cheerio, Node VM sandbox

---

## 🚀 Quick Start

```bash
git clone https://github.com/YOUR_USERNAME/agentflow
cd agentflow
npm install

cp .env.example .env
# Fill in OPENAI_API_KEY, DATABASE_URL, BRAVE_SEARCH_API_KEY

npx prisma db push
npm run dev
```

---

## 🔌 Adding Custom Tools

```typescript
// src/lib/agents/executor.ts
import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";

const myTool = new DynamicStructuredTool({
  name: "my_tool",
  description: "What this tool does",
  schema: z.object({
    input: z.string().describe("The input"),
  }),
  func: async ({ input }) => {
    // Your tool logic here
    return "result";
  },
});

// Add to TOOL_REGISTRY
TOOL_REGISTRY["my_tool"] = myTool;
```

---

## 📈 Scalability

- **Queue**: Replace direct execution with BullMQ for agent job queue
- **Workers**: Run agent executors as separate Node.js workers
- **Multi-tenant**: Isolate agents per user with namespace + rate limiting
- **Monitoring**: Integrate LangSmith for agent trace observability

---

## 💼 Resume Description

> *Built an autonomous AI agent orchestration platform using Next.js 14, LangChain AgentExecutor, and GPT-4o function calling. Implemented 5 modular tools (web search, scraping, code execution, data analysis, email), real-time execution streaming via Server-Sent Events, and a persistent run history with PostgreSQL. Agents execute multi-step tasks with thought/action/observation loops.*

---

## 📄 License

MIT
