import { Fragment, useCallback, useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid, Legend } from "recharts";
import { API_URL, authHeaders, ehAdminMaster } from "../lib/api";
import Icone from "./Icone";
import { CORES, FONTES, estiloCartaoVidro } from "../theme";
import SeletorCondominio from "./SeletorCondominio";
import Emoji, { limpo } from "./Emoji";

// Gestão de visitas (05/12/2026) — parte de cima do Dashboard de
// Supervisão. Dados de GET /api/visitas/gestao.
// - Controle semanal: todo condomínio ativo precisa de 1 visita concluída
//   por semana (segunda a domingo); sem visita = vermelho, "visita
//   semanal pendente".
// - Metas por supervisor, por dia: Diurno 4, Noturno 6 (Limpeza sem meta).
// - Só contam visitas concluídas. Atualiza sozinho a cada minuto.
// Supervisor logado vê só o próprio desempenho e os condomínios dele.

type Turno = "DIURNO" | "NOTURNO" | "LIMPEZA";
type Periodo = "dia" | "semana" | "mes";

interface DiaMeta { data: string; rotulo: string; feitas: number; atingida: boolean; emAndamento: boolean }
interface Meta {
  turno: Turno;
  meta: number;
  total: number;
  diasTrabalhados: number;
  diasAvaliados: number;
  diasAtingidos: number;
  mediaPorDia: number;
  atingida: boolean;
  soDiaEmAndamento: boolean;
  dias: DiaMeta[];
}
interface Supervisor {
  chave: string;
  nome: string;
  total: number;
  porTurno: Record<Turno, number>;
  metas: Meta[];
  situacao: "ATINGIDA" | "ABAIXO" | "SEM_META";
  // Tempo médio por visita, em minutos (07/12/2026). Pode não vir de um servidor mais antigo.
  tempoMedioMin?: number | null;
  porCondominio?: { condominioId: string; nome: string; visitas: number; tempoMedioMin: number | null }[];
}
interface CondominioSemana {
  condominioId: string;
  nome: string;
  visitas: number;
  visitado: boolean;
  ultima: { rotulo: string; supervisor: string; turno: Turno } | null;
  // Visitas concluídas do condomínio na semana (07/12/2026). Pode não vir
  // de um servidor mais antigo.
  registros?: { dia: string; rotulo: string; hora: string; fim?: string | null; duracaoMin?: number | null; supervisor: string; turno: Turno }[];
}
interface DadosGestao {
  individual: boolean;
  metas: Partial<Record<Turno, number>>;
  periodo: { tipo: Periodo; referencia: string; inicio: string; fim: string; hoje: string; rotulo: string };
  resumo: {
    total: number;
    porTurno: Record<Turno, number>;
    mediaPorDia: number;
    turnoMaior: Turno | null;
    turnoMenor: Turno | null;
    supervisoresNaMeta: number;
    supervisoresAbaixo: number;
  };
  porDia: { data: string; rotulo: string; diaSemana: string; total: number; DIURNO: number; NOTURNO: number; LIMPEZA: number }[];
  porSemana: { inicio: string; rotulo: string; total: number }[];
  supervisores: Supervisor[];
  semVisitas: string[];
  semana: { inicio: string; fim: string; rotulo: string; encerrada: boolean; total: number; visitados: number; pendentes: number; condominios: CondominioSemana[] };
  opcoesSupervisores: { chave: string; nome: string }[];
}

const VERDE = "#22c55e";
const VERDE_SUAVE = "rgba(34,197,94,0.10)";
const VERDE_BORDA = "rgba(34,197,94,0.35)";
const COR_TURNO: Record<Turno, string> = { DIURNO: "#f59e0b", NOTURNO: "#818cf8", LIMPEZA: "#34d399" };
const NOME_TURNO: Record<Turno, string> = { DIURNO: "Diurno", NOTURNO: "Noturno", LIMPEZA: "Limpeza" };

const campo: CSSProperties = {
  height: 36,
  borderRadius: 8,
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  padding: "0 10px",
  fontSize: 13,
  fontFamily: FONTES.corpo,
  colorScheme: "dark",
};

