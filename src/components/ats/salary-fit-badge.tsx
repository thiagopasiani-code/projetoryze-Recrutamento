import { CEILING_FIT_LABEL, ceilingFit, formatMoney, percentChange } from "@/lib/ats/compensation";
import { cn } from "@/lib/utils";

const FIT_STYLE = {
  dentro: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  ate_10: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  acima_10: "bg-red-500/15 text-red-700 dark:text-red-400",
  sem_dado: "bg-bg-surface-2 text-fg-muted",
} as const;

/**
 * Pretensão x teto da vaga. A cor nunca vem sozinha: o texto diz o valor e
 * quanto passa do teto, para não depender de distinguir verde/amarelo/vermelho.
 */
export function SalaryFitBadge({
  expected,
  ceiling,
  className,
}: {
  expected: number | null;
  ceiling: number | null;
  className?: string;
}) {
  if (expected === null) return null;
  const fit = ceilingFit(expected, ceiling);
  const over = fit === "ate_10" || fit === "acima_10" ? percentChange(ceiling, expected) : null;

  return (
    <span
      title={CEILING_FIT_LABEL[fit]}
      className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium", FIT_STYLE[fit], className)}
    >
      R$ {formatMoney(expected)}
      {fit === "dentro" && <span>· na faixa</span>}
      {over !== null && <span>· +{over}%</span>}
    </span>
  );
}
