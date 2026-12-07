import { resolveTone, savePreferencesSchema } from "@/lib/preferences";
import type { AccessResult } from "@/server/access";
import type { withUser } from "@/server/db";
import {
  forgetLearned,
  readPreferences,
  saveChoices,
  skipOnboarding,
} from "@/server/preferences-store";

/**
 * GET/POST /api/account/preferences — preferências da própria pessoa (classe privada: mesma
 * guarda da conversa, que é quem usa esses dados). Lógica separada da rota para testes sem banco.
 */
export type PreferencesDeps = {
  access: (request: Request) => Promise<AccessResult>;
  withUser: typeof withUser;
};

const NO_STORE = { "cache-control": "no-store" };

export function createPreferencesHandler(deps: PreferencesDeps) {
  async function get(request: Request): Promise<Response> {
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const prefs = await deps.withUser(access.user.id, (tx) => readPreferences(tx));
    return Response.json({ ...prefs, current: resolveTone(prefs) }, { headers: NO_STORE });
  }

  async function post(request: Request): Promise<Response> {
    // A guarda vem antes de ler o corpo (mesma ordem do /api/chat).
    const access = await deps.access(request);
    if (!access.ok) return access.response;
    const userId = access.user.id;

    const parsed = savePreferencesSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { error: "Não consegui entender essas preferências." },
        { status: 400, headers: NO_STORE },
      );
    }
    const body = parsed.data;
    const prefs = await deps.withUser(userId, async (tx) => {
      if (body.action === "skip") await skipOnboarding(tx, userId);
      else if (body.action === "forget_learned") await forgetLearned(tx, userId);
      else
        await saveChoices(tx, userId, {
          tone: body.tone,
          interests: body.interests,
          custom: body.custom,
          beliefsConsent: body.beliefsConsent,
        });
      return readPreferences(tx);
    });
    return Response.json({ ...prefs, current: resolveTone(prefs) }, { headers: NO_STORE });
  }

  return { get, post };
}
