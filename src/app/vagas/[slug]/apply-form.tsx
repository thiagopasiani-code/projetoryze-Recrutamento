"use client";

import { startTransition, useActionState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { submitApplication, type ApplicationState } from "./actions";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { AVAILABILITIES, BENEFITS, EMPLOYMENT_STATUSES, SOURCES, type Source } from "@/lib/ats/compensation";

const initialState: ApplicationState = { status: "idle" };

interface JobQuestion {
  id: string;
  question: string;
}

export function ApplyForm({
  jobPostingId,
  questions,
  source,
}: {
  jobPostingId: string;
  questions: JobQuestion[];
  /** Canal vindo do link (?origem=). `null` = o formulário pergunta. */
  source: Source | null;
}) {
  const [state, formAction, isPending] = useActionState(submitApplication, initialState);

  // Envio manual em vez de `<form action>`: com `action`, o React limpa o
  // formulário inteiro depois de cada envio — inclusive quando o servidor
  // devolve erro, o que faria o candidato redigitar tudo (e reanexar o PDF)
  // por causa de um único campo.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => formAction(formData));
  }

  if (state.status === "success") {
    return (
      <p className="mt-6 flex items-center gap-2 rounded-md bg-accent-500/10 px-4 py-3 text-body-sm text-accent-600 dark:text-accent-400">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        Candidatura recebida! Nossa equipe vai analisar seu perfil.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
      <input type="hidden" name="job_posting_id" value={jobPostingId} />

      <FormField label="Nome completo" htmlFor="name" required>
        <Input id="name" name="name" placeholder="Seu nome" required />
      </FormField>
      <FormField label="E-mail" htmlFor="email" required>
        <Input id="email" name="email" type="email" placeholder="voce@email.com" required />
      </FormField>
      <FormField label="WhatsApp" htmlFor="phone" required helperText="Com DDD. É por onde a equipe entra em contato.">
        <Input id="phone" name="phone" type="tel" placeholder="(00) 00000-0000" required />
      </FormField>
      <FormField label="Cidade onde mora" htmlFor="city" required>
        <Input id="city" name="city" placeholder="Ex: Vitória/ES" required />
      </FormField>
      <FormField label="LinkedIn" htmlFor="linkedin_url" helperText="Opcional — cole o link do seu perfil">
        <Input id="linkedin_url" name="linkedin_url" type="url" placeholder="https://linkedin.com/in/seu-perfil" />
      </FormField>
      <fieldset className="flex flex-col gap-5 rounded-lg border border-border p-5">
        <legend className="px-1 font-display text-body-md font-semibold text-fg">Sua situação atual</legend>
        <p className="-mt-2 text-body-sm text-fg-muted">
          Usamos essas informações só para avaliar a compatibilidade com a vaga.
        </p>

        <FormField label="Situação atual" htmlFor="employment_status" required>
          <Select id="employment_status" name="employment_status" defaultValue="" required>
            <option value="" disabled>
              Selecione
            </option>
            {EMPLOYMENT_STATUSES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            label="Salário atual (R$/mês)"
            htmlFor="current_salary"
            required
            helperText="Bruto. Se não estiver trabalhando, o último salário."
          >
            <Input id="current_salary" name="current_salary" inputMode="decimal" placeholder="Ex: 3.000,00" required />
          </FormField>
          <FormField label="Pretensão salarial (R$/mês)" htmlFor="expected_salary" required helperText="Bruto.">
            <Input id="expected_salary" name="expected_salary" inputMode="decimal" placeholder="Ex: 3.500,00" required />
          </FormField>
        </div>

        <div>
          <p className="text-body-sm font-medium text-fg">Benefícios que você tem hoje</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <Checkbox
                key={b.value}
                id={`current-benefit-${b.value}`}
                name="current_benefits"
                value={b.value}
                label={b.label}
              />
            ))}
          </div>
        </div>

        <FormField label="Disponibilidade para começar" htmlFor="availability" required>
          <Select id="availability" name="availability" defaultValue="" required>
            <option value="" disabled>
              Selecione
            </option>
            {AVAILABILITIES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>

        {source ? (
          <input type="hidden" name="source" value={source} />
        ) : (
          <FormField label="Como você soube desta vaga?" htmlFor="source" required>
            <Select id="source" name="source" defaultValue="" required>
              <option value="" disabled>
                Selecione
              </option>
              {SOURCES.filter((o) => o.value !== "busca_ativa").map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </FormField>
        )}
      </fieldset>

      <FormField label="Currículo (PDF)" htmlFor="resume" required helperText="Máximo 6 MB">
        <input
          id="resume"
          name="resume"
          type="file"
          accept="application/pdf"
          required
          className="block w-full text-body-sm text-fg file:mr-4 file:rounded-md file:border-0 file:bg-bg-surface-2 file:px-4 file:py-2.5 file:text-body-sm file:font-medium file:text-fg hover:file:bg-bg-surface-2/80"
        />
      </FormField>

      {questions.map((q) => (
        <FormField key={q.id} label={q.question} htmlFor={`question-${q.id}`} required>
          <Textarea id={`question-${q.id}`} name={`question-${q.id}`} rows={3} required />
        </FormField>
      ))}

      <label htmlFor="terms" className="flex items-start gap-2.5 text-body-sm text-fg-muted">
        <input
          id="terms"
          name="terms"
          type="checkbox"
          required
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-border text-accent-600 focus-visible:outline-2 focus-visible:outline-accent-500"
        />
        <span>
          Ao se candidatar, você concorda com nossos{" "}
          <Link href="/termos" target="_blank" className="font-medium text-accent-600 underline underline-offset-2 dark:text-accent-400">
            Termos de Uso
          </Link>{" "}
          e com a{" "}
          <Link href="/privacidade" target="_blank" className="font-medium text-accent-600 underline underline-offset-2 dark:text-accent-400">
            Política de Privacidade
          </Link>
          , e entra automaticamente no banco de talentos da Ryze, podendo ser considerado(a) para
          outras vagas futuras. Seus dados ficam guardados por até 24 meses após o último contato e,
          depois disso, são anonimizados. Você pode pedir a exclusão antes, a qualquer momento.
        </span>
      </label>

      {state.status === "error" && (
        <p className="flex items-center gap-2 rounded-md bg-error/10 px-4 py-3 text-body-sm text-error">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {state.message}
        </p>
      )}

      <Button type="submit" size="lg" loading={isPending} className="w-full">
        Enviar candidatura
      </Button>
    </form>
  );
}
