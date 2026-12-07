import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DISPLAY_NAME_MAX, normalizeDisplayName } from "./display-name";

describe("A2.1 nome de exibição", () => {
  it("aceita o nome digitado, juntando espaços e tirando as pontas", () => {
    assert.equal(normalizeDisplayName("  Ana   Paula "), "Ana Paula");
    assert.equal(normalizeDisplayName("Zé"), "Zé");
  });

  it("recusa vazio, só espaços, não-texto e caracteres de controle", () => {
    for (const raw of ["", "   ", null, undefined, 42, "Ana\u0000", "Ana\nPaula"]) {
      assert.equal(normalizeDisplayName(raw), null, JSON.stringify(raw));
    }
  });

  it(`aceita até ${DISPLAY_NAME_MAX} caracteres e recusa acima`, () => {
    assert.equal(normalizeDisplayName("a".repeat(DISPLAY_NAME_MAX))?.length, DISPLAY_NAME_MAX);
    assert.equal(normalizeDisplayName("a".repeat(DISPLAY_NAME_MAX + 1)), null);
  });
});
