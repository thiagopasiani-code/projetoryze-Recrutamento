import { Document, Page, View, Text, Image, Svg, Defs, LinearGradient, Stop, Rect, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { formatMoney } from "./compensation";
import type { ReportContent } from "./report";

/**
 * PDF do relatório de finalistas no padrão Ryze (fechado com o Thiago em
 * set/2026, ver artifact "Padrão de Relatórios Ryze"):
 * - A4 com 25mm de margem em TODA página física. Aqui a margem é o
 *   `padding` do <Page>, que o react-pdf repete em cada página gerada pela
 *   quebra automática (diferente de um padding de <div> em HTML).
 * - Laranja só em 3 lugares: borda do cabeçalho, círculo de seção e barra
 *   de pretensão. Colocação do candidato em badge escuro.
 * - Escala de espaço de 8px (convertida para pt: 1px CSS = 0,75pt).
 * - Helvetica (fonte embutida do PDF), corpo ~10,3px.
 */

const MM = 72 / 25.4;
const MARGIN = 25 * MM;
const A4_HEIGHT = 297 * MM;
const px = (v: number) => v * 0.75;

const ACCENT = "#E85300";
const ACCENT_2 = "#FF9A2E";
const INK = "#2B2B2B";
const TEXT = "#3A3A3A";
const MUTED = "#8A8A8A";
const NEUTRAL_BG = "#FAFAFA";
const SUCCESS_BG = "#F1FAF3";
const SUCCESS = "#227A3B";

const FOOTER_LEFT = "Ryze Consultoria em Recursos Humanos · CNPJ 59.031.010/0001-37";

const s = StyleSheet.create({
  page: {
    paddingTop: MARGIN,
    paddingLeft: MARGIN,
    paddingRight: MARGIN,
    paddingBottom: MARGIN + px(24),
    fontFamily: "Helvetica",
    fontSize: px(10.3),
    lineHeight: 1.55,
    color: TEXT,
  },
  footer: {
    position: "absolute",
    left: MARGIN,
    right: MARGIN,
    // `top` e não `bottom`: com `bottom` o react-pdf posiciona errado o
    // elemento fixo em páginas que nascem da quebra automática.
    top: A4_HEIGHT - MARGIN - px(10),
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: px(8),
    color: MUTED,
  },
  header: { marginBottom: px(32) },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  logo: { height: px(28), objectFit: "contain" },
  kicker: { fontSize: px(8.5), color: MUTED, textTransform: "uppercase", letterSpacing: 0.5, fontFamily: "Helvetica-Bold" },
  docTitle: { fontSize: px(17), fontFamily: "Helvetica-Bold", color: INK, marginTop: px(16) },
  docSub: { fontSize: px(11), color: TEXT, marginTop: px(4) },
  section: { paddingBottom: px(64) },
  sectionLast: { marginBottom: 0 },
  sectionHead: { flexDirection: "row", alignItems: "center", marginBottom: px(32) },
  sectionNum: { width: px(20), height: px(20), marginRight: px(10) },
  sectionTitle: { fontSize: px(12), fontFamily: "Helvetica-Bold", color: INK },
  label: { fontSize: px(8.5), fontFamily: "Helvetica-Bold", color: "#9A9A9A", textTransform: "uppercase", letterSpacing: 0.5 },
  jobRow: { flexDirection: "row", paddingVertical: px(6), borderBottomWidth: 0.5, borderBottomColor: "#EEEEEE" },
  jobLabel: { width: "32%" },
  jobValue: { width: "68%", color: TEXT },
  box: { backgroundColor: NEUTRAL_BG, borderWidth: 0.75, borderColor: "#ECECEC", borderRadius: 4, padding: px(12) },
  // Sem borda/raio no contêiner: o react-pdf não quebra entre páginas uma
  // View com borda arredondada e empurra a seção inteira para a página seguinte.
  table: { marginTop: px(24), borderBottomWidth: 0.75, borderBottomColor: "#E6E6E6" },
  th: { flexDirection: "row", backgroundColor: INK, paddingVertical: px(6), paddingHorizontal: px(8) },
  thText: { color: "#FFFFFF", fontSize: px(8.5), fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.5 },
  tr: { flexDirection: "row", paddingVertical: px(6), paddingHorizontal: px(8), borderTopWidth: 0.5, borderTopColor: "#EEEEEE" },
  td: { fontSize: px(10), lineHeight: 1.35, color: TEXT, paddingRight: px(6) },
  note: { marginTop: px(48) },
  paragraph: { marginTop: px(16) },
  candidate: { paddingTop: px(64), marginTop: px(64), borderTopWidth: 0.75, borderTopColor: "#E6E6E6" },
  candidateFirst: {},
  rankRow: { flexDirection: "row", alignItems: "center" },
  rank: {
    backgroundColor: INK,
    borderRadius: px(11),
    minWidth: px(30),
    height: px(22),
    paddingHorizontal: px(8),
    marginRight: px(10),
    justifyContent: "center",
    alignItems: "center",
  },
  rankText: { color: ACCENT_2, fontFamily: "Helvetica-Bold", fontSize: px(10), lineHeight: 1 },
  candName: { fontSize: px(12.5), fontFamily: "Helvetica-Bold", color: INK },
  candSub: { color: MUTED, marginTop: px(4) },
  salary: { marginTop: px(16), alignSelf: "flex-start", position: "relative" },
  salaryText: {
    color: "#FFFFFF",
    fontFamily: "Helvetica-Bold",
    fontSize: px(10),
    paddingVertical: px(6),
    paddingHorizontal: px(12),
  },
  strengths: { marginTop: px(24), backgroundColor: SUCCESS_BG, borderWidth: 0.75, borderColor: "#DCF0E0", borderRadius: 4, padding: px(12) },
  strengthsLabel: { color: SUCCESS },
  bulletRow: { flexDirection: "row", marginTop: px(8) },
  bullet: { width: px(10) },
  coverWrap: { flexGrow: 1, justifyContent: "center" },
  coverTitle: { fontSize: px(28), fontFamily: "Helvetica-Bold", color: INK, marginTop: px(24) },
  coverItem: { flexDirection: "row", alignItems: "center", marginTop: px(16) },
});

function GradientBar({ width, height, radius = 0 }: { width: number; height: number; radius?: number }) {
  return (
    <Svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }}>
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={ACCENT_2} />
          <Stop offset="1" stopColor={ACCENT} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} rx={radius} ry={radius} fill="url(#g)" />
    </Svg>
  );
}

