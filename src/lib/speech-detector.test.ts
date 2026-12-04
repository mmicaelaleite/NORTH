import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  WHISPER_SAMPLE_RATE,
  cleanTranscript,
  createSpeechDetector,
  downsample,
} from "./speech-detector";

const FRAME = 1024; // 64 ms a 16 kHz

function frame(amplitude: number) {
  const out = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) out[i] = amplitude * Math.sin((2 * Math.PI * 220 * i) / WHISPER_SAMPLE_RATE);
  return out;
}

function feed(detector: ReturnType<typeof createSpeechDetector>, amplitude: number, ms: number) {
  const results: Float32Array[] = [];
  for (let t = 0; t < ms; t += 64) {
    const audio = detector.push(frame(amplitude));
    if (audio) results.push(audio);
  }
  return results;
}

describe("speech detector", () => {
  it("returns one utterance after speech followed by a pause, with pre-roll", () => {
    const detector = createSpeechDetector();
    assert.equal(feed(detector, 0.001, 1000).length, 0);
    assert.equal(feed(detector, 0.2, 1200).length, 0);
    const [utterance] = feed(detector, 0.001, 1000);
    assert.ok(utterance);
    const seconds = utterance.length / WHISPER_SAMPLE_RATE;
    assert.ok(seconds > 1.4 && seconds < 2.6, `duration ${seconds}s`);
  });

  it("ignores short clicks and keeps a silent room silent", () => {
    const detector = createSpeechDetector();
    feed(detector, 0.001, 800);
    assert.equal(feed(detector, 0.3, 128).length, 0);
    assert.equal(feed(detector, 0.001, 2000).length, 0);
  });

  it("cuts very long speech so the reply does not wait forever", () => {
    const detector = createSpeechDetector();
    feed(detector, 0.001, 500);
    assert.equal(feed(detector, 0.2, 21_000).length, 1);
  });

  it("downsamples 48 kHz to 16 kHz", () => {
    assert.equal(downsample(new Float32Array(48_000), 48_000).length, 16_000);
  });

  it("drops typical Whisper hallucinations but keeps real speech", () => {
    assert.equal(cleanTranscript(" Legendas pela comunidade Amara.org "), "");
    assert.equal(cleanTranscript("Obrigado."), "");
    assert.equal(cleanTranscript("  Hoje foi   um dia difícil. "), "Hoje foi um dia difícil.");
  });
});
