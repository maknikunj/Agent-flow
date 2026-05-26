"use client";
// src/app/dashboard/page.tsx
import { useState, useEffect, useRef } from "react";
import {
  Bot, Play, Plus, ChevronRight, Loader2, CheckCircle2,
  XCircle, Clock, Zap, Globe, Code2, Mail, BarChart3, Cpu
} from "lucide-react";

const TOOLS = [
  { id: "web_search", label: "Web Search", icon: Globe, color: "text-blue-400" },
  { id: "scrape_webpage", label: "Web Scraper", icon: Globe, color: "text-cyan-400" },
  { id: "execute_code", label: "Code Executor", icon: Code2, color: "text-yellow-400" },
  { id: "analyze_data", label: "Data Analysis", icon: BarChart3, color: "text-green-400" },
  { id: "send_email", label: "Email Sender", icon: Mail, color: "text-pink-400" },
];

const PRESET_AGENTS = [
  {
    id: "research-agent",
    name: "Research Agent",
    description: "Searches the web, scrapes pages, and compiles reports",
    tools: ["web_search", "scrape_webpage"],
    model: "gpt-4o",
    defaultGoal: "Research the latest trends in AI engineering and write a summary",
    color: "from-blue-600/20 to-cyan-600/10",
    border: "border-blue-500/20",
  },
  {
    id: "data-agent",
    name: "Data Analyst Agent",
    description: "Analyzes data, writes code, and generates insights",
    tools: ["execute_code", "analyze_data"],
    model: "gpt-4o",
    defaultGoal: "Analyze sales data and identify the top 3 growth opportunities",
    color: "from-green-600/20 to-emerald-600/10",
    border: "border-green-500/20",
  },
  {
    id: "outreach-agent",
    name: "Outreach Agent",
    description: "Researches prospects and sends personalized emails",
    tools: ["web_search", "send_email"],
    model: "gpt-4o",
    defaultGoal: "Find 3 AI startups hiring engineers and draft outreach emails",
    color: "from-pink-600/20 to-rose-600/10",
    border: "border-pink-500/20",
  },
];

interface Step {
  iteration: number;
  thought: string;
  action?: string;
  actionInput?: string;
  observation?: string;
  isFinal: boolean;
  type: string;
}

