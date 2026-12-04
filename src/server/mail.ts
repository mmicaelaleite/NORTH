import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envio de e-mails por SMTP.
 * Desenvolvimento: Mailpit (docker-compose, http://localhost:8025).
 * Produção (gratuito): Brevo ou Resend via SMTP, com domínio autenticado.
 */
let transport: Transporter | undefined;

function getTransport() {
  if (!transport) {
    const host = process.env["SMTP_HOST"];
    if (!host) throw new Error("SMTP_HOST não configurado.");
    const user = process.env["SMTP_USER"];
    transport = nodemailer.createTransport({
      host,
      port: Number(process.env["SMTP_PORT"] || 587),
      secure: ["1", "true", "yes"].includes((process.env["SMTP_SECURE"] ?? "").toLowerCase()),
      auth: user ? { user, pass: process.env["SMTP_PASS"] ?? "" } : undefined,
    });
  }
  return transport;
}

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
}) {
  await getTransport().sendMail({
    from: process.env["MAIL_FROM"] || "North <nao-responda@north.local>",
    ...message,
  });
}

/** Escapa texto para uso seguro dentro de HTML de e-mail. */
export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
