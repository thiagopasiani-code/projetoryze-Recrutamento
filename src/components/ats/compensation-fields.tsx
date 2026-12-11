import { Wallet } from "lucide-react";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  BENEFITS,
  CONTRACT_TYPES,
  WORK_MODELS,
  formatMoney,
  type JobCompensation,
} from "@/lib/ats/compensation";

/**
 * Bloco "Remuneração e condições" dos formulários de criar e editar vaga.
 * Campos não controlados (defaultValue): a Server Action lê tudo do FormData
 * via `parseJobCompensation`. Nada aqui aparece para o candidato, exceto a
 * faixa salarial quando "Mostrar no anúncio" estiver marcado.
 */
export function CompensationFields({ initial }: { initial?: Partial<JobCompensation> | null }) {
  const benefits = new Set(initial?.benefits ?? []);

  return (
    <div className="rounded-xl border border-border bg-bg-surface-2/40 p-5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gradient-ryze text-white shadow-glow-sm">
          <Wallet className="h-4.5 w-4.5" />
        </span>
        <div>
          <p className="font-display text-body-md font-semibold text-fg">Remuneração e condições</p>
          <p className="text-body-sm text-fg-muted">
            Uso interno. É a base para comparar a pretensão dos candidatos com o que o cliente oferece.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormField label="Cliente (empresa)" htmlFor="client_name">
          <Input id="client_name" name="client_name" defaultValue={initial?.client_name ?? ""} className="bg-bg" />
        </FormField>
        <FormField label="Cidade da vaga" htmlFor="city">
          <Input id="city" name="city" placeholder="Ex: Vitória/ES" defaultValue={initial?.city ?? ""} className="bg-bg" />
        </FormField>
        <FormField label="Regime" htmlFor="contract_type">
          <Select id="contract_type" name="contract_type" defaultValue={initial?.contract_type ?? ""} className="bg-bg">
            <option value="">Selecione</option>
            {CONTRACT_TYPES.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Modelo de trabalho" htmlFor="work_model">
          <Select id="work_model" name="work_model" defaultValue={initial?.work_model ?? ""} className="bg-bg">
            <option value="">Selecione</option>
            {WORK_MODELS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Salário mínimo da faixa (R$/mês bruto)" htmlFor="salary_min">
          <Input
            id="salary_min"
            name="salary_min"
            inputMode="decimal"
            placeholder="Ex: 2.800,00"
            defaultValue={formatMoney(initial?.salary_min)}
            className="bg-bg"
          />
        </FormField>
        <FormField
          label="Salário máximo / teto do cliente (R$/mês bruto)"
          htmlFor="salary_max"
          helperText="É o teto usado para comparar com a pretensão."
        >
          <Input
            id="salary_max"
            name="salary_max"
            inputMode="decimal"
            placeholder="Ex: 3.500,00"
            defaultValue={formatMoney(initial?.salary_max)}
            className="bg-bg"
          />
        </FormField>
      </div>

      <p className="mt-5 text-body-sm font-medium text-fg">Benefícios oferecidos</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {BENEFITS.map((b) => (
          <Checkbox
            key={b.value}
            id={`benefit-${b.value}`}
            name="benefits"
            value={b.value}
            defaultChecked={benefits.has(b.value)}
            label={b.label}
          />
        ))}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormField label="Valor do VR/VA (R$/mês)" htmlFor="meal_allowance" helperText="Opcional">
          <Input
            id="meal_allowance"
            name="meal_allowance"
            inputMode="decimal"
            placeholder="Ex: 600,00"
            defaultValue={formatMoney(initial?.meal_allowance)}
            className="bg-bg"
          />
        </FormField>
        <FormField label="Outros benefícios / observações" htmlFor="benefits_notes" helperText="Opcional">
          <Input
            id="benefits_notes"
            name="benefits_notes"
            placeholder="Ex: Gympass, auxílio home office"
            defaultValue={initial?.benefits_notes ?? ""}
            className="bg-bg"
          />
        </FormField>
      </div>

      <div className="mt-5">
        <Checkbox
          id="show_salary"
          name="show_salary"
          defaultChecked={initial?.show_salary ?? false}
          label="Mostrar a faixa salarial no anúncio da vaga (desligado = o candidato não vê)"
        />
      </div>
    </div>
  );
}
