import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { feedbackBeforeSubmit, feedbackFromError, feedbackFromVerifyError } from "./login-feedback";

describe("front do login: todo erro vira pop-up com reação do eclipse", () => {
  it("senha errada é erro que a pessoa resolve (eclipse hesita) e avisa as tentativas", () => {
    const f = feedbackFromError({ code: "INVALID_EMAIL_OR_PASSWORD", attemptsLeft: 2 });
    assert.equal(f.kind, "err");
    assert.equal(f.mood, "err");
    assert.match(f.text, /não conferem/);
    assert.match(f.text, /Faltam 2 tentativas/);
  });

  it("bloqueios por tempo viram espera (eclipse recolhido), com a data quando existe", () => {
    const s = feedbackFromError({
      code: "ACCOUNT_SUSPENDED",
      suspendedUntil: "2026-12-09T14:15:00Z",
    });
    assert.deepEqual([s.kind, s.mood], ["wait", "wait"]);
    assert.match(s.text, /9 de dezembro/);
    assert.deepEqual(
      [feedbackFromError({ code: "DEVICE_BLOCKED" }).kind, feedbackFromError({ status: 429 }).kind],
      ["wait", "wait"],
    );
  });

  it("e-mail não confirmado é informação, não culpa", () => {
    const f = feedbackFromError({ code: "EMAIL_NOT_VERIFIED" });
    assert.equal(f.kind, "info");
  });

  it("falha de rede e erro desconhecido nunca mostram detalhe técnico", () => {
    const net = feedbackFromError(new TypeError("Failed to fetch"));
    assert.equal(net.kind, "wait");
    const unknown = feedbackFromError({
      code: "SOMETHING_INTERNAL",
      message: "stack trace at x.ts:12",
    });
    assert.equal(unknown.text, "Não consegui completar agora. Tenta de novo?");
    for (const f of [net, unknown]) assert.doesNotMatch(f.text, /fetch|stack|INTERNAL|\.ts/);
  });

  it("link de confirmação de e-mail com erro vira pop-up e pede um novo, sem citar a conta", () => {
    assert.match(feedbackFromVerifyError("TOKEN_EXPIRED").text, /expirou/);
    for (const code of ["INVALID_TOKEN", "USER_NOT_FOUND", "INVALID_USER", "x"]) {
      const f = feedbackFromVerifyError(code);
      assert.equal(f.kind, "err");
      assert.doesNotMatch(f.text, /não existe|não encontr|cadastr/i);
    }
  });

  it("confere os campos antes de enviar", () => {
    assert.match(feedbackBeforeSubmit({ email: "", password: "x" })!.text, /e-mail/);
    assert.match(feedbackBeforeSubmit({ email: "ana@", password: "segredo1" })!.text, /incompleto/);
    assert.match(feedbackBeforeSubmit({ email: "ana@x.com", password: "" })!.text, /senha/);
    assert.match(
      feedbackBeforeSubmit({ email: "ana@x.com", password: "123" })!.text,
      /6 caracteres/,
    );
    assert.match(
      feedbackBeforeSubmit({ name: " ", email: "ana@x.com", password: "segredo1" })!.text,
      /chame/,
    );
    assert.equal(feedbackBeforeSubmit({ email: "ana@x.com", password: "segredo1" }), null);
    assert.equal(feedbackBeforeSubmit({ email: "ana@x.com" }), null);
  });
});
