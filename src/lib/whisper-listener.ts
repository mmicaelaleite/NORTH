import { cleanTranscript, createSpeechDetector, downsample } from "./speech-detector";
import type { WhisperRequest, WhisperResponse } from "./whisper.worker";

/**
 * Escuta local: microfone → detecção de fala → Whisper no navegador.
 * Usada pela voz de reserva quando a transcrição do navegador (Google/Microsoft/Apple) falha.
 */

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let nextId = 0;
const pending = new Map<
  number,
  { resolve: (text: string) => void; reject: (error: Error) => void }
>();
const progressListeners = new Set<(progress: number) => void>();

function whisperWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<WhisperResponse>) => {
    if (data.type === "progress") progressListeners.forEach((listener) => listener(data.progress));
    else if (data.type === "result") {
      pending.get(data.id)?.resolve(data.text);
      pending.delete(data.id);
    } else if (data.type === "error" && data.id !== undefined) {
      pending.get(data.id)?.reject(new Error(data.message));
      pending.delete(data.id);
    }
  };
  return worker;
}

function send(message: WhisperRequest, transfer: Transferable[] = []) {
  whisperWorker().postMessage(message, transfer);
}

/** Baixa (uma vez) e prepara o modelo. Fica em cache para as próximas chamadas. */
export function loadWhisper(onProgress?: (progress: number) => void): Promise<void> {
  if (onProgress) progressListeners.add(onProgress);
  ready ??= new Promise<void>((resolve, reject) => {
    const current = whisperWorker();
    const listener = ({ data }: MessageEvent<WhisperResponse>) => {
      if (data.type === "ready") {
        current.removeEventListener("message", listener);
        resolve();
      } else if (data.type === "error" && data.id === undefined) {
        current.removeEventListener("message", listener);
        reject(new Error(data.message));
      }
    };
    current.addEventListener("message", listener);
    send({ type: "load" });
  }).catch((error) => {
    ready = null;
    throw error;
  });
  return ready.finally(() => {
    if (onProgress) progressListeners.delete(onProgress);
  });
}

function transcribe(audio: Float32Array) {
  const id = ++nextId;
  return new Promise<string>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    send({ type: "transcribe", id, audio }, [audio.buffer]);
  });
}

export type WhisperListener = {
  /** volta a ouvir; cada fala detectada vira um `onSpeech` */
  listen(): void;
  /** para de ouvir (enquanto a North fala, pensa ou o microfone está silenciado) */
  pause(): void;
  stop(): void;
};

export async function startWhisperListener(options: {
  onSpeech: (text: string) => void;
  onTranscribing?: () => void;
  /** a detecção achou som, mas não era fala (ruído, tosse…) */
  onNothing?: () => void;
  onError: (error: Error) => void;
}): Promise<WhisperListener> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  // ScriptProcessor é simples e funciona em todos os navegadores, inclusive no Firefox.
  const processor = context.createScriptProcessor(2048, 1, 1);
  const silent = context.createGain();
  silent.gain.value = 0;
  const detector = createSpeechDetector();
  let listening = false;
  let stopped = false;

  processor.onaudioprocess = (event) => {
    if (!listening || stopped) return;
    const frame = downsample(event.inputBuffer.getChannelData(0), context.sampleRate);
    const utterance = detector.push(frame);
    if (!utterance) return;
    listening = false;
    options.onTranscribing?.();
    transcribe(utterance)
      .then((text) => {
        if (stopped) return;
        const clean = cleanTranscript(text);
        if (clean) options.onSpeech(clean);
        else if (options.onNothing) options.onNothing();
        else listener.listen();
      })
      .catch((error: Error) => !stopped && options.onError(error));
  };

  source.connect(processor);
  processor.connect(silent);
  silent.connect(context.destination);

  const listener: WhisperListener = {
    listen() {
      if (stopped) return;
      detector.reset();
      listening = true;
      void context.resume();
    },
    pause() {
      listening = false;
      detector.reset();
    },
    stop() {
      stopped = true;
      listening = false;
      processor.onaudioprocess = null;
      source.disconnect();
      processor.disconnect();
      silent.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
  return listener;
}
