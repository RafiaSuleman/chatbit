"use client";

import {
  ArrowRight, ArrowUp, BookOpen, Check, Code2, Copy, Feather, Plus,
  Sparkles, Square,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { MAX_HISTORY_MESSAGES, MAX_PROMPT_LENGTH, personas } from "@/lib/personas";
import { readReply } from "@/lib/read-reply";

const icons = { assistant: Sparkles, developer: Code2, study: BookOpen, writer: Feather };
const suggestions = [
  { persona: "developer", label: "Write some code", prompt: "Show me a JavaScript function that removes duplicates from an array." },
  { persona: "study", label: "Learn something", prompt: "Explain how a browser loads a web page, step by step." },
  { persona: "writer", label: "Improve my writing", prompt: "Help me write a friendly email asking for feedback on a project." },
];

function textFromNode(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  return node?.props ? textFromNode(node.props.children) : "";
}

function CodeBlock({ children }) {
  const [copyStatus, setCopyStatus] = useState("");
  const timer = useRef(null);
  const language = children?.props?.className?.match(/\blanguage-([\w+-]+)/)?.[1] || "text";

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(textFromNode(children).replace(/\n$/, ""));
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyStatus(""), 1800);
  }

  return (
    <div className="code-block">
      <div className="code-toolbar">
        <span>{language}</span>
        <button type="button" onClick={copyCode}>
          {copyStatus === "Copied" ? <Check size={14} /> : <Copy size={14} />}
          {copyStatus || "Copy code"}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

const markdownComponents = { pre: CodeBlock };

export default function Chat({ isDemo }) {
  const [personaId, setPersonaId] = useState("assistant");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(null);
  const composer = useRef(null);
  const thread = useRef(null);
  const followThread = useRef(true);
  const persona = personas.find(({ id }) => id === personaId);
  const PersonaIcon = icons[personaId];

  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (followThread.current && thread.current) {
      thread.current.scrollTop = thread.current.scrollHeight;
    }
  }, [messages, error]);

  function resetChat() {
    active.current?.abort();
    active.current = null;
    setMessages([]);
    setDraft("");
    setError("");
    setStreaming(false);
    composer.current?.focus();
  }

  async function send(text = draft, nextPersona = personaId) {
    const content = text.trim();
    if (!content || content.length > MAX_PROMPT_LENGTH || active.current) return;

    const controller = new AbortController();
    active.current = controller;
    followThread.current = true;

    const user = { id: crypto.randomUUID(), role: "user", content };
    const assistant = { id: crypto.randomUUID(), role: "assistant", content: "", persona: nextPersona };
    const history = [...messages.filter(({ content }) => content.trim()), user];
    setPersonaId(nextPersona);
    setMessages([...messages, user, assistant]);
    setDraft("");
    setError("");
    setStreaming(true);

    let reply = "";
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona: nextPersona,
          messages: history.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      });
      await readReply(response, (delta) => {
        if (active.current !== controller) return;
        reply += delta;
        const content = reply;
        setMessages((current) => current.map((message) => (
          message.id === assistant.id ? { ...message, content } : message
        )));
      });
      if (!reply.trim()) throw new Error("The assistant returned an empty reply. Try again.");
    } catch (failure) {
      if (active.current === controller && !controller.signal.aborted) {
        setError(failure.message);
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        if (!reply.trim()) setMessages((current) => current.filter(({ id }) => id !== assistant.id));
        setStreaming(false);
      }
    }
  }

  return (
    <div className="chat-shell grid h-dvh">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon"><Sparkles size={20} /></span>
          <span>Relay</span>
        </div>

        <button className="new-chat" type="button" onClick={resetChat}>
          <Plus size={18} /> New chat
        </button>

        <div className="persona-section">
          <h2>Personas</h2>
          {personas.map((item) => {
            const Icon = icons[item.id];
            return (
              <button
                type="button"
                key={item.id}
                className="persona-button"
                aria-pressed={item.id === personaId}
                disabled={streaming}
                onClick={() => setPersonaId(item.id)}
              >
                <span className="persona-icon"><Icon size={17} /></span>
                <span>{item.name}<small>{item.description}</small></span>
                {item.id === personaId && <Check className="persona-check" size={15} />}
              </button>
            );
          })}
        </div>
      </aside>

      <main className="chat-main">
        <header className="chat-header">
          <div className="header-persona">
            <span className="persona-icon"><PersonaIcon size={18} /></span>
            <div className="desktop-persona">
              <strong>{persona.name}</strong>
              <small>{persona.description}</small>
            </div>
            <select
              className="mobile-persona"
              aria-label="Persona"
              value={personaId}
              onChange={(event) => setPersonaId(event.target.value)}
              disabled={streaming}
            >
              {personas.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </div>
          <div className="header-actions">
            {isDemo && <span className="mode"><i /> Demo mode</span>}
            <button className="mobile-new" type="button" onClick={resetChat} aria-label="New chat"><Plus size={20} /></button>
          </div>
        </header>

        <div
          className="thread min-w-0 overflow-auto overscroll-contain"
          ref={thread}
          onScroll={(event) => {
            const element = event.currentTarget;
            followThread.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
          }}
        >
          {messages.length === 0 ? (
            <section className="welcome flex min-h-full flex-col items-center justify-center text-center">
              <div className="welcome-mark"><Sparkles size={31} strokeWidth={1.6} /></div>
              <h1>What can I help with?</h1>
              <p>Ask a question, work through a problem, or start a draft.</p>
              <div className="suggestions">
                {suggestions.map(({ persona, label, prompt }) => {
                  const Icon = icons[persona];
                  return (
                    <button type="button" key={persona} onClick={() => send(prompt, persona)}>
                      <Icon size={17} /> <span>{label}</span> <ArrowRight size={15} />
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className="messages flex flex-col gap-[26px]" aria-label="Conversation">
              {messages.map((message) => {
                if (message.role === "user") {
                  return <article key={message.id} className="user-message"><span className="sr-only">You: </span>{message.content}</article>;
                }

                const Icon = icons[message.persona];
                const name = personas.find(({ id }) => id === message.persona).name;
                return (
                  <article className="assistant-message" key={message.id}>
                    <span className="persona-icon"><Icon size={17} /></span>
                    <div className="assistant-body">
                      <h2>{name}</h2>
                      {message.content ? (
                        <div className="markdown">
                          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>
                            {message.content}
                          </ReactMarkdown>
                        </div>
                      ) : <span className="thinking" role="status">Thinking…</span>}
                    </div>
                  </article>
                );
              })}
              {error && <p className="error-message" role="alert">{error}</p>}
            </section>
          )}
        </div>

        <footer className="composer-area">
          <form className="composer flex items-end" onSubmit={(event) => { event.preventDefault(); send(); }}>
            <textarea
              ref={composer}
              aria-label="Message"
              placeholder="Message Relay…"
              rows={2}
              maxLength={MAX_PROMPT_LENGTH}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  send();
                }
              }}
            />
            {streaming ? (
              <button className="send-button" type="button" aria-label="Stop response" onClick={() => active.current?.abort()}>
                <Square size={17} fill="currentColor" />
              </button>
            ) : (
              <button className="send-button" type="submit" aria-label="Send message" disabled={!draft.trim()}>
                <ArrowUp size={21} />
              </button>
            )}
          </form>
          <p className="composer-hint">{isDemo ? "Demo replies are examples. Add a Groq or OpenAI API key for live answers." : "Enter to send · Shift + Enter for a new line"}</p>
        </footer>
      </main>
    </div>
  );
}
