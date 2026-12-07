import {
  addLikes,
  addToneVote,
  EMPTY_PREFERENCES,
  TONES,
  type Interests,
  type Learned,
  type OnboardingStatus,
  type Preferences,
  type Tone,
} from "@/lib/preferences";
import type { Tx } from "@/server/db";

/**
 * Leitura e gravação de north_preferences. Sempre dentro de `withUser` (RLS: só a linha da
 * própria pessoa); o userId vem da sessão validada, nunca do corpo.
 */
type Row = {
  onboarding: OnboardingStatus;
  tone: Tone | null;
  interests: Interests | null;
  custom: Interests | null;
  learned: Learned | null;
};

export async function readPreferences(tx: Tx): Promise<Preferences> {
  const { rows } = await tx.query<Row>(
    "select onboarding, tone, interests, custom, learned from north_preferences",
  );
  const row = rows[0];
  if (!row) return EMPTY_PREFERENCES;
  return {
    onboarding: row.onboarding,
    tone: row.tone,
    interests: row.interests ?? {},
    custom: row.custom ?? {},
    learned: row.learned ?? {},
  };
}

/** Garante a linha da pessoa e a trava até o fim da transação (aprendizado concorrente). */
async function lockRow(tx: Tx, userId: string): Promise<Preferences> {
  await tx.query(
    "insert into north_preferences (user_id) values ($1) on conflict (user_id) do nothing",
    [userId],
  );
  await tx.query("select 1 from north_preferences where user_id = $1 for update", [userId]);
  return readPreferences(tx);
}

export async function skipOnboarding(tx: Tx, userId: string): Promise<void> {
  await tx.query(
    `insert into north_preferences (user_id, onboarding, onboarding_at) values ($1, 'skipped', now())
     on conflict (user_id) do update
       set onboarding = case when north_preferences.onboarding = 'done' then 'done' else 'skipped' end,
           onboarding_at = coalesce(north_preferences.onboarding_at, now())`,
    [userId],
  );
}

export async function saveChoices(
  tx: Tx,
  userId: string,
  choice: { tone: Tone | null; interests: Interests; custom: Interests; beliefsConsent: boolean },
): Promise<void> {
  const hasBeliefs = Boolean(choice.interests.crencas?.length || choice.custom.crencas?.length);
  // Escolher um tom na tela substitui o pedido antigo feito na conversa (a escolha é mais nova).
  await tx.query(
    `insert into north_preferences
       (user_id, onboarding, onboarding_at, tone, interests, custom, beliefs_consent_at)
     values ($1, 'done', now(), $2, $3, $4, case when $5 then now() end)
     on conflict (user_id) do update
       set onboarding = 'done',
           onboarding_at = now(),
           tone = excluded.tone,
           interests = excluded.interests,
           custom = excluded.custom,
           beliefs_consent_at = case when $5
             then coalesce(north_preferences.beliefs_consent_at, now()) end,
           learned = case when excluded.tone is not null
             then north_preferences.learned - 'requested' else north_preferences.learned end`,
    [userId, choice.tone, choice.interests, choice.custom, hasBeliefs],
  );
}

export async function forgetLearned(tx: Tx, userId: string): Promise<void> {
  await tx.query("update north_preferences set learned = '{}'::jsonb where user_id = $1", [userId]);
}

/** O que uma troca da conversa ensinou. */
export type Lesson = { vote: Tone | null; requested: Tone | null; likes: string[] };

export async function applyLesson(tx: Tx, userId: string, lesson: Lesson): Promise<void> {
  if (!lesson.vote && !lesson.requested && lesson.likes.length === 0) return;
  const current = await lockRow(tx, userId);
  let learned = addToneVote(current.learned, lesson.vote);
  learned = addLikes(learned, lesson.likes);
  if (lesson.requested && TONES.includes(lesson.requested)) {
    learned = { ...learned, requested: lesson.requested };
  }
  await tx.query("update north_preferences set learned = $2 where user_id = $1", [userId, learned]);
}
