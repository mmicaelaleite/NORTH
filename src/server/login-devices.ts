import { getIP } from "better-auth/api";

import { auth } from "@/server/auth";
import { getPool } from "@/server/db";
import { createDeviceGuard, readLimit, type DeviceStore } from "@/server/device-guard";
import { isProduction } from "@/server/env";

/**
 * Ligação real do limite por aparelho (A2.13): funções do Postgres (0009) + IP do Better Auth.
 * As funções não leem dado de usuário (não há user_id), então rodam fora do withUser.
 */
const store: DeviceStore = {
  async blockedUntil(keys) {
    const { rows } = await getPool().query<{ until: Date | null }>(
      "select north_login_device_blocked_until($1::text[]) as until",
      [keys],
    );
    return rows[0]?.until ?? null;
  },
  async failed(cookieKey, ipKey, cookieLimit, ipLimit) {
    const { rows } = await getPool().query<{ attempts_left: number; blocked_until: Date | null }>(
      "select attempts_left, blocked_until from north_login_device_failed($1, $2, $3, $4)",
      [cookieKey, ipKey, cookieLimit, ipLimit],
    );
    return {
      attemptsLeft: rows[0]?.attempts_left ?? 0,
      blockedUntil: rows[0]?.blocked_until ?? null,
    };
  },
  async succeeded(keys) {
    await getPool().query("select north_login_device_succeeded($1::text[])", [keys]);
  },
};

export const guardSignIn = createDeviceGuard({
  store,
  secret: process.env.BETTER_AUTH_SECRET?.trim() || "north-sem-segredo",
  getIp: (request) => getIP(request, auth.options),
  cookieLimit: readLimit(process.env.LOGIN_DEVICE_MAX_FAILURES, 10),
  ipLimit: readLimit(process.env.LOGIN_IP_MAX_FAILURES, 30),
  secureCookie: isProduction(),
});
