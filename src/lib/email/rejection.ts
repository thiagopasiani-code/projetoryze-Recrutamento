import { getResendClient } from "./client";

// Mesmo fallback do convite de WhatsApp — sem `RESEND_FROM_EMAIL` configurado
// com domínio verificado, `onboarding@resend.dev` só entrega pro dono da
// conta Resend. Ver `src/lib/email/whatsapp-invite.ts`.
const FROM_ADDRESS = process.env.RESEND_FROM_EMAIL || "Ryze <onboarding@resend.dev>";

/**
 * Texto conforme o motivo da rejeição (ver `rejectionEmailVariant` em
 * src/lib/ats/rejection-email.ts). Baseado nas mensagens prontas do plano.
 */
export type RejectionEmailVariant = "triagem" | "pos_entrevista" | "condicoes" | "vaga_fechada";

function paragraphs(variant: RejectionEmailVariant, jobTitle: string): string[] {
  const job = `<strong>${jobTitle}</strong>`;
  switch (variant) {
    case "pos_entrevista":
      return [
        `Obrigado pelo seu tempo e pela conversa no processo para a vaga de ${job}.`,
        "Desta vez a empresa seguiu com outro perfil. Gostamos de conhecer você, e seu perfil continua no banco de talentos da Ryze para as próximas oportunidades.",
      ];
    case "condicoes":
      return [
        `Obrigado pelo interesse na vaga de ${job}.`,
        "As condições desta vaga (faixa salarial, benefícios ou formato de trabalho) ficaram abaixo do que você busca neste momento. Seu perfil fica no banco de talentos da Ryze, e entramos em contato quando surgir uma vaga mais alinhada.",
      ];
    case "vaga_fechada":
      return [
        `Obrigado pelo interesse na vaga de ${job}.`,
        "A empresa encerrou ou suspendeu esta vaga. Seu perfil continua no banco de talentos da Ryze, e você pode se candidatar às outras vagas abertas.",
      ];
    case "triagem":
    default:
      return [
        `Obrigado pelo interesse na vaga de ${job}.`,
        "Neste momento seguimos com perfis mais próximos dos requisitos da empresa. Seu currículo fica no banco de talentos da Ryze, e entramos em contato quando surgir uma vaga alinhada.",
      ];
  }
}

/**
 * Programa (ou envia) o aviso de reprovação. Com `scheduledAt`, o Resend
 * guarda o e-mail e só dispara na hora marcada; até lá, `cancelRejectionEmail`
 * desfaz. Devolve o id do e-mail no Resend, ou `null` se o Resend não está
 * configurado. Lança em caso de erro do Resend.
 */
export async function sendRejectionEmail(
  to: string,
  name: string,
  jobTitle: string,
  vagasLink: string,
  variant: RejectionEmailVariant,
  scheduledAt?: Date
): Promise<string | null> {
  const resend = getResendClient();

  if (!resend) {
    console.warn("[email] RESEND_API_KEY não configurada — e-mail de rejeição não enviado.");
    return null;
  }
  if (!to) return null;

  const firstName = name.trim().split(" ")[0];
  const greeting = firstName ? `Olá, ${firstName},` : "Olá,";
  const body = paragraphs(variant, jobTitle)
    .map((p) => `<p>${p}</p>`)
    .join("\n        ");

  const { data, error } = await resend.emails.send({
    from: FROM_ADDRESS,
    to,
    subject: `Sobre sua candidatura — ${jobTitle}`,
    ...(scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {}),
    html: `
      <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; color: #2E2C2A; line-height: 1.5;">
        <h1 style="font-size: 20px; margin-bottom: 12px;">${greeting}</h1>
        ${body}
        <p style="margin: 28px 0;">
          <a href="${vagasLink}" style="background: #E85C2A; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; display: inline-block;">
            Ver vagas abertas
          </a>
        </p>
        <p>Boa sorte na sua busca!</p>
        <p style="color: #6B6864; font-size: 13px; margin-top: 24px;">Equipe Ryze<br />Se o botão não funcionar, copie e cole este link no navegador:<br />${vagasLink}</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Resend error: ${error.message}`);
  }
  return data?.id ?? null;
}

/** Cancela um e-mail programado que ainda não saiu. Lança em caso de erro. */
export async function cancelRejectionEmail(emailId: string): Promise<void> {
  const resend = getResendClient();
  if (!resend) return;
  const { error } = await resend.emails.cancel(emailId);
  if (error) throw new Error(`Resend error: ${error.message}`);
}
