import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { preferencesPrompt } from "./north-preferences.server";
import {
  addLikes,
  addToneVote,
  EMPTY_PREFERENCES,
  learnedTone,
  resolveTone,
  savePreferencesSchema,
  styleFromResponse,
  toneSignal,
  type Learned,
  type Preferences,
} from "./preferences";

const votes = (tone: Parameters<typeof addToneVote>[1], n: number, from: Learned = {}) => {
  let l = from;
  for (let i = 0; i < n; i += 1) l = addToneVote(l, tone);
  return l;
};

describe("perfil progressivo: sinal de tom de cada fala (sem IA)", () => {
  it("risada com emoji ou gíria é conversa completamente solta", () => {
    assert.equal(toneSignal("kkkkk mds que dia 😂"), "bem_solta");
    assert.equal(toneSignal("hahaha bora sim"), "bem_solta");
  });
  it("gíria ou emoji isolado é conversa solta", () => {
    assert.equal(toneSignal("tô de boa hoje"), "solta");
    assert.equal(toneSignal("hoje foi ok 🙂"), "solta");
    assert.equal(toneSignal("vc acha que rolê vale?"), "solta");
  });
  it("marca de formalidade é conversa séria", () => {
    assert.equal(toneSignal("Gostaria de entender melhor o que estou sentindo."), "seria");
    assert.equal(toneSignal("Agradeço a atenção, grata desde já"), "seria");
  });
  it("frase longa e cuidadosa é conversa calma; fala curta ou neutra não vira voto", () => {
    assert.equal(
      toneSignal("Hoje acordei cansado e não consegui render no trabalho como eu queria."),
      "calma",
    );
    assert.equal(toneSignal("sim"), null);
    assert.equal(toneSignal("não sei bem o que dizer"), null);
  });
});

describe("perfil progressivo: votos, gostos e tom resolvido", () => {
  it("poucos votos não mudam nada; muitos votos coerentes viram o jeito da pessoa", () => {
    assert.equal(learnedTone(votes("solta", 2)), null);
    assert.equal(learnedTone(votes("solta", 5)), "solta");
  });
  it("votos antigos perdem peso: a pessoa pode mudar de jeito", () => {
    const before = votes("seria", 6);
    assert.equal(learnedTone(before), "seria");
    assert.equal(learnedTone(votes("bem_solta", 14, before)), "bem_solta");
  });
  it("sinais misturados não decidem nada", () => {
    let l: Learned = {};
    for (let i = 0; i < 6; i += 1) l = addToneVote(l, i % 2 ? "seria" : "solta");
    assert.equal(learnedTone(l), null);
  });
  it("gostos novos entram na frente, sem repetir e com limite", () => {
    let l = addLikes({}, ["Fotografia", "Café"]);
    l = addLikes(l, ["fotografia", "Taylor Swift"]);
    assert.deepEqual(l.likes, ["fotografia", "Taylor Swift", "Café"]);
    for (let i = 0; i < 40; i += 1) l = addLikes(l, [`coisa ${i}`]);
    assert.equal(l.likes?.length, 30);
  });
  it("ordem do tom: pedido na conversa → aprendido → escolha → padrão", () => {
    assert.deepEqual(resolveTone({ tone: null, learned: {} }), { tone: "calma", source: "padrao" });
    assert.deepEqual(resolveTone({ tone: "seria", learned: {} }), {
      tone: "seria",
      source: "escolha",
    });
    assert.deepEqual(resolveTone({ tone: "seria", learned: votes("solta", 6) }), {
      tone: "solta",
      source: "aprendido",
      chosen: "seria",
    });
    assert.deepEqual(resolveTone({ tone: "solta", learned: votes("solta", 6) }), {
      tone: "solta",
      source: "escolha",
    });
    assert.deepEqual(
      resolveTone({ tone: "bem_solta", learned: { ...votes("solta", 6), requested: "seria" } }),
      { tone: "seria", source: "pedido" },
    );
  });
});

