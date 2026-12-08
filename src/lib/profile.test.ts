import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sniffImage } from "./avatar";
import { deviceLabel, initialOf, longDate, sinceText } from "./profile-format";

describe("perfil: textos", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("há quanto tempo o perfil existe", () => {
    assert.equal(sinceText("2026-12-10T08:00:00Z", now), "hoje");
    assert.equal(sinceText("2026-12-09T08:00:00Z", now), "há 1 dia");
    assert.equal(sinceText("2026-12-01T08:00:00Z", now), "há 9 dias");
    assert.equal(sinceText("2026-09-01T08:00:00Z", now), "há 3 meses");
    assert.equal(sinceText("2023-11-01T08:00:00Z", now), "há 3 anos");
  });
  it("data por extenso no fuso de Brasília", () => {
    assert.equal(longDate("2026-12-07T19:17:51Z"), "7 de dezembro de 2026");
  });
  it("nome do aparelho a partir do navegador", () => {
    assert.equal(
      deviceLabel(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      ),
      "Chrome no Windows",
    );
    assert.equal(
      deviceLabel(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
      "Safari no iPhone",
    );
    assert.equal(
      deviceLabel("Mozilla/5.0 (Windows NT 10.0) Chrome/131 Safari/537.36 Edg/131"),
      "Edge no Windows",
    );
    assert.equal(deviceLabel(null), "Aparelho desconhecido");
  });
  it("inicial para o círculo sem foto", () => {
    assert.equal(initialOf(" ágata"), "Á");
    assert.equal(initialOf(null), "•");
  });
});

describe("perfil: a foto é conferida pelos bytes", () => {
  const pad = (head: number[]) => new Uint8Array([...head, ...new Array(80).fill(0)]);
  it("aceita WebP, PNG e JPEG", () => {
    assert.equal(
      sniffImage(pad([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])),
      "image/webp",
    );
    assert.equal(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  });
  it("recusa SVG, HTML e qualquer outra coisa", () => {
    const text = (t: string) => new TextEncoder().encode(t.padEnd(100, " "));
    assert.equal(sniffImage(text("<svg xmlns='http://www.w3.org/2000/svg'><script>")), null);
    assert.equal(sniffImage(text("<!doctype html><script>alert(1)</script>")), null);
    assert.equal(sniffImage(new Uint8Array(0)), null);
  });
});
