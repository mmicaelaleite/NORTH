import { useCallback, useEffect, useRef, useState } from "react";

import { spokenText } from "@/lib/voice-speech";
import { loadWhisper, startWhisperListener, type WhisperListener } from "@/lib/whisper-listener";

/**
 * VOZ DA NORTH (no navegador, sem custo de voz)
 * A fala vira texto, a resposta vem do /api/chat (mesma conversa e memória do texto,
 * com fallback entre provedores de IA) e o navegador lê a resposta em voz alta.
 *
 * Quem transcreve, em cascata:
 * 1. a transcrição do próprio navegador (Chrome: Google; Edge: Microsoft; Safari: Apple);
 * 2. se ela falhar ou não existir (ex.: Firefox), o Whisper rodando dentro do navegador.
 */

export type BackupVoiceStatus =
  "idle" | "preparing" | "listening" | "thinking" | "speaking" | "closed";
export type BackupEngine = "browser" | "whisper";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
};
type RecognitionConstructor = new () => Recognition;

function recognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

function canRunWhisper() {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function isBackupVoiceSupported() {
  return Boolean(recognitionConstructor()) || canRunWhisper();
}

/** Erros da transcrição do navegador que indicam serviço indisponível (não microfone). */
const BROWSER_SERVICE_ERRORS = new Set([
  "network",
  "service-not-allowed",
  "language-not-supported",
]);

/** Vozes femininas conhecidas em pt-BR (Windows, Edge, macOS/iOS, Android). */
const FEMALE_VOICE =
  /francisca|thalita|maria|luciana|vit[oó]ria|leila|manuela|brenda|elza|giovanna|yara|google/i;

/** Prefere uma voz feminina e neural em pt-BR; `localOnly` usa só vozes instaladas no aparelho. */
function pickVoice(localOnly = false): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().replace("_", "-") === "pt-br")
    .filter((voice) => !localOnly || voice.localService);
  const female = voices.filter((voice) => FEMALE_VOICE.test(voice.name));
  return (
    female.find((voice) => /natural|online|neural/i.test(voice.name)) ??
    female[0] ??
    voices.find((voice) => /natural|online|neural/i.test(voice.name)) ??
    voices[0]
  );
}

/** Frases curtas evitam o corte de falas longas que alguns navegadores fazem. */
function sentences(text: string) {
  return (text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text]).map((part) => part.trim()).filter(Boolean);
}

