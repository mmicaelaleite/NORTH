import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { accessFromHistoryStatus } from "./conversation-access";

describe("A1.3 acesso à conversa a partir de /api/history", () => {
  it("200 abre a conversa", () => {
    assert.equal(accessFromHistoryStatus(200), "open");
  });

  it("401 (sem sessão) fecha e mostra a entrada", () => {
    assert.equal(accessFromHistoryStatus(401), "closed");
  });

  it("qualquer outra resposta também fecha (falha segura)", () => {
    for (const status of [0, 204, 302, 403, 404, 500, 503]) {
      assert.equal(accessFromHistoryStatus(status), "closed", `status ${status}`);
    }
  });
});
