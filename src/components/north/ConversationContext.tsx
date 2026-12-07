import { createContext, useContext, useRef, useState, useCallback, useEffect } from "react";

import { authClient } from "@/lib/auth-client";
import { accessFromHistoryStatus, type ConversationAccess } from "@/lib/conversation-access";
import { welcomeBack, welcomeFirst } from "@/lib/greetings";

export interface ChatMessage {
  id: string;
  role: "user" | "north";
  text: string;
  /** mantido por compatibilidade: a mensagem aparece inteira */
  shown: string;
  done: boolean;
}

interface ConversationContextValue {
  value: string;
  setValue: (v: string) => void;
  messages: ChatMessage[];
  thinking: boolean;
  /** true quando o usuário rolou a tela ou iniciou a conversa — a marca recolhe */
  engaged: boolean;
  /** e-mail de quem está com a conversa salva, ou null */
  account: string | null;
  /** "open" só com sessão válida (/api/history 200); visitante fica em "closed" e vê a entrada */
  access: ConversationAccess;
  send: (text: string) => void;
  /** envia uma fala da voz de reserva e devolve a resposta da North (ou null se cancelada) */
  talk: (text: string) => Promise<string | null>;
  clear: () => void;
  /** sai da conta e limpa a conversa da tela */
  signOut: () => Promise<void>;
}

const ConversationContext = createContext<ConversationContextValue | null>(null);

/** espera o véu de abertura (LightIntro) se dissolver antes de falar */
const INTRO_MS = 1500;

const uid = () => Math.random().toString(36).slice(2);
const rand = (min: number, max: number) => min + Math.random() * (max - min);

const STORAGE_KEY = "north.apresentou";

