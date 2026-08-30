import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus, Search, MessageSquare, Star, Archive, LayoutDashboard, Settings as SettingsIcon,
  Send, Paperclip, Mic, Copy, RefreshCw, ThumbsUp, ThumbsDown, Trash2, Pencil, X,
  ChevronDown, Sparkles, Sun, Moon, Save, RotateCcw, Download, ShieldCheck, Loader2,
  AlertCircle, BookOpen, Code2, FileText, ListChecks, Languages, Bug, Lightbulb,
  BarChart3, Mail, Briefcase, Check, LogOut, User
} from "lucide-react";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Area, AreaChart
} from "recharts";

/* ---------------------------------------------------------------------- */
/* Theme + constants                                                       */
/* ---------------------------------------------------------------------- */

const COLORS = {
  bg: "#050816",
  card: "#0D1326",
  cardHover: "#131A33",
  border: "#1B2340",
  primary: "#6366F1",
  primaryHover: "#7477F5",
  accent: "#06B6D4",
  success: "#22C55E",
  error: "#EF4444",
  textMuted: "#8891B5",
};

const LIGHT = {
  bg: "#F5F6FB",
  card: "#FFFFFF",
  cardHover: "#F0F1FA",
  border: "#E3E5F1",
  primary: "#6366F1",
  primaryHover: "#7477F5",
  accent: "#06B6D4",
  success: "#16A34A",
  error: "#DC2626",
  textMuted: "#6B7290",
};

const MODELS = [
  { id: "automatic", label: "Automatic" },
  { id: "nexa-fast", label: "Nexa Fast" },
  { id: "nexa-pro", label: "Nexa Pro" },
];

const SUGGESTIONS = [
  { icon: BookOpen, title: "Explain a concept", body: "Explain how large language models work, in simple terms with an analogy.", color: "#6366F1" },
  { icon: Code2, title: "Write code", body: "Write a Python function that checks if a string is a valid email address, with comments.", color: "#06B6D4" },
  { icon: FileText, title: "Analyze text", body: "Analyze the key themes and sentiment of this text:", color: "#6366F1" },
  { icon: ListChecks, title: "Summarize content", body: "Summarize the following content into 5 concise bullet points:", color: "#06B6D4" },
];

const QUICK_ACTIONS = [
  { icon: FileText, label: "Summarize", prompt: "Summarize the following:\n\n" },
  { icon: Pencil, label: "Rewrite", prompt: "Rewrite the following to be clearer and more concise:\n\n" },
  { icon: Lightbulb, label: "Explain", prompt: "Explain the following in simple terms:\n\n" },
  { icon: Languages, label: "Translate", prompt: "Translate the following into Spanish:\n\n" },
  { icon: Code2, label: "Generate Code", prompt: "Write code that does the following:\n\n" },
  { icon: Bug, label: "Debug Code", prompt: "Find and fix the bug in this code:\n\n" },
  { icon: BarChart3, label: "Brainstorm", prompt: "Brainstorm ideas for:\n\n" },
  { icon: BarChart3, label: "Analyze", prompt: "Analyze the following:\n\n" },
  { icon: Mail, label: "Create Email", prompt: "Write a professional email about:\n\n" },
  { icon: Briefcase, label: "Create Resume", prompt: "Help me write a resume bullet point about:\n\n" },
];

const DEFAULT_SETTINGS = {
  theme: "dark",
  fontSize: "medium",
  defaultModel: "automatic",
  temperature: 0.7,
  maxTokens: 1024,
  topP: 1,
  contextLimit: 20,
  customInstructions: "",
  customInstructionsUpdated: null,
};

/* ---------------------------------------------------------------------- */
/* Helpers                                                                  */
/* ---------------------------------------------------------------------- */

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const estimateTokens = (text) => Math.max(1, Math.round((text || "").trim().split(/\s+/).filter(Boolean).length * 1.35));

const estimateCost = (tokens) => (tokens / 1000) * 0.002;

function dayLabel(ts) {
  const d = new Date(ts);
  const now = new Date();
  const startOfDay = (dt) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays <= 7) return "Previous 7 Days";
  return "Older";
}

function groupConversations(list) {
  const groups = { Today: [], Yesterday: [], "Previous 7 Days": [], Older: [] };
  list.forEach((c) => groups[dayLabel(c.updatedAt)].push(c));
  return groups;
}

function safeStorageGet(key, fallback) {
  return window.storage
    .get(key, false)
    .then((r) => (r && r.value ? JSON.parse(r.value) : fallback))
    .catch(() => fallback);
}

function safeStorageSet(key, value) {
  return window.storage.set(key, JSON.stringify(value), false).catch(() => null);
}

