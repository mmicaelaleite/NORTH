/// <reference lib="webworker" />
/**
 * Transcrição local com Whisper, rodando num Web Worker para não travar a tela.
 * O áudio nunca sai do aparelho; só o modelo (~77 MB) é baixado uma vez e fica em cache.
 */
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

const MODEL = "onnx-community/whisper-base";

env.allowLocalModels = false;
env.useBrowserCache = true;

export type WhisperRequest =
  { type: "load" } | { type: "transcribe"; id: number; audio: Float32Array };
export type WhisperResponse =
  | { type: "progress"; progress: number }
  | { type: "ready" }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id?: number; message: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
const reply = (message: WhisperResponse) => scope.postMessage(message);

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function load() {
  loading ??= pipeline("automatic-speech-recognition", MODEL, {
    dtype: "q8",
    device: "wasm",
    progress_callback(info) {
      if (info.status === "progress_total") reply({ type: "progress", progress: info.progress });
    },
  }) as Promise<AutomaticSpeechRecognitionPipeline>;
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

scope.onmessage = async ({ data }: MessageEvent<WhisperRequest>) => {
  try {
    if (data.type === "load") {
      await load();
      reply({ type: "ready" });
      return;
    }
    const transcriber = await load();
    const output = await transcriber(data.audio, { language: "portuguese", task: "transcribe" });
    const text = (
      Array.isArray(output) ? output.map((item) => item.text).join(" ") : output.text
    ).trim();
    reply({ type: "result", id: data.id, text });
  } catch (error) {
    reply({
      type: "error",
      id: data.type === "transcribe" ? data.id : undefined,
      message: error instanceof Error ? error.message : "Whisper failed",
    });
  }
};
