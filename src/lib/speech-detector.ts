/**
 * Detecção de fala por energia do sinal: decide quando a pessoa começou e terminou de falar,
 * para entregar ao Whisper só o trecho falado (16 kHz, mono).
 */

export const WHISPER_SAMPLE_RATE = 16_000;

const MIN_THRESHOLD = 0.012;
const PRE_ROLL_MS = 300;
const END_SILENCE_MS = 800;
const MIN_VOICED_MS = 250;
const MAX_UTTERANCE_MS = 20_000;

const ms = (samples: number) => (samples / WHISPER_SAMPLE_RATE) * 1000;

function rms(frame: Float32Array) {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.sqrt(sum / Math.max(frame.length, 1));
}

function concat(parts: Float32Array[]) {
  const out = new Float32Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Converte o áudio do microfone (44,1/48 kHz) para 16 kHz pela média de cada janela. */
export function downsample(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === WHISPER_SAMPLE_RATE) return input.slice();
  const ratio = inputRate / WHISPER_SAMPLE_RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j] ?? 0;
    out[i] = sum / Math.max(end - start, 1);
  }
  return out;
}

export function createSpeechDetector() {
  let noiseFloor = 0.005;
  let preRoll: Float32Array[] = [];
  let preRollSamples = 0;
  let speech: Float32Array[] = [];
  let speechSamples = 0;
  let voicedSamples = 0;
  let silentSamples = 0;
  let speaking = false;

  function reset() {
    preRoll = [];
    preRollSamples = 0;
    speech = [];
    speechSamples = 0;
    voicedSamples = 0;
    silentSamples = 0;
    speaking = false;
  }

  /** Recebe um bloco de 16 kHz; devolve o áudio da fala quando ela termina. */
  function push(frame: Float32Array): Float32Array | null {
    const level = rms(frame);
    const threshold = Math.max(MIN_THRESHOLD, noiseFloor * 3);
    const voiced = level >= threshold;

    if (!speaking) {
      if (!voiced) {
        noiseFloor = noiseFloor * 0.95 + level * 0.05;
        preRoll.push(frame);
        preRollSamples += frame.length;
        while (
          preRoll.length > 1 &&
          ms(preRollSamples - (preRoll[0]?.length ?? 0)) >= PRE_ROLL_MS
        ) {
          preRollSamples -= preRoll.shift()?.length ?? 0;
        }
        return null;
      }
      speaking = true;
      speech = [...preRoll];
      speechSamples = preRollSamples;
      preRoll = [];
      preRollSamples = 0;
    }

    speech.push(frame);
    speechSamples += frame.length;
    if (voiced) {
      voicedSamples += frame.length;
      silentSamples = 0;
    } else {
      silentSamples += frame.length;
    }

    const ended = ms(silentSamples) >= END_SILENCE_MS || ms(speechSamples) >= MAX_UTTERANCE_MS;
    if (!ended) return null;
    const enough = ms(voicedSamples) >= MIN_VOICED_MS;
    const audio = enough ? concat(speech) : null;
    reset();
    return audio;
  }

  return { push, reset };
}

/** Frases que o Whisper costuma "inventar" em silêncio ou ruído; não são fala da pessoa. */
const HALLUCINATIONS =
  /amara\.org|legendas? (pela|por)|inscreva-se|obrigad[oa] por assistir|^\W*(obrigad[oa]|tchau)?\W*$/i;

export function cleanTranscript(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  return HALLUCINATIONS.test(clean) ? "" : clean;
}
