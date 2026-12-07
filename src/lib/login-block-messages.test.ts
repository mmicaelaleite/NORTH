import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  accountSuspendedMessage,
  attemptsLeftMessage,
  deviceBlockedMessage,
  formatUntil,
} from "./login-block-messages";

describe("A2.12/A2.13 mensagens de entrada pausada", () => {
  it("data em horário de Brasília, por extenso", () => {
    assert.equal(formatUntil("2026-12-09T14:15:00.000Z"), "9 de dezembro às 11:15");
    assert.equal(formatUntil("não é data"), null);
    assert.equal(formatUntil(undefined), null);
  });

  it("conta suspensa: mostra até quando, orienta esperar ou falar com o suporte, sem detalhe técnico", () => {
    const m = accountSuspendedMessage("2026-12-09T14:15:00.000Z");
    assert.match(m, /até 9 de dezembro às 11:15/);
    assert.match(m, /suporte/);
    assert.ok(!/suspens|status|admin|motivo|403/i.test(m));
    assert.match(accountSuspendedMessage(null), /suporte/);
  });

  it("aparelho bloqueado: mostra até quando e não fala de conta", () => {
    const m = deviceBlockedMessage("2026-12-09T14:15:00.000Z");
    assert.match(m, /este aparelho/);
    assert.match(m, /9 de dezembro às 11:15/);
    assert.ok(!/conta|senha errada|e-mail/i.test(m));
  });

  it("tentativas restantes", () => {
    assert.match(attemptsLeftMessage(3) ?? "", /Faltam 3 tentativas/);
    assert.match(attemptsLeftMessage(1) ?? "", /Falta 1 tentativa/);
    assert.equal(attemptsLeftMessage(0), null);
    assert.equal(attemptsLeftMessage("2"), null);
  });
});
