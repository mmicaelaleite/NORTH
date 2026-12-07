import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { welcomeBack, welcomeFirst } from "./greetings";

describe("F1.1 saudações com o nome do perfil", () => {
  it("com nome, a saudação usa o display_name", () => {
    assert.equal(welcomeFirst("Ana")[0], "Oi, Ana. Eu sou a North.");
    assert.equal(welcomeBack("Ana")[0], "Oi, Ana. Que bom te ver de novo.");
  });

  it("sem nome (nulo, vazio ou só espaços), a saudação é neutra", () => {
    for (const name of [null, undefined, "", "   "]) {
      assert.equal(welcomeFirst(name)[0], "Oi. Eu sou a North.");
      assert.equal(welcomeBack(name)[0], "Oi. Que bom te ver de novo.");
    }
  });

  it("nunca usa o nome fixo antigo", () => {
    const all = [...welcomeFirst(null), ...welcomeBack(null), ...welcomeFirst("Ana")].join(" ");
    assert.ok(!all.includes("Mi."));
  });
});

describe("perfil progressivo: a primeira fala sai no tom da pessoa", () => {
  it("sem tom, o jeito calmo de sempre", () => {
    assert.deepEqual(welcomeFirst("Ana"), welcomeFirst("Ana", "calma"));
  });
  it("séria sem gíria nem emoji; solta com emoji; completamente solta com risada", () => {
    const seria = welcomeFirst("Ana", "seria").join(" ");
    assert.match(seria, /^Olá, Ana\./);
    assert.doesNotMatch(seria, /\p{Extended_Pictographic}|kkk|tá|pra/u);
    assert.match(welcomeFirst(null, "solta")[0], /🙂/);
    assert.match(welcomeFirst(null, "bem_solta").join(" "), /kkkk/);
    assert.match(welcomeBack("Ana", "seria")[0], /^Olá, Ana\./);
  });
  it("puxa assunto com um gosto, respeitando siglas", () => {
    assert.ok(
      welcomeFirst(null, "calma", "Fotografia").includes(
        "Vi que você gosta de fotografia. Uma hora quero saber mais disso.",
      ),
    );
    assert.match(welcomeFirst(null, "calma", "MPB").join(" "), /gosta de MPB/);
    assert.equal(welcomeFirst(null, "calma", "Fotografia").length, 4);
  });
});
