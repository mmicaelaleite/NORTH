import { AVATAR_MAX_BYTES, AVATAR_MIN_BYTES, sniffImage } from "@/lib/avatar";
import { normalizeDisplayName } from "@/lib/display-name";
import type { AccessResult } from "@/server/access";
import type { withUser } from "@/server/db";

/**
 * Perfil da própria pessoa (classe privada, mesma guarda da conversa):
 *   GET  /api/account/profile  → nome, e-mail, desde quando, foto e onboarding
 *   POST /api/account/profile  → muda "como quer ser chamado" (north_profiles.display_name)
 *   GET/POST/DELETE /api/account/avatar → foto de perfil
 * E-mail e senha NÃO mudam aqui: passam pelo login (Better Auth), com a senha atual e, no
 * e-mail, com confirmação por e-mail (ver src/server/auth.ts).
 * O userId vem só da sessão validada; RLS garante que só a linha da pessoa é lida ou gravada.
 */
export type ProfileDeps = {
  access: (request: Request) => Promise<AccessResult>;
  withUser: typeof withUser;
};

export type ProfileView = {
  name: string | null;
  email: string;
  emailVerified: boolean;
  /** quando o perfil nasceu (ISO) */
  createdAt: string;
  /** versão da foto (ISO da última troca) ou null sem foto */
  avatar: string | null;
  onboarding: "pending" | "done" | "skipped";
};

const NO_STORE = { "cache-control": "no-store" };
const bad = (error: string, status = 400) =>
  Response.json({ error }, { status, headers: NO_STORE });

export function createProfileHandler(deps: ProfileDeps) {
  async function readView(userId: string, email: string, emailVerified: boolean) {
    return deps.withUser(userId, async (tx) => {
      const { rows } = await tx.query<{
        display_name: string | null;
        created_at: Date;
        avatar_at: Date | null;
        onboarding: ProfileView["onboarding"] | null;
      }>(
        `select p.display_name, p.created_at, a.updated_at as avatar_at, pr.onboarding
           from north_profiles p
           left join north_avatars a on a.user_id = p.user_id
           left join north_preferences pr on pr.user_id = p.user_id
          where p.user_id = $1`,
        [userId],
      );
      const row = rows[0];
      if (!row) return null;
      const view: ProfileView = {
        name: row.display_name,
        email,
        emailVerified,
        createdAt: new Date(row.created_at).toISOString(),
        avatar: row.avatar_at ? new Date(row.avatar_at).toISOString() : null,
        onboarding: row.onboarding ?? "pending",
      };
      return view;
    });
  }

  async function getProfile(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const { id, email, emailVerified } = access.user;
    const view = await readView(id, email, emailVerified);
    if (!view) return bad("Não encontrei o seu perfil.", 404);
    return Response.json(view, { headers: NO_STORE });
  }

  async function postProfile(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
    const name = normalizeDisplayName(body?.name);
    if (!name)
      return bad("Esse nome não deu certo. Use até 80 caracteres, sem símbolos estranhos.");
    const { id, email, emailVerified } = access.user;
    await deps.withUser(id, (tx) =>
      tx.query("update north_profiles set display_name = $2 where user_id = $1", [id, name]),
    );
    return Response.json(await readView(id, email, emailVerified), { headers: NO_STORE });
  }

  async function getAvatar(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const id = access.user.id;
    const row = await deps.withUser(id, async (tx) => {
      const { rows } = await tx.query<{ mime: string; bytes: Buffer }>(
        "select mime, bytes from north_avatars where user_id = $1",
        [id],
      );
      return rows[0] ?? null;
    });
    if (!row) return new Response(null, { status: 404, headers: NO_STORE });
    return new Response(new Uint8Array(row.bytes), {
      headers: {
        "content-type": row.mime,
        // Só para quem está logado: nunca em cache compartilhado.
        "cache-control": "private, max-age=86400",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'",
      },
    });
  }

  async function postAvatar(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > AVATAR_MAX_BYTES) return bad("A foto ficou grande demais.", 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > AVATAR_MAX_BYTES) return bad("A foto ficou grande demais.", 413);
    const mime = bytes.length >= AVATAR_MIN_BYTES ? sniffImage(bytes) : null;
    if (!mime) return bad("Não reconheci essa imagem. Use uma foto JPG, PNG ou WebP.", 415);
    const id = access.user.id;
    await deps.withUser(id, (tx) =>
      tx.query(
        `insert into north_avatars (user_id, mime, bytes) values ($1, $2, $3)
         on conflict (user_id) do update set mime = excluded.mime, bytes = excluded.bytes`,
        [id, mime, Buffer.from(bytes)],
      ),
    );
    const { email, emailVerified } = access.user;
    return Response.json(await readView(id, email, emailVerified), { headers: NO_STORE });
  }

  async function deleteAvatar(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const { id, email, emailVerified } = access.user;
    await deps.withUser(id, (tx) => tx.query("delete from north_avatars where user_id = $1", [id]));
    return Response.json(await readView(id, email, emailVerified), { headers: NO_STORE });
  }

  return { getProfile, postProfile, getAvatar, postAvatar, deleteAvatar };
}