function SectionHead({ n, title }: { n: number; title: string }) {
  const d = px(20);
  return (
    <View style={s.sectionHead}>
      <View style={s.sectionNum}>
        <Svg width={d} height={d}>
          <Defs>
            <LinearGradient id={`n${n}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={ACCENT_2} />
              <Stop offset="1" stopColor={ACCENT} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={d} height={d} rx={d / 2} ry={d / 2} fill={`url(#n${n})`} />
        </Svg>
        <Text
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: d,
            height: d,
            textAlign: "center",
            color: "#FFFFFF",
            fontFamily: "Helvetica-Bold",
            fontSize: px(10),
            lineHeight: 1,
            paddingTop: px(5),
          }}
        >
          {n}
        </Text>
      </View>
      <Text style={s.sectionTitle}>{title}</Text>
    </View>
  );
}

function Footer() {
  return (
    <View style={s.footer} fixed>
      <Text>{FOOTER_LEFT}</Text>
      <Text render={({ pageNumber }) => `Documento confidencial · ${pageNumber}`} />
    </View>
  );
}

function Header({ logo, title, sub }: { logo: Buffer | null; title: string; sub: string }) {
  const contentWidth = 210 * MM - 2 * MARGIN;
  return (
    <View style={s.header}>
      <View style={s.headerRow}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf não tem alt */}
        {logo ? <Image src={logo} style={s.logo} /> : <Text style={s.candName}>Ryze</Text>}
        <Text style={s.kicker}>Consultoria em Recrutamento e Seleção</Text>
      </View>
      <Text style={s.docTitle}>{title}</Text>
      {sub ? <Text style={s.docSub}>{sub}</Text> : null}
      <View style={{ marginTop: px(16), height: 2.5, position: "relative" }}>
        <GradientBar width={contentWidth} height={2.5} />
      </View>
    </View>
  );
}

function RankBadge({ n }: { n: number }) {
  return (
    <View style={s.rank}>
      <Text style={s.rankText}>{n}º</Text>
    </View>
  );
}

function money(v: number | null): string {
  return v !== null ? `R$ ${formatMoney(v)}` : "A confirmar";
}

