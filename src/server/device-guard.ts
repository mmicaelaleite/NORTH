import { createHmac, randomBytes } from "node:crypto";

import { deviceBlockedMessage } from "@/lib/login-block-messages";

/**
 * A2.13 (DEC-024 item 4): limite de tentativas de senha por APARELHO, nunca pela conta.
 *
 * "Aparelho" = cookie próprio `north_device` (aleatório, httpOnly, 1 ano, só em /api/auth) + o IP
 * que o login enxerga. As duas chaves vão ao banco só como HMAC (segredo do servidor). Cada falha
 * de senha soma nas duas; um acerto zera as duas. Limites: cookie 10, IP 30 (configuráveis por
 * LOGIN_DEVICE_MAX_FAILURES e LOGIN_IP_MAX_FAILURES). No limite, a chave é bloqueada pela escada
 * de suspensão (32 h, 48 h, 7 d, 30 d). Limitações: DEC-024.
 */
export const DEVICE_COOKIE = "north_device";
const DEVICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;
/** a tela avisa quantas tentativas restam a partir deste ponto */
export const WARN_FROM_ATTEMPTS_LEFT = 5;

export type DeviceStore = {
  blockedUntil: (keys: string[]) => Promise<Date | null>;
  failed: (
    cookieKey: string | null,
    ipKey: string | null,
    cookieLimit: number,
    ipLimit: number,
  ) => Promise<{ attemptsLeft: number; blockedUntil: Date | null }>;
  succeeded: (keys: string[]) => Promise<void>;
};

export type DeviceGuardDeps = {
  store: DeviceStore;
  secret: string;
  getIp: (request: Request) => string | null;
  cookieLimit: number;
  ipLimit: number;
  secureCookie: boolean;
  newDeviceId?: () => string;
};

export function readLimit(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : fallback;
}

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=") || null;
  }
  return null;
}

const DEVICE_ID = /^[A-Za-z0-9_-]{32,64}$/;

function json(body: unknown, status: number, headers: Headers): Response {
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
}

export function createDeviceGuard(deps: DeviceGuardDeps) {
  const hmac = (kind: string, value: string) =>
    createHmac("sha256", deps.secret).update(`${kind}:${value}`).digest("hex");
  const newId = deps.newDeviceId ?? (() => randomBytes(24).toString("base64url"));

  /** Envolve o login por senha do Better Auth (`handler`) com o limite por aparelho. */
  return async function guardSignIn(
    request: Request,
    handler: (request: Request) => Promise<Response>,
  ): Promise<Response> {
    const existing = cookieValue(request, DEVICE_COOKIE);
    const deviceId = existing && DEVICE_ID.test(existing) ? existing : newId();
    const setCookie =
      existing === deviceId
        ? null
        : `${DEVICE_COOKIE}=${deviceId}; Path=/api/auth; Max-Age=${DEVICE_COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${deps.secureCookie ? "; Secure" : ""}`;
    const ip = deps.getIp(request);
    const cookieKey = hmac("cookie", deviceId);
    const ipKey = ip ? hmac("ip", ip) : null;
    const keys = ipKey ? [cookieKey, ipKey] : [cookieKey];

    const withCookie = (response: Response) => {
      if (!setCookie) return response;
      const headers = new Headers(response.headers);
      headers.append("set-cookie", setCookie);
      return new Response(response.body, { status: response.status, headers });
    };
    const blocked = (until: Date) =>
      withCookie(
        json(
          {
            code: "DEVICE_BLOCKED",
            message: deviceBlockedMessage(until.toISOString()),
            blockedUntil: until.toISOString(),
          },
          429,
          new Headers(),
        ),
      );

    const already = await deps.store.blockedUntil(keys);
    if (already) return blocked(already);

    const response = await handler(request);

    if (response.status === 401) {
      // senha errada ou e-mail sem conta: conta pelo aparelho, nunca pela conta
      const result = await deps.store.failed(cookieKey, ipKey, deps.cookieLimit, deps.ipLimit);
      if (result.blockedUntil) return blocked(result.blockedUntil);
      if (result.attemptsLeft > WARN_FROM_ATTEMPTS_LEFT) return withCookie(response);
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as Record<string, unknown> | null;
      if (!body) return withCookie(response);
      return withCookie(
        json({ ...body, attemptsLeft: result.attemptsLeft }, 401, new Headers(response.headers)),
      );
    }
    if (response.ok || response.status === 403) {
      // senha certa (403 = conta pausada, A2.12): zera as falhas seguidas do aparelho
      await deps.store.succeeded(keys);
    }
    return withCookie(response);
  };
}