describe("POST /api/account/preferences: o corpo é conferido no servidor", () => {
  it("só ids do catálogo passam; textos livres são limpos e limitados", () => {
    const r = savePreferencesSchema.parse({
      action: "save",
      tone: "solta",
      interests: { hobbies: ["ler", "hackear", "ler"], musica: [] },
      custom: { hobbies: ["  Crochê\n<b>", "x"] },
    });
    assert.ok(r.action === "save");
    assert.deepEqual(r.interests, { hobbies: ["ler"] });
    assert.deepEqual(r.custom, { hobbies: ["Crochê b"] });
  });
  it("crença sem consentimento é descartada", () => {
    const r = savePreferencesSchema.parse({
      action: "save",
      tone: null,
      interests: { crencas: ["budista"], hobbies: ["ler"] },
      custom: { crencas: ["Xamanismo"] },
    });
    assert.ok(r.action === "save");
    assert.deepEqual(r.interests, { hobbies: ["ler"] });
    assert.deepEqual(r.custom, {});
    assert.equal(r.beliefsConsent, false);
  });
  it("crença com consentimento fica; consentimento sem crença não vale", () => {
    const yes = savePreferencesSchema.parse({
      action: "save",
      tone: null,
      interests: { crencas: ["budista"] },
      beliefsConsent: true,
    });
    assert.ok(yes.action === "save");
    assert.deepEqual(yes.interests, { crencas: ["budista"] });
    const empty = savePreferencesSchema.parse({
      action: "save",
      tone: null,
      interests: { crencas: [] },
      beliefsConsent: true,
    });
    assert.ok(empty.action === "save");
    assert.equal(empty.beliefsConsent, false);
    assert.deepEqual(empty.interests, {});
  });
  it("tom fora da lista e ação desconhecida são recusados", () => {
    assert.equal(
      savePreferencesSchema.safeParse({ action: "save", tone: "gritada" }).success,
      false,
    );
    assert.equal(savePreferencesSchema.safeParse({ action: "apagar_tudo" }).success, false);
    assert.equal(savePreferencesSchema.safeParse({ action: "skip" }).success, true);
  });
});

describe("prompt da North com o perfil", () => {
  const base: Preferences = { ...EMPTY_PREFERENCES, onboarding: "done" };

  it("sem onboarding: tom padrão e instrução de observar e adaptar", () => {
    const p = preferencesPrompt(EMPTY_PREFERENCES, false);
    assert.match(p, /Conversa calma/);
    assert.match(p, /Observe como ela escreve/);
    assert.match(p, /O tom nunca passa por cima do cuidado/);
  });
  it("tom escolhido e gostos entram; crença só com a regra de respeito", () => {
    const p = preferencesPrompt(
      {
        ...base,
        tone: "bem_solta",
        interests: { hobbies: ["fotografia"], crencas: ["espirita"] },
        learned: { likes: ["café coado"] },
      },
      false,
    );
    assert.match(p, /completamente solta/);
    assert.match(p, /Hobbies: Fotografia/);
    assert.match(p, /Percebido nas conversas: café coado/);
    assert.match(p, /FÉ OU VISÃO DE MUNDO.*Espírita/);
    assert.match(p, /Não pregue/);
    assert.doesNotMatch(p.split("FÉ OU")[0], /Espírita/);
  });
  it("na voz, sem emoji nem risada escrita", () => {
    assert.match(preferencesPrompt({ ...base, tone: "bem_solta" }, true), /lida em voz alta/);
    assert.doesNotMatch(preferencesPrompt({ ...base, tone: "bem_solta" }, false), /voz alta/);
  });
  it("quando o jeito aprendido diverge da escolha, a North acompanha aos poucos", () => {
    const p = preferencesPrompt({ ...base, tone: "seria", learned: votes("solta", 6) }, false);
    assert.match(p, /Conversa solta/);
    assert.match(p, /No começo ela escolheu "séria"/);
  });
});

describe("começo da conversa", () => {
  it("lê onboarding, tom atual e um gosto (nunca crença)", () => {
    assert.deepEqual(
      styleFromResponse({
        onboarding: "done",
        interests: { crencas: ["budista"], musica: ["mpb"] },
        custom: {},
        learned: {},
        current: { tone: "solta" },
      }),
      { onboarding: "done", tone: "solta", hook: "MPB" },
    );
    assert.deepEqual(styleFromResponse({ onboarding: "pending", current: {} }), {
      onboarding: "pending",
      tone: "calma",
    });
    assert.equal(styleFromResponse({ error: "x" }), null);
    assert.equal(styleFromResponse(null), null);
  });
});
