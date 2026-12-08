import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/north/Avatar";
import { FIELD, LABEL, PRIMARY, QUIET } from "@/components/north/login-ui";
import { LoginToast } from "@/components/north/LoginToast";
import { Logo } from "@/components/north/Logo";
import { useLoginStage } from "@/components/north/useLoginStage";
import { authClient } from "@/lib/auth-client";
import { AVATAR_MAX_BYTES, AVATAR_PICK_MAX_BYTES, AVATAR_SIZE } from "@/lib/avatar";
import { DISPLAY_NAME_MAX, normalizeDisplayName } from "@/lib/display-name";
import {
  feedbackBeforeSubmit,
  feedbackFromError,
  feedbackFromVerifyError,
  MIN_PASSWORD,
} from "@/lib/login-feedback";
import { deviceLabel, longDate, shortDateTime, sinceText } from "@/lib/profile-format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/perfil")({
  head: () => ({
    meta: [{ title: "Seu perfil na North" }, { name: "robots", content: "noindex" }],
  }),
  component: PerfilPage,
});

type Profile = {
  name: string | null;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  avatar: string | null;
  onboarding: "pending" | "done" | "skipped";
};

type SessionRow = {
  id: string;
  userAgent?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
};

/** Para onde os links de troca de e-mail voltam (com &error=… quando falham). */
const EMAIL_CALLBACK = "/perfil?modo=email";

const CARD = "rounded-3xl border border-[rgba(226,184,102,.12)] bg-white/[0.015] p-6";
const CARD_TITLE = "font-display text-lg font-light text-[#fbf3dc]";
const SECONDARY =
  "h-[44px] rounded-full border border-[rgba(226,184,102,.25)] px-5 text-sm text-[#fbf3dc] transition-colors hover:bg-white/[0.04] disabled:opacity-50";