// Igual ao chaveNome do servidor: "João  Silva" = "joao silva".
function chaveNome(nome: string) {
  return (nome ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function moverData(data: string, periodo: Periodo, passo: number) {
  const d = new Date(`${data}T12:00:00Z`);
  if (periodo === "dia") d.setUTCDate(d.getUTCDate() + passo);
  else if (periodo === "semana") d.setUTCDate(d.getUTCDate() + 7 * passo);
  else {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + passo);
  }
  return d.toISOString().slice(0, 10);
}

// 38 → "38 min"; 75 → "1h 15min".
function formatarMinutos(min?: number | null) {
  if (min === null || min === undefined) return "—";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}min`;
}

// Para o Administrador Master (12/2026) cada quadro abre e fecha: metas e
// controle semanal começam abertos; tempos médios e gráficos, fechados.
function Painel({ titulo, children, extra, fechado = false }: { titulo: string; children: ReactNode; extra?: ReactNode; fechado?: boolean }) {
  const master = ehAdminMaster();
  const [aberto, setAberto] = useState(!fechado);
  const mostra = !master || aberto;
  return (
    <div style={{ ...estiloCartaoVidro, padding: "1.2rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, margin: mostra ? "0 0 14px" : 0, flexWrap: "wrap" }}>
        {master ? (
          <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, padding: 0, border: "none", background: "transparent", color: CORES.texto, fontSize: 14, fontWeight: 600, fontFamily: FONTES.corpo, textAlign: "left", cursor: "pointer" }}>
            <Icone nome="seta" tamanho={14} style={{ transform: aberto ? "rotate(90deg)" : "none" }} />
            {titulo}
          </button>
        ) : (
          <p style={{ fontSize: 13, color: CORES.texto, fontWeight: 600, margin: 0, fontFamily: FONTES.corpo }}>{titulo}</p>
        )}
        {mostra && extra}
      </div>
      {mostra && children}
    </div>
  );
}

function Indicador({ rotulo, valor, cor, nota }: { rotulo: string; valor: string | number; cor?: string; nota?: string }) {
  return (
    <div style={{ ...estiloCartaoVidro, padding: "1rem 1.1rem", flex: "1 1 130px", minWidth: 120 }}>
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "0 0 6px", fontFamily: FONTES.corpo }}>{rotulo}</p>
      <p style={{ fontSize: 24, fontWeight: 900, margin: 0, color: cor ?? CORES.texto, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>{valor}</p>
      {nota && <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "4px 0 0", fontFamily: FONTES.corpo }}>{nota}</p>}
    </div>
  );
}

function Selo({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: 11,
        fontWeight: 700,
        padding: "3px 9px",
        borderRadius: 999,
        whiteSpace: "nowrap",
        color: ok ? VERDE : CORES.vermelho,
        background: ok ? VERDE_SUAVE : CORES.vermelhoSuave,
        border: `1px solid ${ok ? VERDE_BORDA : CORES.vermelhoBorda}`,
      }}
    >
      {children}
    </span>
  );
}

// Uma célula de meta: no período "dia" mostra "3/4"; em semana/mês,
// quantos dias trabalhados bateram a meta e a média por dia.
function CelulaMeta({ meta, periodo }: { meta?: Meta; periodo: Periodo }) {
  if (!meta) return <span style={{ color: CORES.textoMuted }}>—</span>;
  if (periodo === "dia") {
    const dia = meta.dias[0];
    return (
      <div>
        <Selo ok={meta.atingida}>
          {meta.total}/{meta.meta} {meta.atingida ? "· meta atingida" : "· meta não atingida"}
        </Selo>
        {dia?.emAndamento && !meta.atingida && <div style={{ fontSize: 10, color: CORES.textoMuted, marginTop: 3 }}>dia em andamento</div>}
      </div>
    );
  }
  return (
    <div>
      <Selo ok={meta.atingida}>
        {meta.diasAtingidos}/{meta.diasAvaliados} dia{meta.diasAvaliados === 1 ? "" : "s"} na meta
      </Selo>
      <div style={{ fontSize: 10, color: CORES.textoMuted, marginTop: 3 }}>
        {meta.total} visitas · média {String(meta.mediaPorDia).replace(".", ",")}/dia (meta {meta.meta})
        {meta.soDiaEmAndamento ? " · dia em andamento" : ""}
      </div>
    </div>
  );
}

export default function GestaoVisitas({ condominios }: { condominios: { id: string; nome: string }[] }) {
  const [periodo, setPeriodo] = useState<Periodo>("dia");
  const [data, setData] = useState(hojeBrasilia());
  const [supervisor, setSupervisor] = useState("");
  const [turno, setTurno] = useState<"" | Turno>("");
  const [condominioId, setCondominioId] = useState("");
  const [dados, setDados] = useState<DadosGestao | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  const carregar = useCallback(
    (silencioso = false) => {
      const params = new URLSearchParams({ periodo, data });
      if (supervisor) params.set("supervisor", supervisor);
      if (turno) params.set("turno", turno);
      if (condominioId) params.set("condominioId", condominioId);
      if (!silencioso) setCarregando(true);
      return fetch(`${API_URL}/api/visitas/gestao?${params.toString()}`, { headers: authHeaders() })
        .then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        })
        .then((d: DadosGestao) => {
          setDados(d);
          setErro("");
        })
        .catch(() => setErro("Não foi possível carregar os indicadores de visitas."))
        .finally(() => setCarregando(false));
    },
    [periodo, data, supervisor, turno, condominioId],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Atualização automática: a cada 1 minuto e ao voltar para a aba.
  useEffect(() => {
    const intervalo = window.setInterval(() => carregar(true), 60_000);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") carregar(true);
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [carregar]);

  const individual = dados?.individual ?? false;
  const turnosComMeta: Turno[] = ["DIURNO", "NOTURNO"];
  // Supervisor escolhido no filtro: mostra só as visitas dele (07/12/2026).
  // Mesma comparação de nome do servidor (sem acento, maiúsculas e espaços extras).
  const doFiltro = (r: { supervisor: string }) => !supervisor || chaveNome(r.supervisor) === supervisor;
  const faltamVisitar = dados ? dados.semana.condominios.filter((c) => !c.visitado) : [];
  const visitadosSemana = dados ? dados.semana.condominios.filter((c) => c.visitado) : [];
  // Supervisor logado (individual) ou supervisor escolhido no filtro: só os condomínios visitados por ele.
  const filtrando = !!supervisor || individual;
  const jaVisitados = filtrando ? visitadosSemana.filter((c) => (c.registros ?? []).some(doFiltro)) : visitadosSemana;
  const visitadosPorOutros = visitadosSemana.length - jaVisitados.length;
  // Condomínios visitados no dia escolhido no filtro (data de referência).
  const diaRef = dados?.periodo.referencia ?? "";
  const visitadosNoDia = dados
    ? dados.semana.condominios
        .map((c) => ({ c, doDia: (c.registros ?? []).filter((r) => r.dia === diaRef && doFiltro(r)) }))
        .filter((x) => x.doDia.length > 0)
    : [];
  const rotuloDiaRef = diaRef ? `${diaRef.slice(8, 10)}/${diaRef.slice(5, 7)}` : "";
  const ehHoje = diaRef === dados?.periodo.hoje;
  const percentualSemana = dados && dados.semana.total ? Math.round((dados.semana.visitados / dados.semana.total) * 100) : 0;
  const comparativo = (dados?.supervisores ?? []).map((s) => ({ nome: s.nome.split(" ").slice(0, 2).join(" "), ...s.porTurno }));
  const tooltipEstilo = { contentStyle: { background: "#1a1a1a", border: `1px solid ${CORES.borda}`, borderRadius: 10, fontSize: 12 }, labelStyle: { color: CORES.texto } };

  return (
    <div>
      {/* Filtros */}
      <div style={{ ...estiloCartaoVidro, padding: "1rem 1.1rem", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", borderRadius: 10, overflow: "hidden", border: `1px solid ${CORES.borda}` }}>
            {(["dia", "semana", "mes"] as Periodo[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriodo(p)}
                style={{
                  padding: "8px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: "none",
                  fontFamily: FONTES.corpo,
                  background: periodo === p ? "rgba(96,165,250,0.18)" : "transparent",
                  color: periodo === p ? CORES.texto : CORES.textoSecundario,
                }}
              >
                {p === "dia" ? "Dia" : p === "semana" ? "Semana" : "Mês"}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button type="button" onClick={() => setData(moverData(data, periodo, -1))} style={{ ...campo, cursor: "pointer", width: 36, padding: 0 }} aria-label="Período anterior">
              ‹
            </button>
            <input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} style={campo} />
            <button type="button" onClick={() => setData(moverData(data, periodo, 1))} style={{ ...campo, cursor: "pointer", width: 36, padding: 0 }} aria-label="Próximo período">
              ›
            </button>
            {data !== hojeBrasilia() && (
              <button type="button" onClick={() => setData(hojeBrasilia())} style={{ ...campo, cursor: "pointer", color: "#60a5fa" }}>
                Hoje
              </button>
            )}
          </div>

          {!individual && (
            <select value={supervisor} onChange={(e) => setSupervisor(e.target.value)} style={campo}>
              <option value="">Todos os supervisores</option>
              {(dados?.opcoesSupervisores ?? []).map((s) => (
                <option key={s.chave} value={s.chave}>
                  {s.nome}
                </option>
              ))}
            </select>
          )}

          <select value={turno} onChange={(e) => setTurno(e.target.value as "" | Turno)} style={campo}>
            <option value="">Todos os turnos</option>
            <option value="DIURNO"><Emoji>☀️ </Emoji>Diurno</option>
            <option value="NOTURNO"><Emoji>🌙 </Emoji>Noturno</option>
            <option value="LIMPEZA"><Emoji>🧹 </Emoji>Limpeza</option>
          </select>
        </div>
        <div style={{ marginTop: 10 }}>
          <SeletorCondominio condominios={condominios} valor={condominioId} onChange={setCondominioId} opcaoTodos="Todos os condomínios" marginBottom={0} />
        </div>
        {dados && (
          <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "10px 0 0", fontFamily: FONTES.corpo }}>
            Período: <strong style={{ color: CORES.textoSecundario }}>{dados.periodo.rotulo}</strong> · só visitas concluídas · metas por dia: Diurno{" "}
            {dados.metas.DIURNO}, Noturno {dados.metas.NOTURNO} · atualiza sozinho a cada minuto
          </p>
        )}
      </div>

      {erro && <p style={{ fontSize: 13, color: CORES.vermelho, margin: "0 0 16px" }}>{erro}</p>}
      {!dados && !erro && <p style={{ fontSize: 13, color: CORES.textoMuted }}>Carregando...</p>}

      {dados && (
        <div style={{ opacity: carregando ? 0.5 : 1, transition: "opacity 0.15s" }}>
          {/* Alerta de condomínios sem visita na semana */}
          {dados.semana.pendentes > 0 ? (
            <div
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
                padding: "12px 16px",
                borderRadius: 14,
                marginBottom: 16,
                background: CORES.vermelhoSuave,
                border: `1px solid ${CORES.vermelhoBorda}`,
                color: CORES.texto,
                fontSize: 13,
                fontFamily: FONTES.corpo,
              }}
            >
              <Emoji icone="alerta" tamanho={18}>⚠️</Emoji>
              <span>
                <strong style={{ color: CORES.vermelho }}>
                  {dados.semana.pendentes} condomínio{dados.semana.pendentes === 1 ? "" : "s"} com visita semanal pendente
                </strong>{" "}
                — semana de {dados.semana.rotulo}
                {dados.semana.encerrada ? " (encerrada sem visita)" : ""}. Veja a lista em "Controle semanal de condomínios".
              </span>
            </div>
          ) : (
            dados.semana.total > 0 && (
              <div style={{ padding: "12px 16px", borderRadius: 14, marginBottom: 16, background: VERDE_SUAVE, border: `1px solid ${VERDE_BORDA}`, color: VERDE, fontSize: 13, fontWeight: 600 }}>
                ✓ Todos os {dados.semana.total} condomínios receberam visita na semana de {dados.semana.rotulo}.
              </div>
            )
          )}

          {/* Indicadores */}
          <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
            <Indicador rotulo="Visitas no período" valor={dados.resumo.total} nota={`média ${String(dados.resumo.mediaPorDia).replace(".", ",")} por dia`} />
            {(["DIURNO", "NOTURNO", "LIMPEZA"] as Turno[]).map((t) => (
              <Indicador
                key={t}
                rotulo={limpo(`${t === "DIURNO" ? "☀️" : t === "NOTURNO" ? "🌙" : "🧹"} ${NOME_TURNO[t]}`)}
                valor={dados.resumo.porTurno[t]}
                cor={COR_TURNO[t]}
                nota={dados.resumo.turnoMaior === t ? "▲ maior volume" : dados.resumo.turnoMenor === t ? "▼ menor volume" : undefined}
              />
            ))}
            {!individual && <Indicador rotulo="Supervisores na meta" valor={dados.resumo.supervisoresNaMeta} cor={VERDE} />}
            {!individual && <Indicador rotulo="Abaixo da meta" valor={dados.resumo.supervisoresAbaixo} cor={dados.resumo.supervisoresAbaixo ? CORES.vermelho : CORES.texto} />}
            <Indicador
              rotulo="Condomínios sem visita (semana)"
              valor={`${dados.semana.pendentes}/${dados.semana.total}`}
              cor={dados.semana.pendentes ? CORES.vermelho : VERDE}
            />
          </div>

          {/* Condomínios visitados no dia escolhido */}
          <div style={{ marginBottom: 16 }}>
            <Painel titulo={limpo(`✅ Condomínios visitados ${ehHoje ? "hoje" : "no dia"} — ${rotuloDiaRef} (${visitadosNoDia.length})`)}>
              {visitadosNoDia.length === 0 ? (
                <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>
                  Nenhuma visita concluída {ehHoje ? "hoje" : "neste dia"} nos condomínios listados.
                </p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8 }}>
                  {visitadosNoDia.map(({ c, doDia }) => (
                    <div
                      key={c.condominioId}
                      style={{ padding: "10px 12px", borderRadius: 12, background: VERDE_SUAVE, border: `1px solid ${VERDE_BORDA}`, fontFamily: FONTES.corpo }}
                    >
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CORES.texto }}>✓ {c.nome}</p>
                      {doDia.map((r, i) => (
                        <p key={i} style={{ margin: "3px 0 0", fontSize: 11, color: VERDE }}>
                          {r.hora}
                          {!individual && r.fim ? `–${r.fim}` : ""}
                          {!individual && r.duracaoMin !== null && r.duracaoMin !== undefined ? ` (${formatarMinutos(r.duracaoMin)})` : ""} · {r.supervisor} ({NOME_TURNO[r.turno]})
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "10px 0 0" }}>
                Use a data no filtro acima para ver outro dia. Plantão noturno: visita da madrugada aparece na noite em que o plantão começou.
              </p>
            </Painel>
          </div>

          {/* Controle semanal: falta visitar x já visitados */}
          <div style={{ marginBottom: 16 }}>
            <Painel titulo={limpo(`📅 Controle semanal de condomínios — ${dados.semana.rotulo}${dados.semana.encerrada ? " (encerrada)" : " (semana vigente)"}`)}>
              <div style={{ margin: "-4px 0 12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: CORES.textoSecundario, fontFamily: FONTES.corpo, marginBottom: 6 }}>
                  <span>
                    <strong style={{ color: VERDE }}>{dados.semana.visitados} visitados</strong> ·{" "}
                    <strong style={{ color: dados.semana.pendentes ? CORES.vermelho : VERDE }}>{dados.semana.pendentes} faltam</strong> · {dados.semana.total} no total
                  </span>
                  <span>{percentualSemana}%</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: CORES.vermelhoSuave, border: `1px solid ${CORES.vermelhoBorda}`, overflow: "hidden" }}>
                  <div style={{ width: `${percentualSemana}%`, height: "100%", background: VERDE }} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: CORES.vermelho, margin: "0 0 8px", fontFamily: FONTES.corpo }}>
                    <Emoji>🔴 </Emoji>Falta visitar ({faltamVisitar.length})
                  </p>
                  {faltamVisitar.length === 0 ? (
                    <p style={{ fontSize: 12, color: VERDE, margin: 0 }}>Nenhum condomínio pendente nesta semana.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {faltamVisitar.map((c) => (
                        <div
                          key={c.condominioId}
                          style={{ padding: "8px 12px", borderRadius: 10, background: CORES.vermelhoSuave, border: `1px solid ${CORES.vermelhoBorda}`, fontFamily: FONTES.corpo }}
                        >
                          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CORES.texto }}>{c.nome}</p>
                          <p style={{ margin: "2px 0 0", fontSize: 11, fontWeight: 700, color: CORES.vermelho }}>
                            <Emoji>⚠ </Emoji>Visita semanal pendente{dados.semana.encerrada ? " — semana encerrada sem visita" : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: VERDE, margin: "0 0 8px", fontFamily: FONTES.corpo }}>
                    <Emoji>🟢 </Emoji>{individual ? "Visitados por mim" : supervisor ? "Visitados por este supervisor" : "Já visitados"} ({jaVisitados.length})
                  </p>
                  {jaVisitados.length === 0 ? (
                    <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>
                      {individual
                        ? "Você ainda não visitou nenhum condomínio nesta semana."
                        : supervisor
                          ? "Este supervisor ainda não visitou nenhum condomínio nesta semana."
                          : "Nenhum condomínio visitado ainda nesta semana."}
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {jaVisitados.map((c) => {
                        const meus = (c.registros ?? []).filter(doFiltro);
                        const diasVisita = [...new Set(meus.map((r) => r.rotulo))];
                        if (filtrando) {
                          return (
                            <div
                              key={c.condominioId}
                              style={{ padding: "8px 12px", borderRadius: 10, background: VERDE_SUAVE, border: `1px solid ${VERDE_BORDA}`, fontFamily: FONTES.corpo }}
                            >
                              <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CORES.texto }}>✓ {c.nome}</p>
                              <p style={{ margin: "2px 0 0", fontSize: 11, color: VERDE }}>
                                {meus.length} visita{meus.length === 1 ? "" : "s"}{individual ? "" : " dele"}
                                {diasVisita.length > 0 ? ` · ${diasVisita.join(", ")}` : ""}
                              </p>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={c.condominioId}
                            style={{ padding: "8px 12px", borderRadius: 10, background: VERDE_SUAVE, border: `1px solid ${VERDE_BORDA}`, fontFamily: FONTES.corpo }}
                          >
                            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: CORES.texto }}>✓ {c.nome}</p>
                            <p style={{ margin: "2px 0 0", fontSize: 11, color: VERDE }}>
                              {c.visitas} visita{c.visitas === 1 ? "" : "s"}
                              {diasVisita.length > 0 ? ` · ${diasVisita.join(", ")}` : ""}
                              {c.ultima ? ` · última: ${c.ultima.supervisor} (${NOME_TURNO[c.ultima.turno]})` : ""}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {filtrando && visitadosPorOutros > 0 && (
                    <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "8px 0 0" }}>
                      {individual
                        ? `Outros ${visitadosPorOutros} condomínio${visitadosPorOutros === 1 ? "" : "s"} seu${visitadosPorOutros === 1 ? "" : "s"} já tiveram visita nesta semana.`
                        : `Outros ${visitadosPorOutros} condomínio${visitadosPorOutros === 1 ? "" : "s"} desta lista já tiveram visita de outro supervisor nesta semana.`}
                    </p>
                  )}
                </div>
              </div>
              <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "12px 0 0" }}>
                Mínimo de 1 visita concluída por semana em cada condomínio ativo (qualquer turno, inclusive Limpeza). A apuração recomeça toda segunda-feira.
              </p>
            </Painel>
          </div>

          {/* Metas por supervisor */}
          <div style={{ marginBottom: 16 }}>
            <Painel titulo={individual ? "Minhas metas" : "Metas por supervisor"}>
              {dados.supervisores.length === 0 ? (
                <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhuma visita concluída no período.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, color: CORES.texto, fontFamily: FONTES.corpo }}>
                    <thead>
                      <tr style={{ color: CORES.textoMuted, textAlign: "left" }}>
                        <th style={{ padding: "6px 8px" }}>Supervisor</th>
                        <th style={{ padding: "6px 8px" }}><Emoji>☀️ </Emoji>Diurno (meta {dados.metas.DIURNO}/dia)</th>
                        <th style={{ padding: "6px 8px" }}><Emoji>🌙 </Emoji>Noturno (meta {dados.metas.NOTURNO}/dia)</th>
                        <th style={{ padding: "6px 8px", textAlign: "center" }}>Total</th>
                        {!individual && <th style={{ padding: "6px 8px", textAlign: "center" }}><Emoji>⏱️ </Emoji>Tempo médio</th>}
                        <th style={{ padding: "6px 8px" }}>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dados.supervisores.map((s) => {
                        const expandido = aberto === s.chave;
                        const temDias = periodo !== "dia" && s.metas.length > 0;
                        return (
                          <Fragment key={s.chave}>
                            <tr
                              onClick={() => temDias && setAberto(expandido ? null : s.chave)}
                              style={{ borderTop: `1px solid ${CORES.borda}`, cursor: temDias ? "pointer" : "default" }}
                            >
                              <td style={{ padding: "10px 8px", fontWeight: 600, whiteSpace: "nowrap" }}>
                                {temDias && <span style={{ color: CORES.textoMuted, marginRight: 6 }}>{expandido ? "▾" : "▸"}</span>}
                                {s.nome}
                              </td>
                              {turnosComMeta.map((t) => (
                                <td key={t} style={{ padding: "10px 8px" }}>
                                  <CelulaMeta meta={s.metas.find((m) => m.turno === t)} periodo={periodo} />
                                </td>
                              ))}
                              <td style={{ padding: "10px 8px", textAlign: "center", fontWeight: 700 }}>
                                {s.total}
                                {s.porTurno.LIMPEZA > 0 && <div style={{ fontSize: 10, color: CORES.textoMuted, fontWeight: 400 }}>{s.porTurno.LIMPEZA} limpeza</div>}
                              </td>
                              {!individual && (
                                <td style={{ padding: "10px 8px", textAlign: "center", fontWeight: 700, whiteSpace: "nowrap" }}>{formatarMinutos(s.tempoMedioMin)}</td>
                              )}
                              <td style={{ padding: "10px 8px" }}>
                                {s.situacao === "SEM_META" ? (
                                  <span style={{ fontSize: 11, color: CORES.textoMuted }}>Sem meta (Limpeza)</span>
                                ) : (
                                  <Selo ok={s.situacao === "ATINGIDA"}>{s.situacao === "ATINGIDA" ? "Cumprindo a meta" : "Abaixo da meta"}</Selo>
                                )}
                              </td>
                            </tr>
                            {expandido && (
                              <tr>
                                <td colSpan={individual ? 5 : 6} style={{ padding: "0 8px 12px" }}>
                                  {s.metas.map((m) => (
                                    <div key={m.turno} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginTop: 6 }}>
                                      <span style={{ fontSize: 11, color: COR_TURNO[m.turno], width: 64 }}>{NOME_TURNO[m.turno]}</span>
                                      {m.dias.map((d) => (
                                        <Selo key={d.data} ok={d.atingida}>
                                          {d.rotulo}: {d.feitas}/{m.meta}
                                          {d.emAndamento && !d.atingida ? " (hoje)" : ""}
                                        </Selo>
                                      ))}
                                    </div>
                                  ))}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {dados.semVisitas.length > 0 && (
                <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "12px 0 0" }}>
                  <strong style={{ color: CORES.vermelho }}>Sem nenhuma visita concluída no período:</strong> {dados.semVisitas.join(", ")}
                  <span style={{ color: CORES.textoMuted }}> (pode ser folga — confira a escala).</span>
                </p>
              )}
              <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "10px 0 0" }}>
                A meta é por dia trabalhado (dias com pelo menos uma visita no turno). Plantão noturno: visitas da madrugada contam para a noite em que o plantão começou.
                {periodo !== "dia" ? " Clique no supervisor para ver dia a dia." : ""}
              </p>
            </Painel>
          </div>

          {/* Tempo médio de cada supervisor em cada condomínio — só Administrador Master (Filipi e Eder) */}
          {!individual && (
            <div style={{ marginBottom: 16 }}>
              <Painel titulo={individual ? limpo("⏱️ Meu tempo médio em cada condomínio") : limpo("⏱️ Tempo médio de cada supervisor no condomínio")} fechado>
                {dados.supervisores.length === 0 ? (
                  <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhuma visita concluída no período.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {dados.supervisores.map((s) => (
                      <div key={s.chave} style={{ borderTop: `1px solid ${CORES.borda}`, paddingTop: 10 }}>
                        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600, color: CORES.texto, fontFamily: FONTES.corpo }}>
                          {s.nome}
                          <span style={{ fontWeight: 400, color: CORES.textoSecundario }}>
                            {" "}
                            · média geral {formatarMinutos(s.tempoMedioMin)} por visita · {s.total} visita{s.total === 1 ? "" : "s"}
                          </span>
                        </p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {(s.porCondominio ?? []).map((c) => (
                            <span
                              key={c.condominioId}
                              style={{
                                fontSize: 11,
                                padding: "4px 10px",
                                borderRadius: 999,
                                background: "rgba(96,165,250,0.10)",
                                border: "1px solid rgba(96,165,250,0.35)",
                                color: CORES.texto,
                                fontFamily: FONTES.corpo,
                              }}
                            >
                              {c.nome}: <strong>{formatarMinutos(c.tempoMedioMin)}</strong>
                              <span style={{ color: CORES.textoMuted }}>
                                {" "}
                                ({c.visitas} visita{c.visitas === 1 ? "" : "s"})
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "10px 0 0" }}>
                  Tempo de cada visita = do início até a conclusão. Média das visitas concluídas no período e nos filtros escolhidos acima.
                </p>
              </Painel>
            </div>
          )}

          {/* Gráficos */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, marginBottom: 16 }}>
            {periodo !== "dia" && (
              <Painel titulo="Visitas por dia" fechado>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={dados.porDia}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis
                      dataKey={periodo === "semana" ? "diaSemana" : "rotulo"}
                      tick={{ fill: CORES.textoMuted, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      interval={periodo === "mes" ? 2 : 0}
                    />
                    <YAxis tick={{ fill: CORES.textoMuted, fontSize: 11 }} axisLine={false} tickLine={false} width={24} allowDecimals={false} />
                    <Tooltip {...tooltipEstilo} labelFormatter={(_, p) => (p?.[0]?.payload ? `${p[0].payload.diaSemana} ${p[0].payload.rotulo}` : "")} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {(["DIURNO", "NOTURNO", "LIMPEZA"] as Turno[]).map((t) => (
                      <Bar key={t} dataKey={t} name={NOME_TURNO[t]} stackId="t" fill={COR_TURNO[t]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </Painel>
            )}

            {!individual && (
              <Painel titulo="Comparativo entre supervisores" fechado>
                {comparativo.length === 0 ? (
                  <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhuma visita concluída no período.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={Math.max(160, comparativo.length * 34 + 40)}>
                    <BarChart data={comparativo} layout="vertical" margin={{ left: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" horizontal={false} />
                      <XAxis type="number" tick={{ fill: CORES.textoMuted, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <YAxis type="category" dataKey="nome" tick={{ fill: CORES.textoSecundario, fontSize: 11 }} axisLine={false} tickLine={false} width={110} />
                      <Tooltip {...tooltipEstilo} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      {(["DIURNO", "NOTURNO", "LIMPEZA"] as Turno[]).map((t) => (
                        <Bar key={t} dataKey={t} name={NOME_TURNO[t]} stackId="s" fill={COR_TURNO[t]} />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Painel>
            )}

            {periodo === "mes" && (
              <Painel titulo="Visitas por semana (segunda a domingo)" fechado>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {dados.porSemana.map((s) => (
                    <div key={s.inicio} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: CORES.textoSecundario, borderTop: `1px solid ${CORES.borda}`, paddingTop: 8 }}>
                      <span>{s.rotulo}</span>
                      <strong style={{ color: CORES.texto }}>{s.total}</strong>
                    </div>
                  ))}
                </div>
              </Painel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
