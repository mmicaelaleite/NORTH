import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { emailVerificationRequired, isProduction, northEnv } from "./env";

describe("DEC-015 NORTH_ENV (falha segura)", () => {
  it("ausente, vazio ou desconhecido → production", () => {
    for (const value of [undefined, "", "  ", "prod", "lokal", "development", "test"]) {
      assert.equal(northEnv({ NORTH_ENV: value }), "production", String(value));
      assert.equal(isProduction({ NORTH_ENV: value }), true);
    }
  });

  it("'local' (com espaços ou maiúsculas) → local; 'production' → production", () => {
    assert.equal(northEnv({ NORTH_ENV: "local" }), "local");
    assert.equal(northEnv({ NORTH_ENV: " LOCAL " }), "local");
    assert.equal(northEnv({ NORTH_ENV: "production" }), "production");
  });

  it("NODE_ENV não decide nada", () => {
    assert.equal(isProduction({ NODE_ENV: "development" }), true);
    assert.equal(isProduction({ NODE_ENV: "production", NORTH_ENV: "local" }), false);
  });
});

describe("A2.6 e-mail confirmado", () => {
  it("em produção é sempre obrigatório, mesmo com a variável desligada", () => {
    assert.equal(emailVerificationRequired({ AUTH_REQUIRE_EMAIL_VERIFICATION: "false" }), true);
    assert.equal(
      emailVerificationRequired({
        NORTH_ENV: "production",
        AUTH_REQUIRE_EMAIL_VERIFICATION: "false",
      }),
      true,
    );
  });

  it("no local segue AUTH_REQUIRE_EMAIL_VERIFICATION", () => {
    assert.equal(emailVerificationRequired({ NORTH_ENV: "local" }), false);
    assert.equal(
      emailVerificationRequired({ NORTH_ENV: "local", AUTH_REQUIRE_EMAIL_VERIFICATION: "false" }),
      false,
    );
    assert.equal(
      emailVerificationRequired({ NORTH_ENV: "local", AUTH_REQUIRE_EMAIL_VERIFICATION: "true" }),
      true,
    );
  });
});