export default function Dashboard() {
  const [selectedAgent, setSelectedAgent] = useState(PRESET_AGENTS[0]);
  const [goal, setGoal] = useState(PRESET_AGENTS[0].defaultGoal);
  const [steps, setSteps] = useState<Step[]>([]);
  const [status, setStatus] = useState<"idle" | "running" | "completed" | "failed">("idle");
  const [result, setResult] = useState("");
  const [activeTools, setActiveTools] = useState<string[]>(PRESET_AGENTS[0].tools);
  const stepsEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    stepsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [steps]);

  const startRun = async () => {
    setSteps([]);
    setResult("");
    setStatus("running");

    try {
      const res = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: selectedAgent.id,
          goal,
          tools: activeTools,
          model: selectedAgent.model,
        }),
      });
      const { runId } = await res.json();

      // Open SSE stream
      const es = new EventSource(`/api/runs?runId=${runId}`);
      eventSourceRef.current = es;

      es.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.type === "step") {
          setSteps((prev) => [...prev, data]);
        } else if (data.type === "completed") {
          setResult(data.result);
          setStatus("completed");
          es.close();
        } else if (data.type === "error") {
          setStatus("failed");
          es.close();
        }
      };

      es.onerror = () => {
        setStatus("failed");
        es.close();
      };
    } catch {
      setStatus("failed");
    }
  };

  const stopRun = () => {
    eventSourceRef.current?.close();
    setStatus("idle");
  };

  return (
    <div className="min-h-screen bg-[#080809] text-white font-['DM_Sans',sans-serif]">
      {/* Top nav */}
      <nav className="h-14 border-b border-white/[0.06] flex items-center px-6 gap-3">
        <div className="flex items-center gap-2">
          <Cpu size={18} className="text-emerald-400" />
          <span className="font-semibold text-sm">AgentFlow</span>
          <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">BETA</span>
        </div>
        <div className="flex-1" />
        <span className="text-xs text-white/30">Autonomous AI Agent Platform</span>
      </nav>

      <div className="flex h-[calc(100vh-56px)]">
        {/* Left — Agent config */}
        <aside className="w-80 border-r border-white/[0.06] flex flex-col overflow-y-auto">
          <div className="p-5 border-b border-white/[0.06]">
            <p className="text-xs font-medium text-white/40 uppercase tracking-widest mb-3">Select Agent</p>
            <div className="space-y-2">
              {PRESET_AGENTS.map((agent) => (
                <button
                  key={agent.id}
                  onClick={() => {
                    setSelectedAgent(agent);
                    setGoal(agent.defaultGoal);
                    setActiveTools(agent.tools);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all bg-gradient-to-br ${agent.color} ${
                    selectedAgent.id === agent.id
                      ? `${agent.border} opacity-100`
                      : "border-white/[0.06] opacity-60 hover:opacity-80"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Bot size={13} className="text-white/60" />
                    <span className="text-xs font-semibold">{agent.name}</span>
                  </div>
                  <p className="text-[11px] text-white/40">{agent.description}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="p-5 border-b border-white/[0.06]">
            <p className="text-xs font-medium text-white/40 uppercase tracking-widest mb-3">Tools</p>
            <div className="space-y-1.5">
              {TOOLS.map(({ id, label, icon: Icon, color }) => (
                <label key={id} className="flex items-center gap-2.5 cursor-pointer group">
                  <input
                    type="checkbox"
                    checked={activeTools.includes(id)}
                    onChange={(e) =>
                      setActiveTools((prev) =>
                        e.target.checked ? [...prev, id] : prev.filter((t) => t !== id)
                      )
                    }
                    className="w-3.5 h-3.5 accent-emerald-500"
                  />
                  <Icon size={13} className={color} />
                  <span className="text-xs text-white/60 group-hover:text-white/80 transition-colors">{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-white/40 uppercase tracking-widest mb-2">Goal</p>
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={4}
              className="w-full bg-white/[0.04] border border-white/[0.08] rounded-xl p-3 text-xs text-white/80 outline-none resize-none focus:border-emerald-500/40 transition-all placeholder:text-white/20"
              placeholder="Describe what the agent should accomplish..."
            />
            <button
              onClick={status === "running" ? stopRun : startRun}
              disabled={!goal.trim()}
              className={`w-full mt-3 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all ${
                status === "running"
                  ? "bg-red-600/80 hover:bg-red-600 text-white"
                  : "bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-30 disabled:cursor-not-allowed"
              }`}
            >
              {status === "running" ? (
                <><XCircle size={15} /> Stop Agent</>
              ) : (
                <><Play size={15} fill="currentColor" /> Run Agent</>
              )}
            </button>
          </div>
        </aside>

        {/* Right — Live execution */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="h-12 border-b border-white/[0.06] flex items-center px-5 gap-3">
            <span className="text-xs font-medium text-white/40">Execution Log</span>
            <div className="flex-1" />
            {status !== "idle" && (
              <div className={`flex items-center gap-1.5 text-xs ${
                status === "running" ? "text-emerald-400" :
                status === "completed" ? "text-emerald-400" : "text-red-400"
              }`}>
                {status === "running" && <Loader2 size={12} className="animate-spin" />}
                {status === "completed" && <CheckCircle2 size={12} />}
                {status === "failed" && <XCircle size={12} />}
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3 font-mono text-xs">
            {steps.length === 0 && status === "idle" && (
              <div className="flex flex-col items-center justify-center h-full gap-4 font-sans">
                <div className="w-14 h-14 rounded-2xl bg-emerald-600/10 border border-emerald-500/20 flex items-center justify-center">
                  <Zap size={24} className="text-emerald-400" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium mb-1">AgentFlow Ready</p>
                  <p className="text-xs text-white/30 max-w-xs">
                    Configure your agent, set a goal, and watch it autonomously
                    plan and execute tasks in real time.
                  </p>
                </div>
              </div>
            )}

            {steps.map((step, i) => (
              <div key={i} className="space-y-1.5">
                {step.thought && (
                  <div className="flex gap-2">
                    <span className="text-white/20 shrink-0">#{step.iteration}</span>
                    <span className="text-purple-400/80">[think]</span>
                    <span className="text-white/50 leading-relaxed">{step.thought}</span>
                  </div>
                )}
                {step.action && (
                  <div className="flex gap-2">
                    <span className="text-white/20 shrink-0 invisible">#{step.iteration}</span>
                    <span className="text-emerald-400">[tool]</span>
                    <span className="text-emerald-300">{step.action}</span>
                    <span className="text-white/30">{step.actionInput}</span>
                  </div>
                )}
                {step.observation && (
                  <div className="flex gap-2">
                    <span className="text-white/20 shrink-0 invisible">#{step.iteration}</span>
                    <span className="text-amber-400">[obs]</span>
                    <span className="text-white/40 leading-relaxed line-clamp-3">{step.observation}</span>
                  </div>
                )}
              </div>
            ))}

            {status === "running" && (
              <div className="flex gap-2 items-center">
                <Loader2 size={11} className="text-emerald-400 animate-spin" />
                <span className="text-emerald-400/60">agent thinking...</span>
              </div>
            )}

            {result && (
              <div className="mt-4 p-4 bg-emerald-600/10 border border-emerald-500/20 rounded-xl font-sans">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle2 size={13} className="text-emerald-400" />
                  <span className="text-xs font-medium text-emerald-400">Final Answer</span>
                </div>
                <p className="text-xs text-white/70 leading-relaxed whitespace-pre-wrap">{result}</p>
              </div>
            )}

            <div ref={stepsEndRef} />
          </div>
        </main>
      </div>
    </div>
  );
}
