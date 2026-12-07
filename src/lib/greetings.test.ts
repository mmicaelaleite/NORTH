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
