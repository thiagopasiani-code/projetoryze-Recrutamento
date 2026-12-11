import OpenAI from "openai";

/**
 * Camada ÚNICA de acesso a modelos de IA. Toda chamada de IA do site passa
 * por aqui — nenhum outro arquivo deve importar `openai` diretamente ou
 * saber qual provedor está por trás. Trocar de provedor é mudança só neste
 * arquivo.
 *
 * Histórico de provedor (documentado porque já mudou três vezes):
 * Anthropic (plano original) → OpenAI (decisão do cliente) → Gemini (troca
 * temporária, tier gratuito, só para testes) → OpenAI de novo, agora com
 * chave PAGA (decisão definitiva do cliente).
 *
 * ⚠️ A chave (`OPENAI_API_KEY`) é sensível: nunca expor no client, nunca
 * commitar (fica só em `.env.local`, git-ignorado, e nas env vars da
 * Vercel). Ver HANDOFF.md para o histórico completo e status de segurança.
 */
export function getAiClient() {
  const key = process.env.OPENAI_API_KEY;

  if (!key) {
    throw new Error("IA não está configurada: defina OPENAI_API_KEY em .env.local");
  }

  return new OpenAI({ apiKey: key });
}

/**
 * Um modelo por tarefa, mas as 3 apontam pra `gpt-5.4-mini` — o tier "mini"
 * da geração atual (confirmado disponível e funcional nesta chave via
 * `GET /v1/models` + chamada real, incluindo `response_format:
 * json_object` usado pelo currículo). Nenhuma das 3 tarefas exige
 * raciocínio de ponta: currículo e análise de LinkedIn são reorganizar/
 * comentar texto que o próprio candidato forneceu (não inventar do zero),
 * e a entrevista segue um roteiro de perguntas com um prompt de sistema
 * bem definido — o tier "mini" entrega qualidade de escrita em PT-BR
 * suficiente por uma fração do custo do modelo cheio (`gpt-5.4`), e é mais
 * robusto que o tier "nano" pra manter nuance/coerência num texto mais
 * longo como o currículo. Se a qualidade não for suficiente em produção,
 * o primeiro passo é testar `gpt-5.4` (sem "-mini") antes de diferenciar
 * modelo por tarefa.
 */
export const AI_MODELS = {
  linkedinAnalysis: "gpt-5.4-mini",
  resumeGeneration: "gpt-5.4-mini",
  resumeExtraction: "gpt-5.4-mini",
  resumeImprove: "gpt-5.4-mini",
  interview: "gpt-5.4-mini",
  /** Voz das perguntas da Simulação de Entrevista (texto → áudio) — tier
   * "mini" também aqui, mesmo raciocínio de custo dos modelos de texto acima. */
  interviewVoice: "gpt-4o-mini-tts",
} as const;

/**
 * Relatório comparativo dos finalistas (entrega 6 do plano de recrutamento,
 * 2026-12-11). Texto longo, para o cliente final, a partir de currículo +
 * entrevista: por isso é a única tarefa que pode usar um modelo maior.
 *
 * Provedor escolhido pela configuração, sem mudar código:
 * - `ANTHROPIC_API_KEY` definida na Vercel → Claude (mesma IA com que o
 *   padrão de relatório da Ryze foi construído);
 * - senão → OpenAI, com a chave que o site já usa.
 */
export const REPORT_MODELS = {
  anthropic: "claude-opus-5-5",
  openai: "gpt-5.4",
} as const;

export interface StructuredJsonResult {
  data: unknown;
  provider: "anthropic" | "openai";
  model: string;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

/**
 * Pede à IA um JSON que siga `schema` (JSON Schema com
 * `additionalProperties: false` em todo objeto). Lança erro se a resposta
 * vier vazia, recusada ou cortada.
 */
export async function generateStructuredJson(params: {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<StructuredJsonResult> {
  const maxTokens = params.maxTokens ?? 16000;

  if (process.env.ANTHROPIC_API_KEY) {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const model = REPORT_MODELS.anthropic;
    const response = await client.beta.messages.create({
      model,
      max_tokens: maxTokens,
      // Se o modelo principal recusar, a própria API tenta um modelo
      // alternativo na mesma chamada.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: {
        effort: "medium",
        format: { type: "json_schema", schema: params.schema },
      },
      system: params.system,
      messages: [{ role: "user", content: params.user }],
    });
    if (response.stop_reason === "refusal") throw new Error("A IA recusou gerar o relatório.");
    if (response.stop_reason === "max_tokens") throw new Error("O relatório ficou longo demais para a IA.");
    const text = response.content
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("")
      .trim();
    if (!text) throw new Error("A IA devolveu uma resposta vazia.");
    const input = response.usage.input_tokens + (response.usage.cache_read_input_tokens ?? 0);
    return {
      data: JSON.parse(text),
      provider: "anthropic",
      model: response.model,
      usage: {
        prompt_tokens: input,
        completion_tokens: response.usage.output_tokens,
        total_tokens: input + response.usage.output_tokens,
      },
    };
  }

  const openai = getAiClient();
  let model: string = REPORT_MODELS.openai;
  const request = (m: string) =>
    openai.chat.completions.create({
      model: m,
      max_completion_tokens: maxTokens,
      response_format: {
        type: "json_schema",
        json_schema: { name: params.schemaName, schema: params.schema, strict: true },
      },
      messages: [
        { role: "system", content: params.system },
        { role: "user", content: params.user },
      ],
    });
  let completion;
  try {
    completion = await request(model);
  } catch (err) {
    // Se a chave não tiver acesso ao modelo maior, usa o "mini", que já
    // roda no site.
    if ((err as { status?: number }).status !== 404) throw err;
    model = AI_MODELS.resumeGeneration;
    completion = await request(model);
  }
  const choice = completion.choices[0];
  if (choice?.finish_reason === "length") throw new Error("O relatório ficou longo demais para a IA.");
  const content = choice?.message?.content ?? "";
  if (!content) throw new Error("A IA devolveu uma resposta vazia.");
  return {
    data: JSON.parse(content),
    provider: "openai",
    model,
    usage: {
      prompt_tokens: completion.usage?.prompt_tokens ?? 0,
      completion_tokens: completion.usage?.completion_tokens ?? 0,
      total_tokens: completion.usage?.total_tokens ?? 0,
    },
  };
}