function ReportDocument({ content, logo }: { content: ReportContent; logo: Buffer | null }) {
  const v = content.vaga;
  const jobRows: [string, string][] = (
    [
      ["Cliente", v.cliente],
      ["Cidade", v.cidade],
      ["Modelo de trabalho", v.modelo],
      ["Regime", v.regime],
      ["Faixa salarial", v.faixa],
      ["Benefícios", v.beneficios],
    ] as [string, string][]
  ).filter(([, value]) => value.trim());
  const sub = [v.titulo, v.cliente].filter(Boolean).join(" · ");
  // Larguras em pt (não % nem flex): com texto de várias linhas dentro de uma
  // linha flex, o react-pdf calcula mal a altura e joga a seção inteira para
  // a página seguinte.
  const tableWidth = 210 * MM - 2 * MARGIN - px(16);
  const cols = [7, 25, 20, 18, 14, 16].map((p) => (tableWidth * p) / 100);

  return (
    <Document title={`Relatório de Candidatos — ${v.titulo}`} author="Ryze Consultoria">
      <Page size="A4" style={s.page}>
        <Footer />
        <Header logo={logo} title="Relatório de Candidatos" sub={sub} />

        <View style={s.section}>
          <SectionHead n={1} title="Dados da vaga" />
          <View style={s.jobRow}>
            <Text style={[s.label, s.jobLabel]}>Vaga</Text>
            <Text style={s.jobValue}>{v.titulo}</Text>
          </View>
          {jobRows.map(([label, value]) => (
            <View key={label} style={s.jobRow} wrap={false}>
              <Text style={[s.label, s.jobLabel]}>{label}</Text>
              <Text style={s.jobValue}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={s.section}>
          <SectionHead n={2} title="Resumo dos candidatos" />
          {content.contexto ? (
            <View style={s.box}>
              <Text>{content.contexto}</Text>
            </View>
          ) : null}
          <View style={s.table} wrap={false}>
            <View style={s.th} wrap={false}>
              {["#", "Candidato", "Formação", "Experiência", "Pretensão", "Disponibilidade"].map((h, i) => (
                <Text key={h} style={[s.thText, { width: cols[i] }]}>
                  {h}
                </Text>
              ))}
            </View>
            {content.candidatos.map((c, i) => (
              <View key={c.applicationId || i} style={s.tr}>
                <View style={{ width: cols[0] }}><Text style={[s.td, { fontFamily: "Helvetica-Bold"  }]}>{i + 1}º</Text></View>
                <View style={{ width: cols[1] }}><Text style={[s.td, { fontFamily: "Helvetica-Bold", color: INK  }]}>{c.nome}</Text></View>
                <View style={{ width: cols[2] }}><Text style={[s.td]}>{c.formacao || "—"}</Text></View>
                <View style={{ width: cols[3] }}><Text style={[s.td]}>{c.experiencia || "—"}</Text></View>
                <View style={{ width: cols[4] }}><Text style={[s.td]}>{money(c.pretensao)}</Text></View>
                <View style={{ width: cols[5] }}><Text style={[s.td]}>{c.disponibilidade || "—"}</Text></View>
              </View>
            ))}
          </View>
          {content.notaComparativa ? (
            <View style={s.note}>
              <Text style={s.label}>Nota comparativa</Text>
              <Text style={s.paragraph}>{content.notaComparativa}</Text>
            </View>
          ) : null}
        </View>

        <View style={s.sectionLast}>
          <SectionHead n={3} title="Análise individual" />
          {content.candidatos.map((c, i) => (
            <View key={c.applicationId || i} style={i === 0 ? s.candidateFirst : s.candidate}>
              <View wrap={false} minPresenceAhead={px(120)}>
                <View style={s.rankRow}>
                  <RankBadge n={i + 1} />
                  <Text style={s.candName}>{c.nome}</Text>
                </View>
                {c.subtitulo ? <Text style={s.candSub}>{c.subtitulo}</Text> : null}
                <View style={s.salary}>
                  <SalaryBar text={`Pretensão salarial: ${money(c.pretensao)}`} />
                </View>
              </View>
              {c.perfil ? (
                <View style={{ marginTop: px(24) }}>
                  <Text style={s.label}>Perfil</Text>
                  <Text style={s.paragraph}>{c.perfil}</Text>
                </View>
              ) : null}
              {c.aderencia ? (
                <View style={{ marginTop: px(24) }}>
                  <Text style={s.label}>Aderência à vaga</Text>
                  <Text style={s.paragraph}>{c.aderencia}</Text>
                </View>
              ) : null}
              {c.pontosFortes.length > 0 ? (
                <View style={s.strengths} wrap={false}>
                  <Text style={[s.label, s.strengthsLabel]}>Pontos fortes em relação à vaga</Text>
                  {c.pontosFortes.map((p, j) => (
                    <View key={j} style={s.bulletRow}>
                      <Text style={s.bullet}>•</Text>
                      <Text style={{ flex: 1 }}>{p}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </Page>

      <Page size="A4" style={s.page}>
        <Footer />
        <Header logo={logo} title="Currículos" sub={sub} />
        <View>
          <Text>Currículos originais, como enviados pelos candidatos, na ordem de classificação:</Text>
          {content.candidatos.map((c, i) => (
            <View key={c.applicationId || i} style={s.coverItem}>
              <RankBadge n={i + 1} />
              <Text style={s.candName}>{c.nome}</Text>
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
}

/** Barra de pretensão: gradiente laranja atrás do texto, largura pelo texto. */
function SalaryBar({ text }: { text: string }) {
  // Helvetica-Bold tem ~0,56 em de largura média; folga para não cortar.
  const width = text.length * px(10) * 0.5 + px(24) + 4;
  const height = px(10) * 1.55 + px(12);
  return (
    <View style={{ width, height, position: "relative" }}>
      <GradientBar width={width} height={height} radius={px(6)} />
      <Text style={[s.salaryText, { position: "absolute", top: 0, left: 0 }]}>{text}</Text>
    </View>
  );
}

export async function renderReportPdf(content: ReportContent, logo: Buffer | null): Promise<Buffer> {
  return renderToBuffer(<ReportDocument content={content} logo={logo} />);
}