export function useBackupVoice(options: {
  talk: (text: string) => Promise<string | null>;
  onCaption?: (role: "user" | "north", text: string) => void;
}) {
  const [status, setStatus] = useState<BackupVoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMutedState] = useState(false);
  const [engine, setEngineState] = useState<BackupEngine>("browser");
  const [progress, setProgress] = useState<number | null>(null);

  const latest = useRef(options);
  const active = useRef(false);
  const mutedRef = useRef(false);
  const statusRef = useRef<BackupVoiceStatus>("idle");
  const engineRef = useRef<BackupEngine>("browser");
  const recognition = useRef<Recognition | null>(null);
  const whisper = useRef<WhisperListener | null>(null);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const speechTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** cada fala ganha um número; interromper ou encerrar invalida a fala em andamento */
  const speechToken = useRef(0);
  /** o que fazer quando a fala atual terminar (ou for interrompida) */
  const speechDone = useRef<(() => void) | null>(null);

  useEffect(() => {
    latest.current = options;
  });

  const update = useCallback((next: BackupVoiceStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const setEngine = useCallback((next: BackupEngine) => {
    engineRef.current = next;
    setEngineState(next);
  }, []);

  const stop = useCallback(() => {
    active.current = false;
    speechToken.current += 1;
    speechDone.current = null;
    clearTimeout(restartTimer.current);
    clearTimeout(speechTimer.current);
    recognition.current?.abort();
    recognition.current = null;
    whisper.current?.stop();
    whisper.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
    setProgress(null);
    update("closed");
  }, [update]);

  const fail = useCallback(
    (message: string) => {
      setError(message);
      stop();
    },
    [stop],
  );

  // As funções abaixo se chamam em ciclo (ouvir → pensar → falar → ouvir), por isso ficam em refs.
  const listenRef = useRef<() => void>(() => {});
  const speakRef = useRef<(text: string, done: () => void) => void>(() => {});
  const handleSpeechRef = useRef<(text: string) => void>(() => {});

  /** Fala frase a frase; se uma voz online falhar, repete a frase com uma voz do aparelho. */
  speakRef.current = (text, done) => {
    if (!active.current) return;
    if (!("speechSynthesis" in window)) return done();
    update("speaking");
    const synth = window.speechSynthesis;
    synth.cancel();
    const token = ++speechToken.current;
    speechDone.current = done;
    // A fala usa uma versão limpa (sem markdown, números de emergência dígito a dígito);
    // a legenda e o histórico ficam com o texto original.
    const parts = sentences(spokenText(text));
    let voice = pickVoice();
    const finish = () => {
      if (token !== speechToken.current) return;
      speechDone.current = null;
      done();
    };

    const say = (index: number) => {
      clearTimeout(speechTimer.current);
      if (!active.current || token !== speechToken.current) return;
      const part = parts[index];
      if (part === undefined) return finish();
      let settled = false;
      const next = (retryLocal: boolean) => {
        if (settled || token !== speechToken.current) return;
        settled = true;
        clearTimeout(speechTimer.current);
        if (retryLocal) {
          voice = pickVoice(true);
          synth.cancel();
          return say(index);
        }
        say(index + 1);
      };
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.lang = "pt-BR";
      if (voice) utterance.voice = voice;
      utterance.rate = 1.02;
      utterance.onend = () => next(false);
      utterance.onerror = (event) => {
        const interrupted = event.error === "interrupted" || event.error === "canceled";
        next(!interrupted && Boolean(voice && !voice.localService));
      };
      // Alguns navegadores às vezes não avisam o fim da fala; segue em frente mesmo assim.
      speechTimer.current = setTimeout(() => next(false), Math.max(4000, part.length * 120));
      synth.speak(utterance);
    };
    say(0);
  };

  handleSpeechRef.current = async (text: string) => {
    if (!active.current) return;
    whisper.current?.pause();
    latest.current.onCaption?.("user", text);
    update("thinking");
    const reply = await latest.current.talk(text);
    if (!active.current) return;
    if (!reply) return listenRef.current();
    latest.current.onCaption?.("north", reply);
    speakRef.current(reply, () => listenRef.current());
  };

  /** Troca para o Whisper local: baixa o modelo (uma vez) e abre o microfone. */
  const switchToWhisper = useCallback(async () => {
    if (!active.current) return;
    if (!canRunWhisper()) return fail("unsupported");
    recognition.current?.abort();
    recognition.current = null;
    setEngine("whisper");
    update("preparing");
    try {
      await loadWhisper((value) => setProgress(Math.round(value)));
      if (!active.current) return;
      setProgress(null);
      whisper.current = await startWhisperListener({
        onSpeech: (text) => handleSpeechRef.current(text),
        onTranscribing: () => update("thinking"),
        onNothing: () => listenRef.current(),
        onError: () => fail("network: local transcription failed"),
      });
      if (!active.current) {
        whisper.current.stop();
        whisper.current = null;
        return;
      }
      listenRef.current();
    } catch (cause) {
      if (!active.current) return;
      const message = cause instanceof Error ? cause.message : "";
      fail(
        /permission|notallowed/i.test(message)
          ? "microphone permission denied"
          : "network: local transcription unavailable",
      );
    }
  }, [fail, setEngine, update]);

  listenRef.current = () => {
    if (!active.current) return;
    update("listening");

    if (engineRef.current === "whisper") {
      if (!whisper.current) return;
      if (mutedRef.current) whisper.current.pause();
      else whisper.current.listen();
      return;
    }

    if (mutedRef.current || recognition.current) return;
    const Constructor = recognitionConstructor();
    if (!Constructor) return void switchToWhisper();

    const rec = new Constructor();
    rec.lang = "pt-BR";
    rec.continuous = false;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let heard = "";
    let serviceFailed = false;

    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result?.isFinal) heard += result[0].transcript;
      }
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "audio-capture") {
        fail("microphone permission denied");
      } else if (BROWSER_SERVICE_ERRORS.has(event.error)) {
        // A transcrição do navegador caiu (ex.: Google fora do ar): o Whisper local assume.
        serviceFailed = true;
      }
      // "no-speech" e "aborted" são normais: a escuta recomeça no onend.
    };
    rec.onend = () => {
      if (recognition.current === rec) recognition.current = null;
      if (!active.current) return;
      if (serviceFailed) return void switchToWhisper();
      const text = heard.trim();
      if (text) return void handleSpeechRef.current(text);
      if (statusRef.current === "listening" && !mutedRef.current) {
        restartTimer.current = setTimeout(() => listenRef.current(), 250);
      }
    };

    recognition.current = rec;
    try {
      rec.start();
    } catch {
      recognition.current = null;
      restartTimer.current = setTimeout(() => listenRef.current(), 500);
    }
  };

  /** Começa a voz de reserva; `opening` é a frase de abertura da North, quando ainda não foi dita. */
  const start = useCallback(
    (opening?: string) => {
      if (active.current) return;
      setError(null);
      setProgress(null);
      if (!isBackupVoiceSupported()) {
        setError("unsupported");
        update("closed");
        return;
      }
      active.current = true;
      setEngine(recognitionConstructor() ? "browser" : "whisper");
      const begin = () =>
        engineRef.current === "whisper" ? void switchToWhisper() : listenRef.current();
      if (opening) {
        latest.current.onCaption?.("north", opening);
        speakRef.current(opening, begin);
      } else {
        begin();
      }
    },
    [setEngine, switchToWhisper, update],
  );

  /** A pessoa interrompe a North: a fala para na hora e a escuta recomeça. */
  const interrupt = useCallback(() => {
    if (!active.current || statusRef.current !== "speaking") return;
    const done = speechDone.current;
    speechToken.current += 1;
    speechDone.current = null;
    clearTimeout(speechTimer.current);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    done?.();
  }, []);

  const setMuted = useCallback((value: boolean) => {
    mutedRef.current = value;
    setMutedState(value);
    if (value) {
      recognition.current?.abort();
      recognition.current = null;
      whisper.current?.pause();
    } else if (active.current && statusRef.current === "listening") {
      listenRef.current();
    }
  }, []);

  useEffect(() => () => stop(), [stop]);

  return { status, error, muted, engine, progress, start, stop, interrupt, setMuted };
}
