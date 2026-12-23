"use client";

import React, { useEffect, useState } from "react";
import { Send, Sparkles, X } from "lucide-react";
import { useFinance } from "@/context/FinanceContext";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTION_CHIPS = [
  "Quanto gastei com alimentação este mês?",
  "Onde posso economizar?",
  "Consigo guardar R$ 500 este mês?",
  "Quais assinaturas eu tenho?",
];

interface AiAssistantSheetProps {
  open: boolean;
  onClose: () => void;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

export function AiAssistantSheet({
  open,
  onClose,
  initialPrompt,
  onClearInitialPrompt,
}: AiAssistantSheetProps) {
  const { isDemoMode } = useFinance();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading || isDemoMode) return;

    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed },
    ];
    setMessages(nextMessages);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages.slice(-12) }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || "Não foi possível obter resposta.");
      }
      setMessages([...nextMessages, { role: "assistant", content: data.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao consultar assistente.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPrompt) {
      const p = initialPrompt;
      onClearInitialPrompt?.();
      if (!isDemoMode) {
        void sendPrompt(p);
      } else {
        setInput(p);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Assistente IA"
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl border border-borderSubtle bg-surface p-5 shadow-2xl sm:rounded-3xl safe-bottom">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emeraldAccent/15 text-emeraldAccent">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold">Assistente IA</h2>
              <p className="text-[11px] text-muted">
                Dados agregados são enviados ao Gemini para gerar a resposta.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar assistente"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-elevated text-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isDemoMode ? (
          <div className="rounded-2xl border border-borderSubtle bg-canvas p-5 text-center text-xs text-muted">
            Faça login para usar o assistente com seus dados reais.
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(chip)}
                  className="rounded-xl border border-borderSubtle bg-canvas px-2.5 py-1.5 text-[11px] font-medium text-ink transition-colors hover:border-emeraldAccent/50 hover:text-emeraldAccent disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto rounded-2xl border border-borderSubtle bg-canvas p-3 min-h-[200px]">
              {messages.length === 0 && (
                <p className="text-xs text-muted">
                  Pergunte sobre seus gastos, metas, reservas ou peça uma sugestão de economia.
                </p>
              )}
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "ml-8 bg-emeraldAccent/15 text-ink"
                      : "mr-4 border border-borderSubtle bg-surface text-ink"
                  }`}
                >
                  {m.content}
                </div>
              ))}
              {loading && (
                <p className="text-xs text-emeraldAccent animate-pulse">
                  Analisando seus números...
                </p>
              )}
              {error && <p className="text-xs text-roseAccent">{error}</p>}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(input);
              }}
              className="mt-3 flex gap-2"
            >
              <input
                type="text"
                value={input}
                maxLength={1000}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Pergunte sobre suas finanças..."
                className="flex-1 rounded-xl border border-borderSubtle bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-muted focus:border-emeraldAccent focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Enviar pergunta"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-emeraldAccent px-3 text-slate-950 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
