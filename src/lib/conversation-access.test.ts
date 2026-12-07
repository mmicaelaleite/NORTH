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

  it("403 (conta não liberada) bloqueia a conversa", () => {
    assert.equal(accessFromHistoryStatus(403), "blocked");
  });

  it("qualquer outra resposta também fecha (falha segura)", () => {
    for (const status of [0, 204, 302, 404, 500, 503]) {
      assert.equal(accessFromHistoryStatus(status), "closed", `status ${status}`);
    }
  });
});
