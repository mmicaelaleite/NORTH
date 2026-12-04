> [!IMPORTANT]
> A North não depende de nenhuma plataforma externa de app (sem Lovable, sem Supabase).
> Banco: Postgres puro (`db/migrations`, aplicado por `npm.cmd run db:migrate`). Login: Better Auth sobre o mesmo Postgres.
> Nunca reescreva histórico de git já publicado (force push, rebase/amend de commits enviados).

- Keep spoken delivery instructions in the editable voice persona module (`src/lib/north-voice-persona.server.ts`) and reuse them for every voice reply path so all of them retain the same voice style.
- Use ConversationContext as the single voice-and-text transcript source; persist completed voice turns to the existing user-scoped history so opening the transcript never creates a separate conversation.
- Group live transcript fragments by speaker and session-relative timing in voice-transcripts; preserve late corrections and stable turn IDs because deltas are not complete utterances.
- User data is only read or written inside `withUser()` (`src/server/db.ts`), so Postgres RLS scopes every query to the session's user. The user id always comes from the validated session, never from the request body.
- All AI calls go through `generateWithAI()` (`src/lib/ai`). New providers are added in `src/lib/ai/providers/registry.ts` and enabled via `AI_PROVIDERS`; no other code should call a model API directly.