function PerfilPage() {
  const navigate = useNavigate();
  const stage = useLoginStage();
  const { show, run } = stage;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [currentSession, setCurrentSession] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailSent, setEmailSent] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const loadSessions = useCallback(async () => {
    const [list, current] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
    setSessions((list.data as SessionRow[] | null) ?? []);
    setCurrentSession(current.data?.session.id ?? null);
  }, []);

  useEffect(() => {
    void fetch("/api/account/profile", { cache: "no-store" }).then(async (res) => {
      if (res.status === 401) return void navigate({ to: "/auth" });
      if (!res.ok) return void navigate({ to: "/" });
      const p = (await res.json()) as Profile;
      setProfile(p);
      setName(p.name ?? "");
    });
    void loadSessions().catch(() => {});

    // Volta dos links de troca de e-mail.
    const params = new URLSearchParams(window.location.search);
    if (params.get("modo") === "email") {
      const error = params.get("error");
      show(
        error
          ? feedbackFromVerifyError(error)
          : {
              kind: "ok",
              mood: "ok",
              text: "Link confirmado. Se o e-mail novo ainda não aparece aqui, falta abrir o último link, que foi para o e-mail novo.",
            },
      );
      window.history.replaceState(null, "", "/perfil");
    }
  }, [navigate, show, loadSessions]);

  function onUnauthorized(status: number) {
    if (status === 401) {
      void navigate({ to: "/auth" });
      return true;
    }
    return false;
  }

  // ── Nome ──────────────────────────────────────────────────────────────────
  function saveName(event: React.FormEvent) {
    event.preventDefault();
    const clean = normalizeDisplayName(name);
    if (!clean) return show(feedbackFromError({ code: "INVALID_NAME" }));
    if (clean === profile?.name)
      return show({ kind: "info", mood: "attn", text: "Esse já é o nome que eu uso." });
    void run(async () => {
      const res = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      if (onUnauthorized(res.status)) return;
      if (!res.ok) return show(feedbackFromError({ code: "INVALID_NAME" }));
      const p = (await res.json()) as Profile;
      setProfile(p);
      setName(p.name ?? "");
      show({ kind: "ok", mood: "ok", text: `Combinado. A partir de agora, ${p.name}.` });
    });
  }

  // ── Foto ──────────────────────────────────────────────────────────────────
  function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (
      !/^image\/(jpeg|png|webp|heic|heif|avif|gif)$/.test(file.type) ||
      file.size > AVATAR_PICK_MAX_BYTES
    ) {
      return show({
        kind: "err",
        mood: "err",
        text: "Escolha uma foto (JPG, PNG ou WebP) de até 15 MB.",
      });
    }
    void run(async () => {
      let blob: Blob;
      try {
        blob = await squarePhoto(file);
      } catch {
        return show({
          kind: "err",
          mood: "err",
          text: "Não consegui abrir essa foto. Tenta outra?",
        });
      }
      const res = await fetch("/api/account/avatar", {
        method: "POST",
        headers: { "content-type": blob.type },
        body: blob,
      });
      if (onUnauthorized(res.status)) return;
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        return show({
          kind: "err",
          mood: "err",
          text: body.error ?? "Não consegui salvar a foto.",
        });
      }
      setProfile((await res.json()) as Profile);
      show({ kind: "ok", mood: "ok", text: "Foto atualizada." });
    });
  }

  function removePhoto() {
    void run(async () => {
      const res = await fetch("/api/account/avatar", { method: "DELETE" });
      if (onUnauthorized(res.status)) return;
      if (!res.ok) return show(feedbackFromError(null));
      setProfile((await res.json()) as Profile);
      show({ kind: "ok", mood: "attn", text: "Tirei a sua foto." });
    });
  }

  // ── E-mail (senha atual + confirmação por e-mail) ─────────────────────────
  function changeEmail(event: React.FormEvent) {
    event.preventDefault();
    const check = feedbackBeforeSubmit({ email: newEmail });
    if (check) return show(check);
    if (!emailPassword)
      return show({
        kind: "err",
        mood: "err",
        text: "Para trocar o e-mail, digite a sua senha atual.",
      });
    const target = newEmail.trim().toLowerCase();
    void run(async () => {
      const res = await fetch("/api/auth/change-email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          newEmail: target,
          currentPassword: emailPassword,
          callbackURL: EMAIL_CALLBACK,
        }),
      });
      if (onUnauthorized(res.status)) return;
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
        return show(feedbackFromError({ ...body, status: res.status }));
      }
      setEmailPassword("");
      setNewEmail("");
      setEmailSent(target);
      show({
        kind: "ok",
        mood: "attn",
        text: profile?.emailVerified
          ? "Mandei um link para o seu e-mail atual. Depois de confirmar lá, vai um último link para o e-mail novo."
          : "Mandei um link para o e-mail novo. A troca só vale depois que você abrir esse link.",
      });
    });
  }

  // ── Senha (senha atual) ───────────────────────────────────────────────────
  function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (!currentPassword)
      return show({ kind: "err", mood: "err", text: "Digite a sua senha atual." });
    const check = feedbackBeforeSubmit({ password: newPassword });
    if (check) return show(check);
    if (newPassword !== confirmPassword)
      return show({ kind: "err", mood: "err", text: "A confirmação não bate com a senha nova." });
    if (newPassword === currentPassword)
      return show({
        kind: "info",
        mood: "attn",
        text: "A senha nova precisa ser diferente da atual.",
      });
    void run(async () => {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        // Senha nova: os outros aparelhos saem (quem tinha a senha antiga perde o acesso).
        revokeOtherSessions: true,
      });
      if (error) {
        if (error.status === 401) return void navigate({ to: "/auth" });
        return show(feedbackFromError(error));
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadSessions().catch(() => {});
      show({
        kind: "ok",
        mood: "ok",
        text: "Senha trocada. Os outros aparelhos foram desconectados.",
      });
    });
  }

  function signOutOthers() {
    void run(async () => {
      const { error } = await authClient.revokeOtherSessions();
      if (error) return show(feedbackFromError(error));
      await loadSessions().catch(() => {});
      show({ kind: "ok", mood: "attn", text: "Pronto. Só este aparelho continua conectado." });
    });
  }

  function signOut() {
    void run(async () => {
      await authClient.signOut();
      void navigate({ to: "/" });
    });
  }

  const locked = stage.busy;

  return (
    <main className="relative min-h-[100dvh] bg-background px-6 pb-16">
      <LoginToast toast={stage.toast} onClose={stage.dismiss} />

      <header className="mx-auto flex max-w-2xl items-center justify-between py-7">
        <Link to="/" aria-label="Voltar para a North">
          <Logo size={34} />
        </Link>
        <Link to="/" className={QUIET}>
          Voltar à conversa
        </Link>
      </header>

      {!profile ? (
        <p className="mt-20 text-center text-sm text-muted-foreground" role="status">
          Um instante…
        </p>
      ) : (
        <div className="nx-phase mx-auto max-w-2xl space-y-5">
          {/* Identidade */}
          <section
            className={cn(
              CARD,
              "flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left",
            )}
          >
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={locked}
              className="group relative rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/60"
              aria-label={profile.avatar ? "Trocar a foto" : "Colocar uma foto"}
            >
              <Avatar version={profile.avatar} name={profile.name} size={104} />
              <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-xs text-[#F2EFE8] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                {profile.avatar ? "Trocar" : "Colocar foto"}
              </span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              className="sr-only"
              tabIndex={-1}
              onChange={pickPhoto}
            />
            <div className="flex-1">
              <h1 className="font-display text-2xl font-light text-[#fbf3dc]">
                {profile.name ?? "Seu perfil"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Na North desde {longDate(profile.createdAt)} · {sinceText(profile.createdAt)}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={locked}
                  className={QUIET}
                >
                  {profile.avatar ? "Trocar foto" : "Colocar foto"}
                </button>
                {profile.avatar && (
                  <button type="button" onClick={removePhoto} disabled={locked} className={QUIET}>
                    Tirar foto
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Como quer ser chamado */}
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Como você quer que eu te chame?</h2>
            <form onSubmit={saveName} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="pf-name" className="sr-only">
                Como você quer que eu te chame
              </label>
              <input
                id="pf-name"
                value={name}
                maxLength={DISPLAY_NAME_MAX}
                autoComplete="nickname"
                onChange={(e) => setName(e.target.value)}
                className={FIELD}
              />
              <button type="submit" disabled={locked} className={cn(SECONDARY, "sm:h-[50px]")}>
                Salvar
              </button>
            </form>
          </section>

          {/* Preferências */}
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Jeito de conversar e gostos</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {profile.onboarding === "done"
                ? "Você já contou como gosta de conversar e do que gosta. A North também vai aprendendo com as conversas."
                : "Você ainda não respondeu as perguntas de boas-vindas. Com elas, a North conversa do seu jeito desde o começo."}
            </p>
            <Link
              to="/boas-vindas"
              className={cn(SECONDARY, "mt-4 inline-grid place-items-center")}
            >
              {profile.onboarding === "done"
                ? "Refazer as perguntas de boas-vindas"
                : "Responder agora"}
            </Link>
          </section>

          {/* Login */}
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Informações de login</h2>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground">E-mail</dt>
                <dd className="mt-0.5 text-foreground/90">
                  <span className="break-all">{profile.email}</span>{" "}
                  <span
                    className={cn(
                      "ml-1 whitespace-nowrap text-xs",
                      profile.emailVerified ? "text-primary/80" : "text-[#e8955a]/80",
                    )}
                  >
                    {profile.emailVerified ? "confirmado" : "não confirmado"}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground">Forma de entrar</dt>
                <dd className="mt-0.5 text-foreground/90">E-mail e senha</dd>
              </div>
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground">Conta criada em</dt>
                <dd className="mt-0.5 text-foreground/90">{longDate(profile.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground">
                  Aparelhos conectados
                </dt>
                <dd className="mt-0.5 text-foreground/90">{sessions.length || 1}</dd>
              </div>
            </dl>

            {sessions.length > 0 && (
              <ul className="mt-5 divide-y divide-white/5 rounded-2xl border border-white/5">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <span className="text-foreground/90">
                      {deviceLabel(s.userAgent)}
                      {s.id === currentSession && (
                        <span className="ml-2 text-xs text-primary/80">este aparelho</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      último uso {shortDateTime(new Date(s.updatedAt).toISOString())}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {sessions.length > 1 && (
              <button
                type="button"
                onClick={signOutOthers}
                disabled={locked}
                className={cn(SECONDARY, "mt-4")}
              >
                Sair dos outros aparelhos
              </button>
            )}
          </section>

          {/* Trocar e-mail */}
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Trocar e-mail</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Por segurança, pede a sua senha atual e só vale depois da confirmação por e-mail.
            </p>
            {emailSent && (
              <p
                className="mt-3 rounded-2xl bg-primary/10 px-4 py-3 text-sm text-[#fbf3dc]/90"
                role="status"
              >
                Pedido enviado para trocar para {emailSent}. Confira a sua caixa de entrada (e o
                spam).
              </p>
            )}
            <form onSubmit={changeEmail} noValidate className="mt-4 space-y-3">
              <div>
                <label htmlFor="pf-email" className={LABEL}>
                  E-mail novo
                </label>
                <input
                  id="pf-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className={FIELD}
                />
              </div>
              <div>
                <label htmlFor="pf-email-pass" className={LABEL}>
                  Senha atual
                </label>
                <input
                  id="pf-email-pass"
                  type="password"
                  autoComplete="current-password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  className={FIELD}
                />
              </div>
              <button type="submit" disabled={locked} className={PRIMARY}>
                Pedir a troca de e-mail
              </button>
            </form>
          </section>

          {/* Trocar senha */}
          <section className={CARD}>
            <h2 className={CARD_TITLE}>Trocar senha</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Pede a sua senha atual. Depois da troca, os outros aparelhos saem da conta.
            </p>
            <form onSubmit={changePassword} noValidate className="mt-4 space-y-3">
              <div>
                <label htmlFor="pf-pass" className={LABEL}>
                  Senha atual
                </label>
                <input
                  id="pf-pass"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={FIELD}
                />
              </div>
              <div>
                <label htmlFor="pf-new" className={LABEL}>
                  Senha nova{" "}
                  <span className="text-muted-foreground/60">(mínimo {MIN_PASSWORD})</span>
                </label>
                <input
                  id="pf-new"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={FIELD}
                />
              </div>
              <div>
                <label htmlFor="pf-new2" className={LABEL}>
                  Repita a senha nova
                </label>
                <input
                  id="pf-new2"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={FIELD}
                />
              </div>
              <button type="submit" disabled={locked} className={PRIMARY}>
                Trocar senha
              </button>
            </form>
          </section>

          <div className="flex justify-center pt-2">
            <button type="button" onClick={signOut} disabled={locked} className={QUIET}>
              Sair da conta
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

/**
 * Recorta a foto no centro em 256×256 e regrava (WebP; JPEG se o navegador não gerar WebP).
 * Regravar tira os metadados da foto original, como a localização.
 */
async function squarePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  );
  bitmap.close();
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode("image/webp", 0.86);
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", 0.86);
  if (!blob || blob.size > AVATAR_MAX_BYTES) throw new Error("foto");
  return blob;
}