export function ConversationProvider({ children }: { children: React.ReactNode }) {
  const [value, setValue] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [account, setAccount] = useState<string | null>(null);
  const [access, setAccess] = useState<ConversationAccess>("checking");

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const generation = useRef(0);
  const welcomed = useRef(false);
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  /** como a pessoa quer ser chamada (display_name do perfil); null = saudação neutra */
  const nameRef = useRef<string | null>(null);

  messagesRef.current = messages;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimers();
      abort.current?.abort();
    };
  }, []);

  /** publica uma fala da North inteira, de uma vez */
  const say = useCallback((text: string, onDone?: () => void) => {
    setMessages((m) => {
      const last = m[m.length - 1];
      if (last && last.role === "north" && last.text === text) return m;
      return [...m, { id: uid(), role: "north", text, shown: text, done: true }];
    });
    onDone?.();
  }, []);

  const respondMany = useCallback(
    (texts: string[], firstDelay: [number, number] = [400, 800]) => {
      const gen = generation.current;
      const step = (idx: number) => {
        if (gen !== generation.current || idx >= texts.length) return;
        setThinking(true);
        const [a, b] = idx === 0 ? firstDelay : [500, 900];
        timers.current.push(
          setTimeout(
            () => {
              if (gen !== generation.current) return;
              setThinking(false);
              say(texts[idx], () => step(idx + 1));
            },
            rand(a, b),
          ),
        );
      };
      step(0);
    },
    [say],
  );

  /** carrega a conversa guardada e dá as boas-vindas certas */
  useEffect(() => {
    if (welcomed.current) return;
    welcomed.current = true;

    let cancelled = false;

    const start = async () => {
      let history: ChatMessage[] = [];
      let email: string | null = null;
      let allowed: ConversationAccess = "closed";

      try {
        // O servidor devolve as 200 mensagens mais recentes do usuário logado; sem login, 401
        // (a página mostra o caminho para entrar, sem erro na tela).
        const res = await fetch("/api/history", { cache: "no-store" });
        allowed = accessFromHistoryStatus(res.status);
        if (allowed === "open") {
          const data = (await res.json()) as {
            account: string | null;
            name?: string | null;
            messages: { id: string; role: ChatMessage["role"]; content: string }[];
          };
          email = data.account;
          nameRef.current = data.name ?? null;
          history = data.messages.map((row) => ({
            id: row.id,
            role: row.role,
            text: row.content,
            shown: row.content,
            done: true,
          }));
        }
      } catch (error) {
        console.error("[north] não consegui carregar a conversa:", error);
      }

      if (cancelled) return;
      setAccount(email);
      setAccess(allowed);
      // Sem sessão não há conversa: nada de boas-vindas da North nem marca de "já se conheceram".
      if (allowed !== "open") return;

      const alreadyMet =
        history.length > 0 ||
        (typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY) === "1");

      if (history.length > 0) {
        setMessages(history);
        setEngaged(true);
      }
      if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, "1");

      const t = setTimeout(
        () =>
          respondMany(
            alreadyMet ? welcomeBack(nameRef.current) : welcomeFirst(nameRef.current),
            [500, 900],
          ),
        history.length > 0 ? 400 : INTRO_MS,
      );
      timers.current.push(t);
    };

    void start();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** sai da conta e, por privacidade, tira a conversa da tela na mesma hora */
  const signOut = useCallback(async () => {
    generation.current += 1;
    abort.current?.abort();
    clearTimers();
    busy.current = false;
    setValue("");
    setMessages([]);
    setThinking(false);
    setEngaged(false);
    setAccount(null);
    setAccess("closed");
    nameRef.current = null;
    try {
      await authClient.signOut();
    } catch (error) {
      console.error("[north] não consegui encerrar a sessão:", error);
    }
  }, []);

  /** gesto de rolagem (não scroll automático) marca a entrada na conversa */
  useEffect(() => {
    if (engaged) return;
    const mark = () => setEngaged(true);
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
    };
  }, [engaged]);

  /** conversa de verdade: pergunta à North e mostra a resposta completa quando ela termina */
  const ask = useCallback(
    async (text: string, voice = false): Promise<string | null> => {
      const gen = generation.current;
      setThinking(true);

      const controller = new AbortController();
      abort.current = controller;

      let full = "";

      try {
        // A sessão vai no cookie httpOnly (mesmo domínio); o servidor identifica o usuário por ela
        // e monta o contexto só a partir do banco: o navegador envia apenas a mensagem nova.
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ message: text, voice }),
        });

        if (!res.ok || !res.body) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? "Não consegui responder agora. Tenta de novo?");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          if (gen !== generation.current) return null;
          full += decoder.decode(chunk, { stream: true });
        }

        if (gen !== generation.current) return null;
        setThinking(false);
        const reply = full.trim() || "Fiquei muda por um instante. Me conta de novo?";
        say(reply);
        return reply;
      } catch (error) {
        if (controller.signal.aborted || gen !== generation.current) return null;
        console.error("[north] conversa:", error);
        setThinking(false);
        const reply =
          error instanceof Error && error.message
            ? error.message
            : "Não consegui responder agora. Tenta de novo?";
        say(reply);
        return reply;
      } finally {
        busy.current = false;
      }
    },
    [say],
  );

  const send = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean || busy.current) return;
      busy.current = true;

      generation.current += 1; // interrompe a apresentação, se estiver rolando
      abort.current?.abort();
      setEngaged(true);
      setValue("");
      clearTimers();
      setThinking(false);

      const settled = messagesRef.current;
      setMessages([
        ...settled,
        { id: uid(), role: "user" as const, text: clean, shown: clean, done: true },
      ]);
      void ask(clean);
    },
    [ask],
  );

  /** fala vinda da voz de reserva: entra na mesma conversa e devolve a resposta para ser falada */
  const talk = useCallback(
    async (text: string): Promise<string | null> => {
      const clean = text.trim();
      if (!clean || busy.current) return null;
      busy.current = true;

      generation.current += 1;
      abort.current?.abort();
      setEngaged(true);
      clearTimers();
      setThinking(false);

      const settled = messagesRef.current;
      setMessages([
        ...settled,
        { id: uid(), role: "user" as const, text: clean, shown: clean, done: true },
      ]);
      return ask(clean, true);
    },
    [ask],
  );

  const clear = useCallback(() => {
    generation.current += 1;
    abort.current?.abort();
    clearTimers();
    busy.current = false;
    setValue("");
    setMessages([]);
    setThinking(false);
    setEngaged(false);
    respondMany(welcomeBack(nameRef.current), [400, 700]);
  }, [respondMany]);

  return (
    <ConversationContext.Provider
      value={{
        value,
        setValue,
        messages,
        thinking,
        engaged,
        account,
        access,
        send,
        talk,
        clear,
        signOut,
      }}
    >
      {children}
    </ConversationContext.Provider>
  );
}

export function useConversation() {
  const ctx = useContext(ConversationContext);
  if (!ctx) throw new Error("useConversation must be used within ConversationProvider");
  return ctx;
}
