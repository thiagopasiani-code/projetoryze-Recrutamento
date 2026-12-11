import type { ApplicationStatus } from "./pipeline";

/**
 * As 11 mensagens de WhatsApp do plano (doc "Plataforma Ryze: avaliação
 * crítica e plano de melhorias", 10/12). O envio é sempre manual, pelo
 * WhatsApp do próprio Thiago: a plataforma só preenche e copia. Nada de
 * envio automático por número comum (risco de bloqueio, decisão de 10/12).
 *
 * [NOME], [VAGA] e [CIDADE] são preenchidos sozinhos; os demais colchetes
 * ([DIA], [HORA], [LINK], [PONTO DO PERFIL], [QUEM INDICOU], [PONTO FORTE])
 * ficam para o recrutador completar.
 */
export interface WhatsAppTemplate {
  id: string;
  label: string;
  text: string;
  /** Etapas em que a mensagem costuma ser usada (para sugerir primeiro). */
  stages: ApplicationStatus[];
}

export const WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: "contato_inscrito",
    label: "1. Primeiro contato com quem se inscreveu",
    stages: ["triagem", "contato"],
    text: `Oi, [NOME], tudo bem? Aqui é o Thiago, consultor da Ryze RH. Vi sua candidatura para a vaga de [VAGA] em [CIDADE] e gostei do seu perfil. Para eu já ver se a vaga faz sentido para você, me responde rapidinho:
1. Está trabalhando hoje?
2. Salário atual (bruto por mês):
3. Benefícios que tem hoje (VR/VA, plano de saúde, outros):
4. Pretensão salarial:
5. Disponibilidade para começar:`,
  },
  {
    id: "contato_busca_ativa",
    label: "2. Primeiro contato na busca ativa (LinkedIn)",
    stages: ["triagem", "contato"],
    text: "Oi, [NOME], tudo bem? Sou o Thiago, consultor da Ryze RH. Estou conduzindo a seleção para [VAGA] em [CIDADE] e seu perfil chamou minha atenção pela experiência em [PONTO DO PERFIL]. Você estaria aberto(a) a conhecer a oportunidade? Se sim, me passa seu WhatsApp que te envio os detalhes.",
  },
  {
    id: "contato_indicacao",
    label: "3. Primeiro contato com quem veio por indicação",
    stages: ["triagem", "contato"],
    text: "Oi, [NOME], tudo bem? Sou o Thiago, da Ryze RH. O(a) [QUEM INDICOU] me indicou seu nome para a vaga de [VAGA] em [CIDADE]. Posso te contar mais? Se fizer sentido, já me responde: está trabalhando hoje, qual seu salário atual e benefícios, e qual sua pretensão.",
  },
  {
    id: "sem_resposta",
    label: "4. Sem resposta depois de 24 a 48 horas",
    stages: ["contato"],
    text: 'Oi, [NOME]! Passando para saber se ainda tem interesse na vaga de [VAGA]. O processo está andando, e queria muito considerar seu perfil. Se preferir, me responde só com "sim" que eu te ligo.',
  },
  {
    id: "pretensao_acima",
    label: "5. Pretensão acima da faixa da vaga",
    stages: ["contato"],
    text: "[NOME], obrigado pelas informações! A faixa desta vaga hoje fica um pouco abaixo da sua pretensão. Se o pacote de benefícios e o crescimento fizerem sentido, você teria flexibilidade? Se não, sem problema: mantenho seu perfil no nosso banco de talentos para vagas mais alinhadas.",
  },
  {
    id: "convite_entrevista",
    label: "6. Convite para a entrevista com a Ryze",
    stages: ["contato", "entrevista_ryze"],
    text: "[NOME], seu perfil seguiu no processo de [VAGA]! Quero te conhecer melhor numa conversa de cerca de 30 minutos por vídeo. Tenho [DIA] às [HORA] ou [DIA] às [HORA]. Qual fica melhor? Para eu te enviar o convite, me confirma seu e-mail. A conversa é gravada só para eu registrar suas respostas com fidelidade, tudo bem?",
  },
  {
    id: "lembrete_entrevista",
    label: "7. Lembrete no dia da entrevista",
    stages: ["entrevista_ryze"],
    text: "Bom dia, [NOME]! Só confirmando nossa conversa hoje às [HORA]. O link é este: [LINK]. Até já!",
  },
  {
    id: "finalista",
    label: "8. Aviso de finalista",
    stages: ["finalista_enviado"],
    text: "[NOME], tenho uma boa notícia: você está entre os finalistas da vaga de [VAGA], e seu perfil foi apresentado à empresa. Agora a decisão está com eles, e te aviso assim que tiver retorno, até [DIA].",
  },
  {
    id: "reprovado_triagem",
    label: "9. Reprovação na triagem do currículo",
    stages: ["rejeitado"],
    text: "Oi, [NOME], tudo bem? Obrigado pelo interesse na vaga de [VAGA]. Neste momento, seguimos com perfis mais próximos dos requisitos da empresa. Seu currículo fica no banco de talentos da Ryze, e te procuro quando surgir uma vaga alinhada.",
  },
  {
    id: "reprovado_entrevista",
    label: "10. Reprovação depois da entrevista",
    stages: ["rejeitado"],
    text: "[NOME], obrigado pelo tempo na nossa conversa. Desta vez a empresa seguiu com outro perfil para a vaga de [VAGA]. Gostei muito de te conhecer, [PONTO FORTE] é um diferencial seu. Mantenho seu perfil no radar para as próximas oportunidades.",
  },
  {
    id: "aprovado",
    label: "11. Aprovado",
    stages: ["contratado"],
    text: "[NOME], parabéns! Você foi aprovado(a) para a vaga de [VAGA]! A empresa vai entrar em contato para os próximos passos, e qualquer dúvida me chama aqui. Sucesso nessa nova fase!",
  },
];

/** Primeiro nome, com só a inicial maiúscula ("MARIA SILVA" → "Maria"). */
export function firstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  return first ? first.charAt(0).toLocaleUpperCase("pt-BR") + first.slice(1).toLocaleLowerCase("pt-BR") : "";
}

export function fillTemplate(text: string, data: { name: string; jobTitle: string; city: string | null }): string {
  let out = text.replaceAll("[NOME]", firstName(data.name) || "[NOME]").replaceAll("[VAGA]", data.jobTitle);
  if (data.city) out = out.replaceAll("[CIDADE]", data.city);
  return out;
}

/** Link wa.me com a mensagem: abre o WhatsApp do recrutador, que envia à mão. */
export function whatsAppLink(phone: string | null, text: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