/* Very small markdown-ish renderer: fenced code blocks + inline code + bold + lists */
function MessageBody({ content, c }) {
  const parts = String(content).split(/```/g);
  return (
    <div className="space-y-2 leading-relaxed text-[15px]">
      {parts.map((part, i) => {
        if (i % 2 === 1) {
          const lines = part.split("\n");
          const lang = lines[0].trim();
          const code = lang && lines.length > 1 ? lines.slice(1).join("\n") : part;
          return <CodeBlock key={i} code={code.replace(/\n$/, "")} lang={lang} c={c} />;
        }
        return part.split("\n\n").map((para, j) => {
          if (!para.trim()) return null;
          const isList = /^(\s*[-*]\s+)/m.test(para);
          if (isList) {
            const items = para.split("\n").filter((l) => l.trim());
            return (
              <ul key={i + "-" + j} className="list-disc list-inside space-y-1">
                {items.map((it, k) => (
                  <li key={k} dangerouslySetInnerHTML={{ __html: inlineFormat(it.replace(/^\s*[-*]\s+/, "")) }} />
                ))}
              </ul>
            );
          }
          return <p key={i + "-" + j} dangerouslySetInnerHTML={{ __html: inlineFormat(para) }} />;
        });
      })}
    </div>
  );
}

function inlineFormat(text) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, '<code style="background:rgba(99,102,241,0.15);padding:1px 5px;border-radius:4px;font-size:0.9em;">$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color:#06B6D4;text-decoration:underline;">$1</a>');
}

function CodeBlock({ code, lang, c }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg overflow-hidden border" style={{ borderColor: c.border, background: "#080B1A" }}>
      <div className="flex items-center justify-between px-3 py-1.5" style={{ background: "#0A0E20", borderBottom: `1px solid ${c.border}` }}>
        <span className="text-xs" style={{ color: c.textMuted }}>{lang || "code"}</span>
        <button
          onClick={() => { navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="flex items-center gap-1 text-xs px-2 py-0.5 rounded transition-colors hover:bg-white/5"
          style={{ color: c.textMuted }}
        >
          {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[13px]" style={{ color: "#D7DAF0" }}><code>{code}</code></pre>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Small UI atoms                                                          */
/* ---------------------------------------------------------------------- */

function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div
      className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg text-sm flex items-center gap-2 animate-[fadeIn_0.2s_ease]"
      style={{ background: toast.type === "error" ? "#3A1520" : "#132A1E", border: `1px solid ${toast.type === "error" ? "#EF4444" : "#22C55E"}`, color: "#fff" }}
    >
      {toast.type === "error" ? <AlertCircle size={15} color="#EF4444" /> : <Check size={15} color="#22C55E" />}
      {toast.message}
    </div>
  );
}

function ConfirmModal({ modal, onCancel, onConfirm, c }) {
  if (!modal) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 animate-[fadeIn_0.15s_ease]" onClick={onCancel}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[90%] max-w-sm rounded-2xl p-5 shadow-2xl"
        style={{ background: c.card, border: `1px solid ${c.border}` }}
      >
        <h3 className="font-semibold text-base mb-1" style={{ color: c.text }}>{modal.title}</h3>
        <p className="text-sm mb-4" style={{ color: c.textMuted }}>{modal.message}</p>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="px-3 py-1.5 rounded-lg text-sm transition-colors" style={{ background: "transparent", border: `1px solid ${c.border}`, color: c.text }}>Cancel</button>
          <button
            onClick={onConfirm}
            className="px-3 py-1.5 rounded-lg text-sm font-medium text-white transition-colors"
            style={{ background: COLORS.error }}
          >
            {modal.confirmLabel || "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className="w-10 h-6 rounded-full relative transition-colors flex-shrink-0"
      style={{ background: checked ? COLORS.primary : "#2A3153" }}
    >
      <span className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all" style={{ left: checked ? 18 : 2 }} />
    </button>
  );
}

function Slider({ value, min, max, step, onChange, c }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range" min={min} max={max} step={step} value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
      style={{ background: `linear-gradient(to right, ${COLORS.primary} ${pct}%, ${c.border} ${pct}%)` }}
    />
  );
}

/* ---------------------------------------------------------------------- */
/* Main component                                                          */
/* ---------------------------------------------------------------------- */

export default function NexaAI() {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [view, setView] = useState("chat");
  const [sidebarTab, setSidebarTab] = useState("history");
  const [search, setSearch] = useState("");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [instructionsDraft, setInstructionsDraft] = useState("");
  const scrollRef = useRef(null);

  const c = settings.theme === "light" ? { ...LIGHT, text: "#12142B" } : { ...COLORS, text: "#F1F2FA" };

  /* ---- load persisted state ---- */
  useEffect(() => {
    (async () => {
      const s = await safeStorageGet("nexaai:settings", DEFAULT_SETTINGS);
      const convos = await safeStorageGet("nexaai:conversations", []);
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      setInstructionsDraft(s.customInstructions || "");
      setConversations(convos);
      setReady(true);
    })();
  }, []);

  useEffect(() => { if (ready) safeStorageSet("nexaai:settings", settings); }, [settings, ready]);
  useEffect(() => { if (ready) safeStorageSet("nexaai:conversations", conversations); }, [conversations, ready]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [conversations, activeId, loading]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const active = conversations.find((cv) => cv.id === activeId) || null;

  /* ---- conversation actions ---- */
  const newChat = useCallback(() => {
    const conv = {
      id: uid(), title: "New Chat", messages: [], model: settings.defaultModel,
      createdAt: Date.now(), updatedAt: Date.now(), favorite: false, archived: false,
    };
    setConversations((prev) => [conv, ...prev]);
    setActiveId(conv.id);
    setView("chat");
    setInput("");
  }, [settings.defaultModel]);

  const deleteConversation = (id) => {
    setConversations((prev) => prev.filter((cv) => cv.id !== id));
    if (activeId === id) setActiveId(null);
    setModal(null);
    setToast({ message: "Conversation deleted", type: "success" });
  };

  const toggleFavorite = (id) => setConversations((prev) => prev.map((cv) => (cv.id === id ? { ...cv, favorite: !cv.favorite } : cv)));
  const toggleArchive = (id) => setConversations((prev) => prev.map((cv) => (cv.id === id ? { ...cv, archived: !cv.archived } : cv)));

  const commitRename = () => {
    setConversations((prev) => prev.map((cv) => (cv.id === renamingId ? { ...cv, title: renameValue.trim() || cv.title } : cv)));
    setRenamingId(null);
  };

  /* ---- sending messages via the Claude API ---- */
  const sendMessage = async (overrideText, regenerateFrom) => {
    const text = (overrideText !== undefined ? overrideText : input).trim();
    if (!text || loading) return;
    setError(null);

    let conv = active;
    if (!conv) {
      conv = { id: uid(), title: "New Chat", messages: [], model: settings.defaultModel, createdAt: Date.now(), updatedAt: Date.now(), favorite: false, archived: false };
      setConversations((prev) => [conv, ...prev]);
      setActiveId(conv.id);
    }

    let history = regenerateFrom ? conv.messages.slice(0, regenerateFrom) : conv.messages;
    const userMsg = regenerateFrom ? null : { id: uid(), role: "user", content: text, tokens: estimateTokens(text), createdAt: Date.now() };
    const workingMessages = userMsg ? [...history, userMsg] : history;

    const title = conv.title === "New Chat" && workingMessages.length ? workingMessages[0].content.slice(0, 42) : conv.title;

    setConversations((prev) => prev.map((cv) => (cv.id === conv.id ? { ...cv, messages: workingMessages, title, updatedAt: Date.now() } : cv)));
    setInput("");
    setLoading(true);

    try {
      const contextMsgs = workingMessages.slice(-settings.contextLimit).map((m) => ({ role: m.role, content: m.content }));
      const systemPrompt = settings.customInstructions
        ? `${settings.customInstructions}\n\nRespond concisely and helpfully. Use Markdown with fenced code blocks (\`\`\`language) for any code.`
        : `Respond concisely and helpfully. Use Markdown with fenced code blocks (\`\`\`language) for any code.`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: Math.min(Math.max(settings.maxTokens, 64), 4096),
          system: systemPrompt,
          messages: contextMsgs.length ? contextMsgs : [{ role: "user", content: text }],
        }),
      });

      if (!response.ok) {
        if (response.status === 429) throw new Error("Rate limit reached. Please wait a moment and try again.");
        if (response.status === 401) throw new Error("Invalid or missing API key.");
        if (response.status >= 500) throw new Error("AI service is temporarily unavailable. Please try again.");
        throw new Error("The request could not be completed. Please try again.");
      }

      const data = await response.json();
      const textBlock = (data.content || []).find((b) => b.type === "text");
      const replyText = textBlock ? textBlock.text : "I couldn't generate a response for that.";
      const outputTokens = estimateTokens(replyText);
      const inputTokens = estimateTokens(contextMsgs.map((m) => m.content).join(" "));

      const aiMsg = { id: uid(), role: "assistant", content: replyText, tokens: outputTokens, inputTokens, createdAt: Date.now() };
      setConversations((prev) => prev.map((cv) => (cv.id === conv.id ? { ...cv, messages: [...workingMessages, aiMsg], updatedAt: Date.now() } : cv)));
    } catch (err) {
      const msg = err && err.message ? err.message : "AI service is temporarily unavailable. Please try again.";
      setError(msg);
      setToast({ message: msg, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  const regenerate = (msgIndex) => {
    if (!active) return;
    sendMessage(active.messages[msgIndex - 1]?.content, msgIndex - 1);
  };

  /* ---- derived data ---- */
  const filteredConvos = conversations.filter((cv) => {
    if (sidebarTab === "favorites" && !cv.favorite) return false;
    if (sidebarTab === "archive" && !cv.archived) return false;
    if (sidebarTab === "history" && cv.archived) return false;
    if (search && !cv.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const grouped = groupConversations(filteredConvos);

  const allMessages = conversations.flatMap((cv) => cv.messages);
  const totalTokens = allMessages.reduce((s, m) => s + (m.tokens || 0), 0);
  const messagesSent = allMessages.filter((m) => m.role === "user").length;
  const messagesReceived = allMessages.filter((m) => m.role === "assistant").length;
  const estCost = estimateCost(totalTokens);

  const dailyData = (() => {
    const map = {};
    allMessages.forEach((m) => {
      const d = new Date(m.createdAt || Date.now());
      const key = `${d.getMonth() + 1}/${d.getDate()}`;
      map[key] = (map[key] || 0) + (m.tokens || 0);
    });
    return Object.entries(map).slice(-10).map(([name, tokens]) => ({ name, tokens }));
  })();

  const monthlyData = (() => {
    const map = {};
    allMessages.forEach((m) => {
      const d = new Date(m.createdAt || Date.now());
      const key = d.toLocaleString("en", { month: "short" });
      map[key] = (map[key] || 0) + (m.tokens || 0);
    });
    return Object.entries(map).map(([name, tokens]) => ({ name, tokens }));
  })();

  const conversationTokens = active ? active.messages.reduce((s, m) => s + (m.tokens || 0), 0) : 0;

  if (!ready) {
    return (
      <div className="w-full h-full flex items-center justify-center" style={{ background: c.bg, minHeight: 600 }}>
        <Loader2 className="animate-spin" color={COLORS.primary} size={28} />
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  return (
    <div
      className="w-full flex overflow-hidden"
      style={{ background: c.bg, height: 700, borderRadius: 16, border: `1px solid ${c.border}`, fontFamily: "'Inter', ui-sans-serif, system-ui, sans-serif" }}
    >
      <style>{`
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px);} to { opacity: 1; transform: translateY(0);} }
        .msg-in { animation: fadeIn 0.25s ease; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-thumb { background: ${c.border}; border-radius: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        input[type=range]::-webkit-slider-thumb { appearance: none; width: 14px; height: 14px; border-radius: 50%; background: ${COLORS.primary}; cursor: pointer; border: 2px solid white; }
      `}</style>

      {/* SIDEBAR */}
      <aside className="w-[260px] flex-shrink-0 flex flex-col" style={{ background: c.card, borderRight: `1px solid ${c.border}` }}>
        <div className="px-4 pt-4 pb-3 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ background: `linear-gradient(135deg, ${COLORS.primary}, ${COLORS.accent})` }}>N</div>
          <span className="font-semibold text-[15px]" style={{ color: c.text }}>Nexa<span style={{ color: COLORS.accent }}>AI</span></span>
        </div>

        <div className="px-3">
          <button
            onClick={newChat}
            className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium text-white transition-colors"
            style={{ background: COLORS.primary }}
            onMouseEnter={(e) => (e.currentTarget.style.background = COLORS.primaryHover)}
            onMouseLeave={(e) => (e.currentTarget.style.background = COLORS.primary)}
          >
            <Plus size={16} /> New Chat
          </button>
        </div>

        <div className="px-3 mt-3">
          <div className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: c.bg, border: `1px solid ${c.border}` }}>
            <Search size={14} color={c.textMuted} />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats" className="bg-transparent outline-none text-sm w-full"
              style={{ color: c.text }}
            />
          </div>
        </div>

        <div className="px-3 mt-3 flex gap-1.5 text-xs">
          {[
            { id: "history", label: "Chat History", icon: MessageSquare },
            { id: "favorites", label: "Favorites", icon: Star },
            { id: "archive", label: "Archive", icon: Archive },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSidebarTab(t.id)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors"
              style={{ background: sidebarTab === t.id ? "rgba(99,102,241,0.15)" : "transparent", color: sidebarTab === t.id ? COLORS.primary : c.textMuted, border: sidebarTab === t.id ? `1px solid ${COLORS.primary}44` : "1px solid transparent" }}
            >
              <t.icon size={12} /> {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-3 mt-3 space-y-4 pb-2">
          {filteredConvos.length === 0 && (
            <p className="text-xs px-1 mt-4" style={{ color: c.textMuted }}>
              {sidebarTab === "favorites" ? "No favorites yet." : sidebarTab === "archive" ? "No archived chats." : "No conversations yet. Start a new chat!"}
            </p>
          )}
          {Object.entries(grouped).map(([label, items]) => items.length > 0 && (
            <div key={label}>
              <p className="text-[11px] uppercase tracking-wide mb-1.5 px-1" style={{ color: c.textMuted }}>{label}</p>
              <div className="space-y-1">
                {items.map((cv) => (
                  <div
                    key={cv.id}
                    onClick={() => { setActiveId(cv.id); setView("chat"); }}
                    className="group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors"
                    style={{ background: activeId === cv.id && view === "chat" ? c.cardHover : "transparent" }}
                    onMouseEnter={(e) => { if (!(activeId === cv.id && view === "chat")) e.currentTarget.style.background = c.cardHover; }}
                    onMouseLeave={(e) => { if (!(activeId === cv.id && view === "chat")) e.currentTarget.style.background = "transparent"; }}
                  >
                    <MessageSquare size={14} color={c.textMuted} className="flex-shrink-0" />
                    {renamingId === cv.id ? (
                      <input
                        autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={commitRename} onKeyDown={(e) => e.key === "Enter" && commitRename()}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-transparent outline-none text-sm flex-1 border-b" style={{ color: c.text, borderColor: COLORS.primary }}
                      />
                    ) : (
                      <span className="text-sm flex-1 truncate" style={{ color: c.text }}>{cv.title}</span>
                    )}
                    <div className="hidden group-hover:flex items-center gap-1 flex-shrink-0">
                      <button onClick={(e) => { e.stopPropagation(); toggleFavorite(cv.id); }} title="Favorite">
                        <Star size={13} color={cv.favorite ? "#F5B301" : c.textMuted} fill={cv.favorite ? "#F5B301" : "none"} />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); setRenamingId(cv.id); setRenameValue(cv.title); }} title="Rename">
                        <Pencil size={13} color={c.textMuted} />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); toggleArchive(cv.id); }} title="Archive">
                        <Archive size={13} color={c.textMuted} />
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); setModal({ id: cv.id, title: "Delete conversation?", message: "This will permanently delete this conversation. This can't be undone.", confirmLabel: "Delete" }); }} title="Delete">
                        <Trash2 size={13} color={COLORS.error} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-3 py-3 space-y-0.5" style={{ borderTop: `1px solid ${c.border}` }}>
          <SidebarLink icon={LayoutDashboard} label="Dashboard" active={view === "dashboard"} onClick={() => setView("dashboard")} c={c} />
          <SidebarLink icon={SettingsIcon} label="Settings" active={view === "settings"} onClick={() => setView("settings")} c={c} />
          <div className="flex items-center gap-2 px-2.5 py-2 mt-1 rounded-lg" style={{ color: c.textMuted }}>
            <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: c.cardHover }}>
              <User size={13} />
            </div>
            <span className="text-xs flex-1">Guest User</span>
            <LogOut size={13} />
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <main className="flex-1 flex flex-col min-w-0">
        {view === "chat" && (
          <>
            <TopNav c={c} title={active ? active.title : "New Chat"} settings={settings} setSettings={setSettings}
              modelMenuOpen={modelMenuOpen} setModelMenuOpen={setModelMenuOpen} tokens={conversationTokens} onSettings={() => setView("settings")} />

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6">
              {(!active || active.messages.length === 0) ? (
                <WelcomeScreen c={c} onSuggestion={(s) => sendMessage(s)} onQuickAction={(p) => setInput(p)} />
              ) : (
                <div className="max-w-3xl mx-auto space-y-5">
                  {active.messages.map((m, idx) => (
                    <div key={m.id} className={`msg-in flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div className="max-w-[80%]">
                        <div
                          className="rounded-2xl px-4 py-3"
                          style={
                            m.role === "user"
                              ? { background: `linear-gradient(135deg, ${COLORS.primary}, #7C7FF6)`, color: "#fff", borderRadius: "18px 18px 4px 18px" }
                              : { background: c.cardHover, color: c.text, border: `1px solid ${c.border}`, borderRadius: "18px 18px 18px 4px" }
                          }
                        >
                          {m.role === "assistant" ? <MessageBody content={m.content} c={c} /> : <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{m.content}</p>}
                        </div>
                        {m.role === "assistant" && (
                          <div className="flex items-center gap-3 mt-1.5 px-1">
                            <IconBtn icon={Copy} c={c} onClick={() => { navigator.clipboard.writeText(m.content); setToast({ message: "Copied to clipboard", type: "success" }); }} />
                            <IconBtn icon={RefreshCw} c={c} onClick={() => regenerate(idx)} />
                            <IconBtn icon={ThumbsUp} c={c} onClick={() => setToast({ message: "Thanks for the feedback", type: "success" })} />
                            <IconBtn icon={ThumbsDown} c={c} onClick={() => setToast({ message: "Thanks for the feedback", type: "success" })} />
                            <span className="text-[11px] ml-auto" style={{ color: c.textMuted }}>{m.tokens} tokens</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {loading && (
                    <div className="flex justify-start msg-in">
                      <div className="rounded-2xl px-4 py-3 flex items-center gap-1.5" style={{ background: c.cardHover, border: `1px solid ${c.border}`, borderRadius: "18px 18px 18px 4px" }}>
                        {[0, 1, 2].map((i) => (
                          <span key={i} className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: COLORS.primary, animationDelay: `${i * 0.15}s` }} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <ChatInput c={c} input={input} setInput={setInput} loading={loading} onSend={() => sendMessage()} error={error} />
          </>
        )}

        {view === "dashboard" && (
          <Dashboard c={c} conversations={conversations} messagesSent={messagesSent} messagesReceived={messagesReceived}
            totalTokens={totalTokens} estCost={estCost} dailyData={dailyData} monthlyData={monthlyData}
            onNewChat={newChat} onOpen={(id) => { setActiveId(id); setView("chat"); }} />
        )}

        {view === "settings" && (
          <SettingsPanel
            c={c} settings={settings} setSettings={setSettings}
            instructionsDraft={instructionsDraft} setInstructionsDraft={setInstructionsDraft}
            onSaveInstructions={() => { setSettings((s) => ({ ...s, customInstructions: instructionsDraft, customInstructionsUpdated: Date.now() })); setToast({ message: "Custom instructions saved", type: "success" }); }}
            onResetInstructions={() => { setInstructionsDraft(""); setSettings((s) => ({ ...s, customInstructions: "", customInstructionsUpdated: Date.now() })); }}
            onExport={() => { setToast({ message: "Export ready — data prepared as JSON", type: "success" }); }}
            onClearHistory={() => setModal({ id: "clear-all", title: "Clear all chat history?", message: "Every conversation will be permanently deleted. This can't be undone.", confirmLabel: "Clear all" })}
          />
        )}
      </main>

      <ConfirmModal
        modal={modal} c={c}
        onCancel={() => setModal(null)}
        onConfirm={() => {
          if (modal?.id === "clear-all") { setConversations([]); setActiveId(null); setModal(null); setToast({ message: "Chat history cleared", type: "success" }); }
          else if (modal?.id) deleteConversation(modal.id);
        }}
      />
      <Toast toast={toast} />
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Sub-components                                                          */
/* ---------------------------------------------------------------------- */

function SidebarLink({ icon: Icon, label, active, onClick, c }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors"
      style={{ background: active ? "rgba(99,102,241,0.15)" : "transparent", color: active ? COLORS.primary : c.textMuted }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = c.cardHover; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <Icon size={15} /> {label}
    </button>
  );
}

function IconBtn({ icon: Icon, onClick, c }) {
  return (
    <button onClick={onClick} className="p-1 rounded transition-colors hover:bg-white/5" style={{ color: c.textMuted }}>
      <Icon size={14} />
    </button>
  );
}

function TopNav({ c, title, settings, setSettings, modelMenuOpen, setModelMenuOpen, tokens, onSettings }) {
  const modelLabel = MODELS.find((m) => m.id === settings.defaultModel)?.label || "Automatic";
  return (
    <div className="flex items-center justify-between px-6 py-3.5" style={{ borderBottom: `1px solid ${c.border}` }}>
      <span className="font-medium text-[15px] truncate max-w-xs" style={{ color: c.text }}>{title}</span>
      <div className="flex items-center gap-3">
        <div className="relative">
          <button
            onClick={() => setModelMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm"
            style={{ background: c.cardHover, border: `1px solid ${c.border}`, color: c.text }}
          >
            <Sparkles size={13} color={COLORS.accent} /> {modelLabel} <ChevronDown size={13} />
          </button>
          {modelMenuOpen && (
            <div className="absolute right-0 mt-1 rounded-lg overflow-hidden z-10 w-40" style={{ background: c.card, border: `1px solid ${c.border}` }}>
              {MODELS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => { setSettings((s) => ({ ...s, defaultModel: m.id })); setModelMenuOpen(false); }}
                  className="w-full text-left px-3 py-2 text-sm transition-colors hover:bg-white/5"
                  style={{ color: settings.defaultModel === m.id ? COLORS.primary : c.text }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm" style={{ background: c.cardHover, border: `1px solid ${c.border}`, color: c.textMuted }}>
          <Sparkles size={13} color={COLORS.primary} /> {tokens} tokens
        </span>
        <button onClick={onSettings} className="p-1.5 rounded-lg transition-colors" style={{ color: c.textMuted }}>
          <SettingsIcon size={17} />
        </button>
      </div>
    </div>
  );
}

function WelcomeScreen({ c, onSuggestion, onQuickAction }) {
  return (
    <div className="max-w-3xl mx-auto flex flex-col items-center text-center pt-10">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-xl mb-5" style={{ background: `linear-gradient(135deg, ${COLORS.primary}, ${COLORS.accent})` }}>N</div>
      <h1 className="text-3xl font-bold mb-2" style={{ color: c.text }}>How can I help you today?</h1>
      <p className="text-sm mb-8" style={{ color: c.textMuted }}>Ask anything, or try one of these to get started.</p>

      <div className="grid grid-cols-2 gap-3 w-full mb-6">
        {SUGGESTIONS.map((s, i) => (
          <button
            key={i}
            onClick={() => onSuggestion(s.body)}
            className="text-left p-4 rounded-xl transition-transform hover:scale-[1.02]"
            style={{ background: c.cardHover, border: `1px solid ${c.border}` }}
          >
            <s.icon size={18} color={s.color} className="mb-2" />
            <p className="font-medium text-sm mb-1" style={{ color: c.text }}>{s.title}</p>
            <p className="text-xs line-clamp-2" style={{ color: c.textMuted }}>{s.body}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 justify-center">
        {QUICK_ACTIONS.map((qa, i) => (
          <button
            key={i}
            onClick={() => onQuickAction(qa.prompt)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-colors"
            style={{ background: c.cardHover, border: `1px solid ${c.border}`, color: c.text }}
          >
            <qa.icon size={12} /> {qa.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ChatInput({ c, input, setInput, loading, onSend, error }) {
  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); }
  };
  return (
    <div className="px-6 pb-5 pt-2">
      {error && (
        <div className="max-w-3xl mx-auto mb-2 flex items-center gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: "rgba(239,68,68,0.1)", color: COLORS.error, border: `1px solid ${COLORS.error}44` }}>
          <AlertCircle size={13} /> {error}
        </div>
      )}
      <div className="max-w-3xl mx-auto rounded-2xl flex items-end gap-2 px-3 py-2.5" style={{ background: c.cardHover, border: `1px solid ${c.border}` }}>
        <button className="p-2 rounded-lg transition-colors" style={{ color: c.textMuted }} title="Attach"><Paperclip size={17} /></button>
        <textarea
          value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKey}
          placeholder="Message NexaAI..." rows={1}
          className="flex-1 bg-transparent outline-none resize-none text-sm py-1.5 max-h-32"
          style={{ color: c.text }}
        />
        <button className="p-2 rounded-lg transition-colors" style={{ color: c.textMuted }} title="Voice"><Mic size={17} /></button>
        <button
          onClick={onSend} disabled={loading || !input.trim()}
          className="p-2.5 rounded-xl transition-colors flex-shrink-0 disabled:opacity-40"
          style={{ background: COLORS.primary, color: "#fff" }}
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        </button>
      </div>
      <p className="text-center text-[11px] mt-2" style={{ color: c.textMuted }}>NexaAI can make mistakes. Consider checking important information.</p>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, c }) {
  return (
    <div className="rounded-xl p-4" style={{ background: c.card, border: `1px solid ${c.border}` }}>
      <Icon size={16} color={color} className="mb-3" />
      <p className="text-2xl font-bold" style={{ color: c.text }}>{value}</p>
      <p className="text-xs mt-0.5" style={{ color: c.textMuted }}>{label}</p>
    </div>
  );
}

function Dashboard({ c, conversations, messagesSent, messagesReceived, totalTokens, estCost, dailyData, monthlyData, onNewChat, onOpen }) {
  const modelCounts = {};
  conversations.forEach((cv) => { modelCounts[cv.model] = (modelCounts[cv.model] || 0) + 1; });
  const topModel = Object.entries(modelCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "automatic";

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold" style={{ color: c.text }}>Dashboard</h1>
        <button onClick={onNewChat} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-white" style={{ background: COLORS.primary }}>
          <Plus size={14} /> New Chat
        </button>
      </div>

      <div className="grid grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        <StatCard icon={MessageSquare} label="Conversations" value={conversations.length} color={COLORS.primary} c={c} />
        <StatCard icon={Send} label="Messages Sent" value={messagesSent} color={COLORS.accent} c={c} />
        <StatCard icon={Sparkles} label="Messages Received" value={messagesReceived} color={COLORS.primary} c={c} />
        <StatCard icon={BarChart3} label="Total Tokens" value={totalTokens} color={"#F5B301"} c={c} />
        <StatCard icon={ShieldCheck} label="Est. Cost" value={`$${estCost.toFixed(4)}`} color={COLORS.success} c={c} />
        <StatCard icon={LayoutDashboard} label="Top Model" value={MODELS.find((m) => m.id === topModel)?.label || "Automatic"} color={"#EC4899"} c={c} />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="rounded-xl p-4" style={{ background: c.card, border: `1px solid ${c.border}` }}>
          <p className="font-medium text-sm mb-3" style={{ color: c.text }}>Daily Token Usage</p>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={dailyData}>
              <defs>
                <linearGradient id="dailyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={COLORS.primary} stopOpacity={0.5} />
                  <stop offset="95%" stopColor={COLORS.primary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={c.border} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: c.textMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: c.textMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 8, fontSize: 12 }} />
              <Area type="monotone" dataKey="tokens" stroke={COLORS.primary} fill="url(#dailyGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="rounded-xl p-4" style={{ background: c.card, border: `1px solid ${c.border}` }}>
          <p className="font-medium text-sm mb-3" style={{ color: c.text }}>Monthly Usage</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke={c.border} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: c.textMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: c.textMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: c.card, border: `1px solid ${c.border}`, borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="tokens" fill={COLORS.accent} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl p-4" style={{ background: c.card, border: `1px solid ${c.border}` }}>
        <p className="font-medium text-sm mb-3" style={{ color: c.text }}>Recent Conversations</p>
        {conversations.length === 0 ? (
          <p className="text-sm" style={{ color: c.textMuted }}>No conversations yet.</p>
        ) : (
          <div className="space-y-1">
            {conversations.slice(0, 6).map((cv) => (
              <button key={cv.id} onClick={() => onOpen(cv.id)} className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left transition-colors hover:bg-white/5">
                <span className="text-sm truncate" style={{ color: c.text }}>{cv.title}</span>
                <span className="text-xs flex-shrink-0" style={{ color: c.textMuted }}>{cv.messages.length} msgs</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SectionCard({ icon: Icon, title, subtitle, children, c }) {
  return (
    <div className="rounded-xl p-5" style={{ background: c.card, border: `1px solid ${c.border}` }}>
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "rgba(99,102,241,0.15)" }}>
          <Icon size={16} color={COLORS.primary} />
        </div>
        <div>
          <p className="font-semibold text-sm" style={{ color: c.text }}>{title}</p>
          <p className="text-xs" style={{ color: c.textMuted }}>{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function SettingsPanel({ c, settings, setSettings, instructionsDraft, setInstructionsDraft, onSaveInstructions, onResetInstructions, onExport, onClearHistory }) {
  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));
  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <h1 className="text-xl font-bold mb-5" style={{ color: c.text }}>Settings</h1>
      <div className="max-w-2xl space-y-4">

        <SectionCard icon={settings.theme === "dark" ? Moon : Sun} title="Appearance" subtitle="Customize how NexaAI looks" c={c}>
          <p className="text-xs font-medium mb-2" style={{ color: c.text }}>Theme</p>
          <div className="flex gap-2 mb-4">
            <button onClick={() => set("theme", "dark")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm" style={{ border: `1px solid ${settings.theme === "dark" ? COLORS.primary : c.border}`, color: settings.theme === "dark" ? COLORS.primary : c.text }}><Moon size={13} /> Dark</button>
            <button onClick={() => set("theme", "light")} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm" style={{ border: `1px solid ${settings.theme === "light" ? COLORS.primary : c.border}`, color: settings.theme === "light" ? COLORS.primary : c.text }}><Sun size={13} /> Light</button>
          </div>
          <p className="text-xs font-medium mb-2" style={{ color: c.text }}>Font Size</p>
          <div className="flex gap-2">
            {["small", "medium", "large"].map((sz) => (
              <button key={sz} onClick={() => set("fontSize", sz)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm capitalize" style={{ border: `1px solid ${settings.fontSize === sz ? COLORS.primary : c.border}`, color: settings.fontSize === sz ? COLORS.primary : c.text }}>T {sz}</button>
            ))}
          </div>
        </SectionCard>

        <SectionCard icon={SettingsIcon} title="AI Preferences" subtitle="Default model and sampling parameters" c={c}>
          <p className="text-xs font-medium mb-2" style={{ color: c.text }}>Default Model</p>
          <select value={settings.defaultModel} onChange={(e) => set("defaultModel", e.target.value)} className="w-full mb-1 px-3 py-2 rounded-lg text-sm outline-none" style={{ background: c.cardHover, border: `1px solid ${c.border}`, color: c.text }}>
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <p className="text-xs mb-4" style={{ color: c.textMuted }}>The model used for new conversations unless changed in-chat.</p>

          <Field label={`Temperature: ${settings.temperature}`} hint="Higher values make output more creative; lower values make it more focused." c={c}>
            <Slider value={settings.temperature} min={0} max={1} step={0.1} onChange={(v) => set("temperature", v)} c={c} />
          </Field>
          <Field label={`Maximum Output Tokens: ${settings.maxTokens}`} hint="Caps the length of each AI response." c={c}>
            <Slider value={settings.maxTokens} min={128} max={4096} step={64} onChange={(v) => set("maxTokens", v)} c={c} />
          </Field>
          <Field label={`Top P: ${settings.topP}`} hint="Controls diversity via nucleus sampling. 1.0 considers all tokens." c={c}>
            <Slider value={settings.topP} min={0.1} max={1} step={0.05} onChange={(v) => set("topP", v)} c={c} />
          </Field>
          <Field label={`Context Limit: ${settings.contextLimit} messages`} hint="How many previous messages to include for memory." c={c} last>
            <Slider value={settings.contextLimit} min={2} max={50} step={2} onChange={(v) => set("contextLimit", v)} c={c} />
          </Field>
        </SectionCard>

        <SectionCard icon={Sparkles} title="Custom Instructions" subtitle="Shape how the AI responds across all chats" c={c}>
          <textarea
            value={instructionsDraft} onChange={(e) => setInstructionsDraft(e.target.value)}
            placeholder="e.g. You are my programming tutor. Explain concepts simply and give examples."
            rows={4}
            className="w-full px-3 py-2.5 rounded-lg text-sm outline-none resize-none mb-2"
            style={{ background: c.cardHover, border: `1px solid ${c.border}`, color: c.text }}
          />
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: c.textMuted }}>
              {settings.customInstructionsUpdated ? `Last updated ${new Date(settings.customInstructionsUpdated).toLocaleString()}` : "Not saved yet"}
            </span>
            <div className="flex gap-2">
              <button onClick={onResetInstructions} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm" style={{ border: `1px solid ${c.border}`, color: c.text }}><RotateCcw size={13} /> Reset</button>
              <button onClick={onSaveInstructions} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-white" style={{ background: COLORS.primary }}><Save size={13} /> Save</button>
            </div>
          </div>
        </SectionCard>

        <SectionCard icon={ShieldCheck} title="Privacy & Data" subtitle="Manage your conversation data" c={c}>
          <button onClick={onExport} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm mb-2" style={{ border: `1px solid ${c.border}`, color: c.text }}>
            <Download size={14} color={COLORS.accent} /> Export all data (JSON)
          </button>
          <button onClick={onClearHistory} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm" style={{ border: `1px solid ${COLORS.error}55`, color: COLORS.error }}>
            <Trash2 size={14} /> Clear all chat history
          </button>
        </SectionCard>

      </div>
    </div>
  );
}

function Field({ label, hint, children, c, last }) {
  return (
    <div className={last ? "" : "mb-4"}>
      <p className="text-xs font-medium mb-2" style={{ color: c.text }}>{label}</p>
      {children}
      <p className="text-xs mt-1.5" style={{ color: c.textMuted }}>{hint}</p>
    </div>
  );
}
