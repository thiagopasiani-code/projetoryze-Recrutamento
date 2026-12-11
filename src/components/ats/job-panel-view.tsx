import { formatMoney } from "@/lib/ats/compensation";
import type { JobPanel, SalaryPoint } from "@/lib/ats/panel";
import { cn } from "@/lib/utils";

/**
 * Painel por vaga. `variant="cliente"` é a versão aberta por link, sem login:
 * só números agregados, sem nome de candidato, canais só com o total e
 * motivos agrupados (ver o plano, seção "Painel por vaga").
 */
export function JobPanelView({ panel, variant }: { panel: JobPanel; variant: "interno" | "cliente" }) {
  const internal = variant === "interno";
  const { totals, salary, job } = panel;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Candidaturas" value={totals.applications} />
        <Tile label="Finalistas enviados" value={totals.finalists} />
        <Tile
          label="Candidaturas analisadas por finalista"
          value={totals.applicationsPerFinalist ?? "—"}
        />
        <Tile
          label={totals.daysToFirstFinalist !== null ? "Dias até o 1º finalista" : "Dias com a vaga aberta"}
          value={totals.daysToFirstFinalist ?? totals.daysOpen}
        />
      </section>

      <Card title="Funil do processo" subtitle="Quantas pessoas chegaram a cada etapa (etapa máxima alcançada).">
        <Bars
          rows={panel.funnel.map((f) => ({
            key: f.label,
            label: f.label,
            value: f.count,
            note: f.conversion !== null ? `${f.conversion}% da etapa anterior` : null,
          }))}
        />
      </Card>

      <Card
        title="Candidaturas por canal"
        subtitle={internal ? "Volume e quanto cada canal converte." : "De onde vieram as candidaturas."}
      >
        {panel.channels.length === 0 ? (
          <Empty />
        ) : internal ? (
          <table className="w-full text-left text-body-sm">
            <thead className="text-caption uppercase tracking-wide text-fg-muted">
              <tr>
                <th className="py-2 font-medium">Canal</th>
                <th className="py-2 text-right font-medium">Candidaturas</th>
                <th className="py-2 text-right font-medium">Passaram da triagem</th>
                <th className="py-2 text-right font-medium">Finalistas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {panel.channels.map((c) => (
                <tr key={c.source}>
                  <td className="py-2 text-fg">{c.label}</td>
                  <td className="py-2 text-right tabular-nums text-fg">{c.total}</td>
                  <td className="py-2 text-right tabular-nums text-fg">
                    {c.advanced} <span className="text-fg-muted">({Math.round((c.advanced / c.total) * 100)}%)</span>
                  </td>
                  <td className="py-2 text-right tabular-nums text-fg">{c.finalists}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Bars rows={panel.channels.map((c) => ({ key: c.source, label: c.label, value: c.total, note: null }))} />
        )}
      </Card>

      <Card
        title="Mercado x oferta"
        subtitle={
          job.salaryMax !== null
            ? `Pretensão salarial mensal dos candidatos comparada à faixa da vaga (${
                job.salaryMin !== null ? `R$ ${formatMoney(job.salaryMin)} a ` : "até "
              }R$ ${formatMoney(job.salaryMax)}).`
            : "Pretensão salarial mensal dos candidatos. A vaga ainda não tem faixa salarial cadastrada."
        }
      >
        {salary.informed === 0 ? (
          <Empty text="Nenhuma candidatura com pretensão informada ainda." />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Pretensão mediana" value={money(salary.medianExpected)} />
              <Stat label="Pretensão mediana de quem chegou à entrevista" value={money(salary.medianExpectedInterviewed)} />
              <Stat
                label="Acima do teto da vaga"
                value={salary.pctAboveCeiling !== null ? `${salary.pctAboveCeiling}%` : "—"}
                hint={salary.pctWithin10 !== null ? `${salary.pctWithin10}% até 10% acima (negociável)` : undefined}
              />
              <Stat
                label="Aumento pedido (mediana)"
                value={salary.medianRaisePct !== null ? `${salary.medianRaisePct > 0 ? "+" : ""}${salary.medianRaisePct}%` : "—"}
                hint="Pretensão sobre o salário atual"
              />
            </div>
            <StripPlot
              points={salary.points}
              salaryMin={job.salaryMin}
              salaryMax={job.salaryMax}
              showNames={internal}
            />
            <p className="mt-2 text-caption text-fg-muted">
              {salary.informed} de {totals.applications} candidaturas informaram pretensão. Quando a pretensão foi
              confirmada na abordagem, vale a confirmada.
            </p>
          </>
        )}
      </Card>

      <Card
        title="Motivos de descarte"
        subtitle={`${panel.rejected} candidatura${panel.rejected === 1 ? "" : "s"} descartada${panel.rejected === 1 ? "" : "s"}.`}
      >
        {panel.rejected === 0 ? (
          <Empty text="Nenhum descarte registrado." />
        ) : (
          <Bars
            rows={(internal ? panel.reasons : panel.reasonGroups).map((r) => ({
              key: r.key,
              label: r.label,
              value: r.count,
              note: null,
            }))}
          />
        )}
      </Card>

      {internal && (
        <Card
          title="Tempo em cada etapa"
          subtitle="Mediana de dias entre entrar na etapa e sair dela. Conta a partir do registro de histórico."
        >
          {panel.stageDurations.length === 0 ? (
            <Empty text="Ainda não há mudanças de etapa suficientes para medir." />
          ) : (
            <Bars
              rows={panel.stageDurations.map((d) => ({
                key: d.label,
                label: d.label,
                value: d.medianDays,
                note: `${d.samples} passage${d.samples === 1 ? "m" : "ns"}`,
                suffix: " dias",
              }))}
            />
          )}
        </Card>
      )}
    </div>
  );
}

function money(value: number | null): string {
  return value === null ? "—" : `R$ ${formatMoney(Math.round(value))}`;
}

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-bg-surface p-5">
      <p className="text-body-sm text-fg-muted">{label}</p>
      <p className="mt-1 font-display text-display-sm font-semibold tabular-nums text-fg">{value}</p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg bg-bg-surface-2/60 p-4">
      <p className="text-caption text-fg-muted">{label}</p>
      <p className="mt-0.5 font-display text-heading-md font-semibold tabular-nums text-fg">{value}</p>
      {hint && <p className="mt-0.5 text-caption text-fg-muted">{hint}</p>}
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-bg-surface p-6">
      <h2 className="font-display text-heading-sm font-semibold text-fg">{title}</h2>
      {subtitle && <p className="mt-1 text-body-sm text-fg-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ text = "Sem dados ainda." }: { text?: string }) {
  return <p className="text-body-sm text-fg-muted">{text}</p>;
}

/** Barras horizontais finas, uma cor só (magnitude), valor em texto ao lado. */
function Bars({
  rows,
}: {
  rows: { key: string; label: string; value: number; note: string | null; suffix?: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1 sm:grid sm:grid-cols-[minmax(8rem,14rem)_1fr] sm:items-center sm:gap-3">
          <span className="text-body-sm text-fg">{r.label}</span>
          <div className="flex items-center gap-2">
            <div className="h-2.5 flex-1 rounded-full bg-bg-surface-2">
              <div
                className="h-2.5 rounded-full bg-accent-500"
                style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / max) * 100)}%` }}
              />
            </div>
            <span className="w-24 shrink-0 text-right text-body-sm tabular-nums text-fg sm:w-28">
              {r.value}
              {r.suffix ?? ""}
              {r.note && <span className="block text-caption text-fg-muted">{r.note}</span>}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

const FIT_FILL = {
  dentro: "fill-emerald-500",
  ate_10: "fill-amber-500",
  acima_10: "fill-red-500",
  sem_dado: "fill-neutral-400",
} as const;

const FIT_LEGEND = [
  { key: "dentro", label: "Dentro da faixa" },
  { key: "ate_10", label: "Até 10% acima do teto" },
  { key: "acima_10", label: "Mais de 10% acima" },
] as const;

/**
 * Cada ponto é uma candidatura, na posição da pretensão. A faixa da vaga é a
 * área sombreada e o teto, a linha tracejada. Na versão do cliente o ponto
 * não leva nome.
 */
function StripPlot({
  points,
  salaryMin,
  salaryMax,
  showNames,
}: {
  points: SalaryPoint[];
  salaryMin: number | null;
  salaryMax: number | null;
  showNames: boolean;
}) {
  const W = 640;
  const H = 140;
  const PAD = 24;
  const values = points.map((p) => p.value);
  const lo = Math.min(...values, salaryMin ?? Infinity, salaryMax ?? Infinity) * 0.92;
  const hi = Math.max(...values, salaryMax ?? 0) * 1.05;
  const x = (v: number) => PAD + ((v - lo) / Math.max(1, hi - lo)) * (W - PAD * 2);
  const ticks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4);
  const counts = { dentro: 0, ate_10: 0, acima_10: 0, sem_dado: 0 };
  for (const p of points) counts[p.fit] += 1;

  return (
    <div className="mt-5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Distribuição das pretensões salariais">
        {salaryMax !== null && (
          <rect
            x={x(salaryMin ?? lo)}
            y={10}
            width={Math.max(0, x(salaryMax) - x(salaryMin ?? lo))}
            height={H - 44}
            className="fill-emerald-500/10"
          />
        )}
        {salaryMax !== null && (
          <>
            <line x1={x(salaryMax)} x2={x(salaryMax)} y1={6} y2={H - 30} className="stroke-fg-muted" strokeDasharray="4 3" />
            <text x={x(salaryMax) + 4} y={16} className="fill-fg-muted text-[15px]">
              teto R$ {formatMoney(salaryMax)}
            </text>
          </>
        )}
        <line x1={PAD} x2={W - PAD} y1={H - 30} y2={H - 30} className="stroke-border" />
        {ticks.map((t, i) => (
          <text key={i} x={x(t)} y={H - 12} textAnchor="middle" className="fill-fg-muted text-[15px]">
            {formatMoney(Math.round(t / 100) * 100)}
          </text>
        ))}
        {points.map((p, i) => (
          <circle
            key={p.id}
            cx={x(p.value)}
            cy={26 + ((i * 37) % (H - 64))}
            r={5}
            className={cn(FIT_FILL[p.fit], "stroke-bg-surface")}
            strokeWidth={2}
          >
            <title>{showNames ? `${p.name}: R$ ${formatMoney(p.value)}` : `R$ ${formatMoney(p.value)}`}</title>
          </circle>
        ))}
      </svg>
      {salaryMax !== null && (
        <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-caption text-fg-muted">
          {FIT_LEGEND.map((l) => (
            <li key={l.key} className="flex items-center gap-1.5">
              <svg width="10" height="10" aria-hidden="true">
                <circle cx="5" cy="5" r="5" className={FIT_FILL[l.key]} />
              </svg>
              {l.label}: <span className="tabular-nums text-fg">{counts[l.key]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
