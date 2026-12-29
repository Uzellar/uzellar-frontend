import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid, Legend } from "recharts";
import NavAdmin from "../components/NavAdmin";
import SeletorCondominio from "../components/SeletorCondominio";
import { CORES, FONTES, estiloBotaoSecundario, estiloCartaoVidro, estiloBotaoAcao, STATUS } from "../theme";
import { authHeaders, ehAdminMaster } from "../lib/api";
import {
  BASE_LAVACAO,
  COR_SITUACAO,
  DIAS_CURTOS,
  ErroLavacao,
  MESES,
  NOME_SITUACAO,
  apiLavacao,
  dataBr,
  diaSemanaPeriodo,
  diasDoPeriodo,
  periodoBr,
  diaSemana,
  hojeBrasilia,
  json,
  type DashboardLavacao,
  type HistoricoLavacao,
  type Programacao,
  type SituacaoLavacao,
} from "../lib/lavacao";
import Emoji, { limpo } from "../components/Emoji";
import { destaque } from "../lib/destaque";

// LAVAÇÃO (12/2026) — planejamento das lavações dos condomínios.
// Monica (e o Admin Master) cadastram programações, acompanham no
// calendário mensal/anual, marcam como realizada, editam ou cancelam
// (com motivo) e emitem o cronograma anual em PDF para o cliente.
// O PDF do cliente não mostra maquinários nem observações internas.

type Aba = "calendario" | "programacoes" | "dashboard";
type VisaoCalendario = "mensal" | "anual";
interface Condominio {
  id: string;
  nome: string;
}

const campo: CSSProperties = {
  height: 38,
  borderRadius: 8,
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  padding: "0 10px",
  fontSize: 13,
  fontFamily: FONTES.corpo,
  colorScheme: "dark",
  boxSizing: "border-box",
  width: "100%",
};
const rotulo: CSSProperties = { fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px", display: "block", fontFamily: FONTES.corpo };

function SeloSituacao({ situacao }: { situacao: SituacaoLavacao }) {
  const c = COR_SITUACAO[situacao];
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        padding: "3px 9px",
        borderRadius: 999,
        whiteSpace: "nowrap",
        color: c.cor,
        background: c.fundo,
        border: `1px solid ${c.borda}`,
      }}
    >
      {NOME_SITUACAO[situacao]}
    </span>
  );
}

function Painel({ titulo, children, extra }: { titulo: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <div style={{ ...estiloCartaoVidro, padding: "1.2rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <p style={{ fontSize: 13, color: CORES.texto, fontWeight: 600, margin: 0, fontFamily: FONTES.corpo }}>{titulo}</p>
        {extra}
      </div>
      {children}
    </div>
  );
}

function Indicador({ rotulo: r, valor, cor, nota }: { rotulo: string; valor: string | number; cor?: string; nota?: string }) {
  return (
    <div style={{ ...estiloCartaoVidro, padding: "1rem 1.1rem", flex: "1 1 140px", minWidth: 130 }}>
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "0 0 6px", fontFamily: FONTES.corpo }}>{r}</p>
      <p style={{ fontSize: 24, fontWeight: 900, margin: 0, color: cor ?? CORES.texto, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>{valor}</p>
      {nota && <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "4px 0 0", fontFamily: FONTES.corpo }}>{nota}</p>}
    </div>
  );
}

function Janela({ titulo, aoFechar, children, largura = 620 }: { titulo: string; aoFechar: () => void; children: ReactNode; largura?: number }) {
  return (
    <div
      onClick={aoFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 12px", overflowY: "auto" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ ...estiloCartaoVidro, background: CORES.superficie, width: "100%", maxWidth: largura, padding: "1.4rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12 }}>
          <p style={{ fontSize: 18, fontWeight: 800, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo }}>{titulo}</p>
          <button type="button" onClick={aoFechar} style={{ background: "none", border: "none", color: CORES.textoSecundario, fontSize: 20, cursor: "pointer" }} aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Lista de opções marcáveis (várias ao mesmo tempo) + campo para digitar
// um item que não está na lista.
function EscolhaMultipla({
  opcoes,
  valor,
  onChange,
  placeholderOutro,
}: {
  opcoes: string[];
  valor: string[];
  onChange: (v: string[]) => void;
  placeholderOutro: string;
}) {
  const [outro, setOutro] = useState("");
  const todas = useMemo(() => {
    const chaves = new Set(opcoes.map((o) => o.toLowerCase()));
    return [...opcoes, ...valor.filter((v) => !chaves.has(v.toLowerCase()))];
  }, [opcoes, valor]);
  const marcado = (o: string) => valor.some((v) => v.toLowerCase() === o.toLowerCase());
  const alternar = (o: string) => onChange(marcado(o) ? valor.filter((v) => v.toLowerCase() !== o.toLowerCase()) : [...valor, o]);
  const adicionar = () => {
    const texto = outro.trim().replace(/\s+/g, " ");
    if (!texto) return;
    if (!marcado(texto)) onChange([...valor, texto]);
    setOutro("");
  };
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        {todas.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => alternar(o)}
            style={{
              fontSize: 12,
              padding: "6px 12px",
              borderRadius: 8,
              cursor: "pointer",
              fontFamily: FONTES.corpo,
              border: marcado(o) ? "1px solid transparent" : `1px solid ${CORES.borda}`,
              background: marcado(o) ? destaque().forte : "transparent",
              color: marcado(o) ? "#fff" : CORES.textoSecundario,
            }}
          >
            {marcado(o) ? "✓ " : ""}
            {o}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <input
          value={outro}
          onChange={(e) => setOutro(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              adicionar();
            }
          }}
          placeholder={placeholderOutro}
          maxLength={80}
          style={campo}
        />
        <button type="button" onClick={adicionar} style={{ ...estiloBotaoSecundario, padding: "0 14px", fontSize: 13, whiteSpace: "nowrap" }}>
          + Adicionar
        </button>
      </div>
    </div>
  );
}

// ---------------- Formulário (nova / editar) ----------------

function JanelaProgramacao({
  condominios,
  opcoes,
  inicial,
  dataInicial,
  condominioInicial,
  aoFechar,
  aoSalvar,
}: {
  condominios: Condominio[];
  opcoes: { locais: string[]; maquinarios: string[] };
  inicial: Programacao | null;
  dataInicial?: string;
  condominioInicial?: string;
  aoFechar: () => void;
  aoSalvar: (p: Programacao) => void;
}) {
  const [condominioId, setCondominioId] = useState(inicial?.condominioId ?? condominioInicial ?? "");
  const [data, setData] = useState(inicial?.data ?? dataInicial ?? "");
  // Período: "até" opcional (vazio = só um dia).
  const [dataFim, setDataFim] = useState(inicial && inicial.dataFim > inicial.data ? inicial.dataFim : "");
  const [funcionarios, setFuncionarios] = useState(inicial ? String(inicial.quantidadeFuncionarios) : "");
  const [locais, setLocais] = useState<string[]>(inicial?.locais ?? []);
  const [maquinarios, setMaquinarios] = useState<string[]>(inicial?.maquinarios ?? []);
  const [observacoes, setObservacoes] = useState(inicial?.observacoes ?? "");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);

  const qtd = Number(funcionarios);
  const faltando = [
    !condominioId && "condomínio",
    !data && "data",
    !!dataFim && !!data && dataFim < data && "data final (não pode ser antes do início)",
    !(Number.isInteger(qtd) && qtd >= 1) && "quantidade de funcionários",
    locais.length === 0 && "o que será lavado",
  ].filter(Boolean) as string[];

  const salvar = async (confirmarDuplicada = false) => {
    if (faltando.length) {
      setErro(`Preencha: ${faltando.join(", ")}.`);
      return;
    }
    setSalvando(true);
    setErro("");
    const corpo = {
      condominioId,
      data,
      dataFim: dataFim && dataFim !== data ? dataFim : "",
      quantidadeFuncionarios: qtd,
      locais,
      maquinarios,
      observacoes: observacoes.trim(),
      ...(confirmarDuplicada ? { confirmarDuplicada: true } : {}),
    };
    try {
      const salva = inicial
        ? await apiLavacao<Programacao>(`/programacoes/${inicial.id}`, json("PATCH", corpo))
        : await apiLavacao<Programacao>("/programacoes", json("POST", corpo));
      aoSalvar(salva);
    } catch (e) {
      if (e instanceof ErroLavacao && e.codigo === "DATA_DUPLICADA") setAviso(e.message);
      else setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={inicial ? "Editar programação" : "Nova programação de lavação"} aoFechar={aoFechar}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <span style={rotulo}>Condomínio *</span>
          <SeletorCondominio condominios={condominios} valor={condominioId || null} onChange={setCondominioId} marginBottom={0} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <label>
            <span style={rotulo}>Data da lavação (de) *</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} style={campo} />
          </label>
          <label>
            <span style={rotulo}>Até (opcional)</span>
            <input type="date" value={dataFim} min={data || undefined} onChange={(e) => setDataFim(e.target.value)} style={campo} />
            <span style={{ fontSize: 11, color: CORES.textoMuted }}>Deixe vazio se a lavação for de um dia só.</span>
          </label>
          <label>
            <span style={rotulo}>Quantidade de funcionários *</span>
            <input type="number" min={1} max={500} inputMode="numeric" value={funcionarios} onChange={(e) => setFuncionarios(e.target.value)} style={campo} />
          </label>
        </div>
        <div>
          <span style={rotulo}>O que será lavado * (pode marcar mais de um)</span>
          <EscolhaMultipla opcoes={opcoes.locais} valor={locais} onChange={setLocais} placeholderOutro="Outro local ou serviço (ex.: Muros, Piscina)" />
        </div>
        <div>
          <span style={rotulo}>Maquinários utilizados</span>
          <EscolhaMultipla opcoes={opcoes.maquinarios} valor={maquinarios} onChange={setMaquinarios} placeholderOutro="Outro equipamento" />
          <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "6px 0 0" }}>Uso interno — não aparece no cronograma do cliente.</p>
        </div>
        <label>
          <span style={rotulo}>Observações internas (opcional)</span>
          <textarea
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
            maxLength={1000}
            rows={3}
            style={{ ...campo, height: "auto", padding: "8px 10px", resize: "vertical" }}
            placeholder="Planejamento interno: horário, materiais, contato no condomínio..."
          />
          <span style={{ fontSize: 11, color: CORES.textoMuted }}>Não aparece no cronograma do cliente.</span>
        </label>

        {aviso && (
          <div style={{ padding: "12px 14px", borderRadius: 12, background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.35)" }}>
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "#fbbf24", fontWeight: 600 }}><Emoji>⚠️ </Emoji>{aviso}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={() => salvar(true)} disabled={salvando} style={{ ...estiloBotaoAcao, padding: "8px 16px", fontSize: 13 }}>
                Salvar mesmo assim
              </button>
              <button type="button" onClick={() => setAviso("")} style={{ ...estiloBotaoSecundario, padding: "8px 16px", fontSize: 13 }}>
                Trocar a data
              </button>
            </div>
          </div>
        )}
        {erro && <p style={{ margin: 0, fontSize: 13, color: CORES.vermelho }}>{erro}</p>}

        {!aviso && (
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, padding: "10px 18px", fontSize: 13 }}>
              Cancelar
            </button>
            <button type="button" onClick={() => salvar(false)} disabled={salvando} style={{ ...estiloBotaoAcao, padding: "10px 20px", fontSize: 13, opacity: faltando.length ? 0.55 : 1 }}>
              {salvando ? "Salvando..." : inicial ? "Salvar alterações" : "Salvar programação"}
            </button>
          </div>
        )}
      </div>
    </Janela>
  );
}

// ---------------- Detalhes + ações + histórico ----------------

function JanelaDetalhe({ id, aoFechar, aoEditar, aoMudar }: { id: string; aoFechar: () => void; aoEditar: (p: Programacao) => void; aoMudar: () => void }) {
  const [dados, setDados] = useState<(Programacao & { historico: HistoricoLavacao[] }) | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");

  const carregar = useCallback(() => {
    apiLavacao<Programacao & { historico: HistoricoLavacao[] }>(`/programacoes/${id}`)
      .then(setDados)
      .catch((e) => setErro(e.message));
  }, [id]);
  useEffect(() => carregar(), [carregar]);

  const acao = async (caminho: string, corpo?: unknown) => {
    setOcupado(true);
    setErro("");
    try {
      await apiLavacao(`/programacoes/${id}/${caminho}`, json("POST", corpo ?? {}));
      setCancelando(false);
      setMotivo("");
      carregar();
      aoMudar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const linha = (r: string, v: ReactNode) => (
    <div style={{ display: "flex", gap: 12, padding: "8px 0", borderTop: `1px solid ${CORES.borda}`, fontSize: 13 }}>
      <span style={{ width: 150, flexShrink: 0, color: CORES.textoMuted }}>{r}</span>
      <span style={{ color: CORES.texto }}>{v}</span>
    </div>
  );
  const botao = (texto: string, onClick: () => void, primario = false) => (
    <button type="button" onClick={onClick} disabled={ocupado} style={{ ...(primario ? estiloBotaoAcao : estiloBotaoSecundario), padding: "8px 14px", fontSize: 13 }}>
      {texto}
    </button>
  );

  return (
    <Janela titulo="Programação de lavação" aoFechar={aoFechar}>
      {!dados ? (
        <p style={{ fontSize: 13, color: erro ? CORES.vermelho : CORES.textoMuted }}>{erro || "Carregando..."}</p>
      ) : (
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" }}>
            <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: CORES.texto }}>{dados.condominioNome}</p>
            <SeloSituacao situacao={dados.situacao} />
          </div>
          <p style={{ margin: "0 0 12px", fontSize: 13, color: CORES.textoSecundario }}>
            {dados.dataFim > dados.data ? `De ${diaSemana(dados.data)}, ${dataBr(dados.data)} até ${diaSemana(dados.dataFim)}, ${dataBr(dados.dataFim)}` : `${diaSemana(dados.data)}, ${dataBr(dados.data)}`}
          </p>
          {linha("Funcionários", dados.quantidadeFuncionarios)}
          {linha("O que será lavado", dados.locais.join(", "))}
          {linha("Maquinários", dados.maquinarios.length ? dados.maquinarios.join(", ") : "—")}
          {dados.observacoes && linha("Observações internas", dados.observacoes)}
          {dados.status === "REALIZADA" && linha("Realizada", `${dados.realizadaPorNome ?? ""} · ${new Date(dados.realizadaEm!).toLocaleString("pt-BR")}`)}
          {dados.status === "CANCELADA" && linha("Cancelada", `${dados.motivoCancelamento ?? ""} (${dados.canceladaPorNome ?? ""})`)}

          {erro && <p style={{ fontSize: 13, color: CORES.vermelho, margin: "10px 0 0" }}>{erro}</p>}

          {cancelando ? (
            <div style={{ marginTop: 14 }}>
              <span style={rotulo}>Motivo do cancelamento *</span>
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} style={campo} placeholder="Ex.: pedido do síndico, chuva, remarcada" />
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                {botao("Confirmar cancelamento", () => motivo.trim() && acao("cancelar", { motivo: motivo.trim() }), true)}
                {botao("Voltar", () => setCancelando(false))}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              {dados.status !== "CANCELADA" && botao(limpo("✏️ Editar"), () => aoEditar(dados))}
              {dados.status === "PROGRAMADA" && dados.data <= hojeBrasilia() && botao("✓ Marcar como realizada", () => acao("realizada"), true)}
              {dados.status === "PROGRAMADA" && botao("Cancelar programação", () => setCancelando(true))}
              {dados.status !== "PROGRAMADA" && botao(dados.status === "CANCELADA" ? "Reativar" : "Desfazer realizada", () => acao("reativar"))}
            </div>
          )}

          <p style={{ fontSize: 13, fontWeight: 600, color: CORES.texto, margin: "20px 0 8px" }}>Histórico</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {dados.historico.map((h, i) => (
              <div key={i} style={{ fontSize: 12, color: CORES.textoSecundario, borderLeft: `2px solid ${CORES.borda}`, paddingLeft: 10 }}>
                <span style={{ color: CORES.texto, fontWeight: 600 }}>{h.acao.charAt(0) + h.acao.slice(1).toLowerCase()}</span> · {new Date(h.criadoEm).toLocaleString("pt-BR")} ·{" "}
                {h.usuarioNome ?? "—"}
                <div style={{ color: CORES.textoMuted, marginTop: 2 }}>{h.descricao}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Janela>
  );
}

// ---------------- Calendário ----------------

function CalendarioMensal({
  ano,
  mes,
  programacoes,
  aoAbrir,
  aoNovo,
}: {
  ano: number;
  mes: number; // 0-11
  programacoes: Programacao[];
  aoAbrir: (p: Programacao) => void;
  aoNovo: (data: string) => void;
}) {
  const hoje = hojeBrasilia();
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const diasNoMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const vazios = primeiro.getUTCDay();
  const porDia = new Map<string, Programacao[]>();
  for (const p of programacoes) for (const d of diasDoPeriodo(p)) porDia.set(d, [...(porDia.get(d) ?? []), p]);
  const celulas: (string | null)[] = [...Array(vazios).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => `${ano}-${String(mes + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`)];
  while (celulas.length % 7) celulas.push(null);

  return (
    <div style={{ overflowX: "auto" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(92px, 1fr))", gap: 4, minWidth: 660 }}>
        {DIAS_CURTOS.map((d) => (
          <div key={d} style={{ fontSize: 11, color: CORES.textoMuted, textAlign: "center", padding: "4px 0", fontFamily: FONTES.corpo }}>
            {d}
          </div>
        ))}
        {celulas.map((d, i) => {
          if (!d) return <div key={i} />;
          const itens = porDia.get(d) ?? [];
          const ehHoje = d === hoje;
          return (
            <div
              key={d}
              onClick={() => aoNovo(d)}
              title="Clique para programar neste dia"
              style={{
                minHeight: 86,
                borderRadius: 10,
                padding: 6,
                cursor: "pointer",
                background: itens.length ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.015)",
                border: `1px solid ${ehHoje ? (ehAdminMaster() ? destaque().borda : "rgba(255,59,59,0.6)") : CORES.borda}`,
              }}
            >
              <div style={{ fontSize: 12, fontWeight: ehHoje ? 800 : 600, color: ehHoje ? (ehAdminMaster() ? STATUS.acaoClaro : CORES.vermelho) : CORES.textoSecundario, marginBottom: 4 }}>{Number(d.slice(8))}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                {itens.map((p) => {
                  const c = COR_SITUACAO[p.situacao];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        aoAbrir(p);
                      }}
                      title={`${p.condominioNome} — ${periodoBr(p)} — ${p.locais.join(", ")} (${NOME_SITUACAO[p.situacao]})`}
                      style={{
                        textAlign: "left",
                        fontSize: 10.5,
                        lineHeight: 1.25,
                        padding: "3px 5px",
                        borderRadius: 6,
                        cursor: "pointer",
                        color: c.cor,
                        background: c.fundo,
                        border: `1px solid ${c.borda}`,
                        textDecoration: p.situacao === "CANCELADA" ? "line-through" : "none",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontFamily: FONTES.corpo,
                      }}
                    >
                      {p.condominioNome}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CalendarioAnual({ ano, programacoes, aoAbrirMes }: { ano: number; programacoes: Programacao[]; aoAbrirMes: (mes: number) => void }) {
  const hoje = hojeBrasilia();
  const porDia = new Map<string, Programacao[]>();
  for (const p of programacoes) for (const d of diasDoPeriodo(p)) porDia.set(d, [...(porDia.get(d) ?? []), p]);
  // Cor do dia: a situação "mais urgente" entre as programações do dia.
  const ordem: SituacaoLavacao[] = ["PENDENTE", "PROGRAMADA", "REALIZADA", "CANCELADA"];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 12 }}>
      {MESES.map((nome, mes) => {
        const dias = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
        const vazios = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
        const doMes = programacoes.filter((p) => Number(p.data.slice(5, 7)) === mes + 1 && p.situacao !== "CANCELADA").length;
        return (
          <div key={nome} onClick={() => aoAbrirMes(mes)} style={{ ...estiloCartaoVidro, borderRadius: 14, padding: 10, cursor: "pointer" }} title="Abrir o mês">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: CORES.texto, fontFamily: FONTES.corpo }}>{nome}</span>
              <span style={{ fontSize: 11, color: doMes ? "#60a5fa" : CORES.textoMuted }}>{doMes ? `${doMes} lavaç${doMes === 1 ? "ão" : "ões"}` : "—"}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
              {DIAS_CURTOS.map((d) => (
                <span key={d} style={{ fontSize: 9, color: CORES.textoMuted, textAlign: "center" }}>
                  {d[0]}
                </span>
              ))}
              {Array.from({ length: vazios }).map((_, i) => (
                <span key={`v${i}`} />
              ))}
              {Array.from({ length: dias }, (_, i) => {
                const d = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                const itens = porDia.get(d) ?? [];
                const sit = ordem.find((s) => itens.some((p) => p.situacao === s));
                const c = sit ? COR_SITUACAO[sit] : null;
                return (
                  <span
                    key={d}
                    title={itens.map((p) => `${p.condominioNome} (${NOME_SITUACAO[p.situacao]})`).join("\n")}
                    style={{
                      fontSize: 10,
                      textAlign: "center",
                      padding: "2px 0",
                      borderRadius: 4,
                      color: c ? "#fff" : d === hoje ? (ehAdminMaster() ? STATUS.acaoClaro : CORES.vermelho) : CORES.textoSecundario,
                      fontWeight: c || d === hoje ? 700 : 400,
                      background: c ? c.cor : "transparent",
                      opacity: sit === "CANCELADA" ? 0.5 : 1,
                    }}
                  >
                    {i + 1}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- Página ----------------

export default function Lavacao() {
  const [ano, setAno] = useState(Number(hojeBrasilia().slice(0, 4)));
  const [condominioId, setCondominioId] = useState("");
  const [condominios, setCondominios] = useState<Condominio[]>([]);
  const [opcoes, setOpcoes] = useState<{ locais: string[]; maquinarios: string[] }>({ locais: [], maquinarios: [] });
  const [programacoes, setProgramacoes] = useState<Programacao[]>([]);
  const [dashboard, setDashboard] = useState<DashboardLavacao | null>(null);
  const [aba, setAba] = useState<Aba>("calendario");
  const [visao, setVisao] = useState<VisaoCalendario>("mensal");
  const [mes, setMes] = useState(Number(hojeBrasilia().slice(5, 7)) - 1);
  const [filtroSituacao, setFiltroSituacao] = useState<"" | SituacaoLavacao>("");
  const [semAcesso, setSemAcesso] = useState("");
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [formulario, setFormulario] = useState<{ inicial: Programacao | null; data?: string } | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    Promise.all([apiLavacao<Condominio[]>("/condominios"), apiLavacao<{ locais: string[]; maquinarios: string[] }>("/opcoes")])
      .then(([c, o]) => {
        setCondominios(c);
        setOpcoes(o);
      })
      .catch((e) => {
        if (e instanceof ErroLavacao && e.status === 403) setSemAcesso(e.message);
        else setErro(e.message);
      });
  }, []);

  const carregar = useCallback(() => {
    if (semAcesso) return;
    setCarregando(true);
    const params = new URLSearchParams({ ano: String(ano) });
    if (condominioId) params.set("condominioId", condominioId);
    Promise.all([apiLavacao<Programacao[]>(`/programacoes?${params}`), apiLavacao<DashboardLavacao>(`/dashboard?${params}`)])
      .then(([p, d]) => {
        setProgramacoes(p);
        setDashboard(d);
        setErro("");
      })
      .catch((e) => {
        if (e instanceof ErroLavacao && e.status === 403) setSemAcesso(e.message);
        else setErro(e.message);
      })
      .finally(() => setCarregando(false));
  }, [ano, condominioId, semAcesso]);
  useEffect(() => carregar(), [carregar]);

  const recarregarOpcoes = () => apiLavacao<{ locais: string[]; maquinarios: string[] }>("/opcoes").then(setOpcoes).catch(() => undefined);

  const gerarPdf = async () => {
    if (!condominioId) {
      setAviso("Escolha um condomínio para gerar o cronograma anual dele.");
      return;
    }
    setAviso("");
    setGerandoPdf(true);
    try {
      const r = await fetch(`${BASE_LAVACAO}/cronograma/pdf?condominioId=${encodeURIComponent(condominioId)}&ano=${ano}`, { headers: authHeaders() });
      if (!r.ok) throw new Error("Não foi possível gerar o cronograma.");
      const blob = await r.blob();
      const nome = r.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `cronograma-lavacao-${ano}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setGerandoPdf(false);
    }
  };

  const doMes = programacoes.filter((p) => Number(p.data.slice(5, 7)) === mes + 1);
  const listaFiltrada = filtroSituacao ? programacoes.filter((p) => p.situacao === filtroSituacao) : programacoes;
  const nomeCondominio = condominios.find((c) => c.id === condominioId)?.nome;
  const tooltipEstilo = { contentStyle: { background: "#1a1a1a", border: `1px solid ${CORES.borda}`, borderRadius: 10, fontSize: 12 }, labelStyle: { color: CORES.texto } };

  if (semAcesso) {
    return (
      <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
        <NavAdmin />
        <div style={{ flex: 1, padding: "2.5rem 1.5rem", color: CORES.textoSecundario, fontSize: 14, fontFamily: FONTES.corpo }}>{semAcesso}</div>
      </div>
    );
  }

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2.5rem 1.5rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
            <p className="uz-titulo" style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Lavação</p>
            <span className="uz-selo-modulo" style={{ fontSize: 11, fontWeight: 700, color: "#22d3ee", background: "rgba(34,211,238,0.12)", border: "1px solid rgba(34,211,238,0.3)", borderRadius: 999, padding: "3px 10px" }}>
              <Emoji>🫧 </Emoji>Cronograma de lavação
            </span>
          </div>
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 18px", fontFamily: FONTES.corpo }}>
            Planejamento anual das lavações dos condomínios: programe, acompanhe e emita o cronograma para o cliente.
          </p>

          {/* Barra de filtros e ações */}
          <div style={{ ...estiloCartaoVidro, padding: "1rem 1.1rem", marginBottom: 16 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button type="button" onClick={() => setAno(ano - 1)} style={{ ...campo, width: 36, padding: 0, cursor: "pointer" }} aria-label="Ano anterior">
                  ‹
                </button>
                <span style={{ fontSize: 16, fontWeight: 800, color: CORES.texto, minWidth: 54, textAlign: "center", fontFamily: FONTES.titulo }}>{ano}</span>
                <button type="button" onClick={() => setAno(ano + 1)} style={{ ...campo, width: 36, padding: 0, cursor: "pointer" }} aria-label="Próximo ano">
                  ›
                </button>
              </div>
              <span style={{ flex: 1 }} />
              <button type="button" onClick={() => setFormulario({ inicial: null })} style={{ ...estiloBotaoAcao, padding: "10px 18px", fontSize: 13 }}>
                + Nova programação
              </button>
              <button
                type="button"
                onClick={gerarPdf}
                disabled={gerandoPdf}
                title={condominioId ? `Cronograma ${ano} de ${nomeCondominio}` : "Escolha um condomínio"}
                style={{ ...estiloBotaoSecundario, padding: "10px 18px", fontSize: 13, opacity: condominioId ? 1 : 0.6 }}
              >
                {gerandoPdf ? "Gerando..." : limpo("📄 GERAR CRONOGRAMA ANUAL")}
              </button>
            </div>
            <SeletorCondominio condominios={condominios} valor={condominioId} onChange={setCondominioId} opcaoTodos="Todos os condomínios" marginBottom={0} />
            {aviso && <p style={{ fontSize: 12, color: "#fbbf24", margin: "8px 0 0" }}>{aviso}</p>}
          </div>

          {/* Abas */}
          <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
            {(
              [
                { v: "calendario", t: limpo("📅 Calendário") },
                { v: "programacoes", t: limpo(`📋 Programações (${programacoes.length})`) },
                { v: "dashboard", t: limpo("📊 Dashboard") },
              ] as const
            ).map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setAba(o.v)}
                style={{
                  padding: "8px 16px",
                  borderRadius: 999,
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 700,
                  fontFamily: FONTES.corpo,
                  background: aba === o.v ? (ehAdminMaster() ? destaque().suave : "rgba(255,59,59,0.14)") : "rgba(255,255,255,0.03)",
                  border: `1px solid ${aba === o.v ? destaque().borda : CORES.borda}`,
                  color: aba === o.v ? CORES.texto : CORES.textoSecundario,
                }}
              >
                {o.t}
              </button>
            ))}
          </div>

          {erro && <p style={{ fontSize: 13, color: CORES.vermelho }}>{erro}</p>}

          <div style={{ opacity: carregando ? 0.55 : 1, transition: "opacity 0.15s" }}>
            {/* ---------- Calendário ---------- */}
            {aba === "calendario" && (
              <Painel
                titulo={visao === "mensal" ? `${MESES[mes]} de ${ano}` : `Ano de ${ano}`}
                extra={
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    {visao === "mensal" && (
                      <>
                        <button
                          type="button"
                          onClick={() => (mes === 0 ? (setMes(11), setAno(ano - 1)) : setMes(mes - 1))}
                          style={{ ...campo, width: 34, height: 32, padding: 0, cursor: "pointer" }}
                          aria-label="Mês anterior"
                        >
                          ‹
                        </button>
                        <button
                          type="button"
                          onClick={() => (mes === 11 ? (setMes(0), setAno(ano + 1)) : setMes(mes + 1))}
                          style={{ ...campo, width: 34, height: 32, padding: 0, cursor: "pointer" }}
                          aria-label="Próximo mês"
                        >
                          ›
                        </button>
                      </>
                    )}
                    {(["mensal", "anual"] as VisaoCalendario[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVisao(v)}
                        style={{
                          fontSize: 12,
                          padding: "6px 12px",
                          borderRadius: 999,
                          cursor: "pointer",
                          fontFamily: FONTES.corpo,
                          background: visao === v ? "rgba(96,165,250,0.14)" : "transparent",
                          border: `1px solid ${visao === v ? "rgba(96,165,250,0.5)" : CORES.borda}`,
                          color: visao === v ? CORES.texto : CORES.textoSecundario,
                        }}
                      >
                        {v === "mensal" ? "Mensal" : "Anual"}
                      </button>
                    ))}
                  </div>
                }
              >
                {visao === "mensal" ? (
                  <CalendarioMensal
                    ano={ano}
                    mes={mes}
                    programacoes={doMes}
                    aoAbrir={(p) => setDetalheId(p.id)}
                    aoNovo={(d) => setFormulario({ inicial: null, data: d })}
                  />
                ) : (
                  <CalendarioAnual
                    ano={ano}
                    programacoes={programacoes}
                    aoAbrirMes={(m) => {
                      setMes(m);
                      setVisao("mensal");
                    }}
                  />
                )}
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 }}>
                  {(["PROGRAMADA", "PENDENTE", "REALIZADA", "CANCELADA"] as SituacaoLavacao[]).map((s) => (
                    <span key={s} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: CORES.textoSecundario }}>
                      <span style={{ width: 10, height: 10, borderRadius: 3, background: COR_SITUACAO[s].cor }} />
                      {NOME_SITUACAO[s]}
                      {s === "PENDENTE" ? " (data passou e não foi marcada como realizada)" : ""}
                    </span>
                  ))}
                </div>
                {visao === "mensal" && <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "8px 0 0" }}>Clique num dia para programar; clique numa lavação para ver, editar ou marcar como realizada.</p>}
              </Painel>
            )}

            {/* ---------- Lista ---------- */}
            {aba === "programacoes" && (
              <Painel
                titulo={`Programações de ${ano}${nomeCondominio ? ` — ${nomeCondominio}` : ""}`}
                extra={
                  <select value={filtroSituacao} onChange={(e) => setFiltroSituacao(e.target.value as "" | SituacaoLavacao)} style={{ ...campo, width: "auto", height: 32, fontSize: 12 }}>
                    <option value="">Todas as situações</option>
                    <option value="PROGRAMADA">Programadas</option>
                    <option value="PENDENTE">Pendentes</option>
                    <option value="REALIZADA">Realizadas</option>
                    <option value="CANCELADA">Canceladas</option>
                  </select>
                }
              >
                {listaFiltrada.length === 0 ? (
                  <p style={{ fontSize: 13, color: CORES.textoMuted, margin: 0 }}>Nenhuma programação.</p>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, color: CORES.texto, fontFamily: FONTES.corpo }}>
                      <thead>
                        <tr style={{ color: CORES.textoMuted, textAlign: "left" }}>
                          <th style={{ padding: "6px 8px" }}>Data</th>
                          <th style={{ padding: "6px 8px" }}>Condomínio</th>
                          <th style={{ padding: "6px 8px", textAlign: "center" }}>Func.</th>
                          <th style={{ padding: "6px 8px" }}>O que será lavado</th>
                          <th style={{ padding: "6px 8px" }}>Maquinários</th>
                          <th style={{ padding: "6px 8px" }}>Situação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {listaFiltrada.map((p) => (
                          <tr
                            key={p.id}
                            onClick={() => setDetalheId(p.id)}
                            style={{ borderTop: `1px solid ${CORES.borda}`, cursor: "pointer", opacity: p.situacao === "CANCELADA" ? 0.55 : 1 }}
                          >
                            <td style={{ padding: "10px 8px", whiteSpace: "nowrap" }}>
                              <strong>{dataBr(p.data)}</strong>
                              {p.dataFim > p.data && <div style={{ fontWeight: 700 }}>até {dataBr(p.dataFim)}</div>}
                              <div style={{ fontSize: 11, color: CORES.textoMuted }}>{diaSemanaPeriodo(p)}</div>
                            </td>
                            <td style={{ padding: "10px 8px" }}>{p.condominioNome}</td>
                            <td style={{ padding: "10px 8px", textAlign: "center", fontWeight: 700 }}>{p.quantidadeFuncionarios}</td>
                            <td style={{ padding: "10px 8px" }}>{p.locais.join(", ")}</td>
                            <td style={{ padding: "10px 8px", color: CORES.textoSecundario }}>{p.maquinarios.join(", ") || "—"}</td>
                            <td style={{ padding: "10px 8px" }}>
                              <SeloSituacao situacao={p.situacao} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Painel>
            )}

            {/* ---------- Dashboard ---------- */}
            {aba === "dashboard" && dashboard && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <Indicador rotulo={`Programadas em ${ano}`} valor={dashboard.totais.programadasNoAno} nota={`${dashboard.totais.condominiosAtendidos} condomínio(s)`} />
                  <Indicador rotulo="Realizadas" valor={dashboard.totais.realizadas} cor={COR_SITUACAO.REALIZADA.cor} />
                  <Indicador rotulo="Próximas" valor={dashboard.totais.proximas} cor={COR_SITUACAO.PROGRAMADA.cor} />
                  <Indicador rotulo="Pendentes" valor={dashboard.totais.pendentes} cor={dashboard.totais.pendentes ? COR_SITUACAO.PENDENTE.cor : CORES.texto} nota="data passou, sem marcar realizada" />
                  <Indicador rotulo="Funcionários previstos" valor={dashboard.totais.funcionariosPrevistos} nota="soma das programações" />
                  <Indicador rotulo="Canceladas" valor={dashboard.totais.canceladas} cor={CORES.textoSecundario} />
                </div>

                {dashboard.pendentes.length > 0 && (
                  <Painel titulo={limpo("⚠️ Programações pendentes (marcar como realizada ou remarcar)")}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {dashboard.pendentes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setDetalheId(p.id)}
                          style={{ textAlign: "left", display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 10, cursor: "pointer", background: COR_SITUACAO.PENDENTE.fundo, border: `1px solid ${COR_SITUACAO.PENDENTE.borda}`, color: CORES.texto, fontFamily: FONTES.corpo, fontSize: 13 }}
                        >
                          <strong style={{ whiteSpace: "nowrap" }}>{periodoBr(p)}</strong>
                          <span style={{ flex: 1 }}>{p.condominioNome}</span>
                          <span style={{ color: CORES.textoSecundario, fontSize: 12 }}>{p.locais.join(", ")}</span>
                        </button>
                      ))}
                    </div>
                  </Painel>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
                  <Painel titulo="Próximas lavações">
                    {dashboard.proximas.length === 0 ? (
                      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhuma lavação programada daqui para frente.</p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {dashboard.proximas.map((p) => (
                          <div key={p.id} onClick={() => setDetalheId(p.id)} style={{ display: "flex", gap: 10, cursor: "pointer", borderTop: `1px solid ${CORES.borda}`, paddingTop: 8, fontSize: 13 }}>
                            <div style={{ width: p.dataFim > p.data ? 96 : 70, flexShrink: 0 }}>
                              <strong style={{ color: COR_SITUACAO.PROGRAMADA.cor }}>{periodoBr(p, true)}</strong>
                              <div style={{ fontSize: 11, color: CORES.textoMuted }}>{diaSemanaPeriodo(p)}</div>
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ color: CORES.texto, fontWeight: 600 }}>{p.condominioNome}</div>
                              <div style={{ fontSize: 11, color: CORES.textoSecundario }}>
                                {p.quantidadeFuncionarios} func. · {p.locais.join(", ")}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Painel>

                  <Painel titulo="Lavações por mês">
                    <ResponsiveContainer width="100%" height={210}>
                      <BarChart data={dashboard.porMes}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                        <XAxis dataKey="rotulo" tick={{ fill: CORES.textoMuted, fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: CORES.textoMuted, fontSize: 11 }} axisLine={false} tickLine={false} width={24} allowDecimals={false} />
                        <Tooltip {...tooltipEstilo} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="realizadas" name="Realizadas" stackId="m" fill={COR_SITUACAO.REALIZADA.cor} />
                        <Bar dataKey="pendentes" name="Pendentes" stackId="m" fill={COR_SITUACAO.PENDENTE.cor} />
                        <Bar dataKey="programadas" name="Programadas" stackId="m" fill={COR_SITUACAO.PROGRAMADA.cor} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </Painel>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
                  <Painel titulo="Lavações por condomínio">
                    {dashboard.porCondominio.length === 0 ? (
                      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhuma programação no ano.</p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {dashboard.porCondominio.map((c) => {
                          const maximo = Math.max(1, ...dashboard.porCondominio.map((x) => x.total));
                          return (
                            <div key={c.condominioId}>
                              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, marginBottom: 4 }}>
                                <span style={{ color: CORES.textoSecundario, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.nome}</span>
                                <span style={{ color: CORES.texto, fontWeight: 600, whiteSpace: "nowrap" }}>
                                  {c.realizadas}/{c.total}
                                  <span style={{ color: CORES.textoMuted, fontWeight: 400 }}>
                                    {c.pendentes ? ` · ${c.pendentes} pendente(s)` : ""}
                                    {c.proxima ? ` · próxima ${dataBr(c.proxima).slice(0, 5)}` : ""}
                                  </span>
                                </span>
                              </div>
                              <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,0.06)", display: "flex", overflow: "hidden" }}>
                                <div style={{ width: `${(c.realizadas / maximo) * 100}%`, background: COR_SITUACAO.REALIZADA.cor }} />
                                <div style={{ width: `${(c.pendentes / maximo) * 100}%`, background: COR_SITUACAO.PENDENTE.cor }} />
                                <div style={{ width: `${((c.total - c.realizadas - c.pendentes) / maximo) * 100}%`, background: COR_SITUACAO.PROGRAMADA.cor }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Painel>

                  <Painel titulo="Maquinários utilizados">
                    {dashboard.maquinarios.length === 0 ? (
                      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Nenhum maquinário informado.</p>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {dashboard.maquinarios.map((m) => (
                          <div key={m.nome} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: CORES.textoSecundario, borderTop: `1px solid ${CORES.borda}`, paddingTop: 8 }}>
                            <span>{m.nome}</span>
                            <strong style={{ color: CORES.texto }}>
                              {m.quantidade} lavaç{m.quantidade === 1 ? "ão" : "ões"}
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}
                    {dashboard.locais.length > 0 && (
                      <>
                        <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "16px 0 8px" }}>O que mais será lavado</p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {dashboard.locais.map((l) => (
                            <span key={l.nome} style={{ fontSize: 11, padding: "4px 9px", borderRadius: 999, border: `1px solid ${CORES.borda}`, color: CORES.textoSecundario }}>
                              {l.nome} · {l.quantidade}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </Painel>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {formulario && (
        <JanelaProgramacao
          condominios={condominios}
          opcoes={opcoes}
          inicial={formulario.inicial}
          dataInicial={formulario.data}
          condominioInicial={condominioId || undefined}
          aoFechar={() => setFormulario(null)}
          aoSalvar={(p) => {
            setFormulario(null);
            if (p.data.slice(0, 4) !== String(ano)) setAno(Number(p.data.slice(0, 4)));
            carregar();
            recarregarOpcoes();
          }}
        />
      )}
      {detalheId && (
        <JanelaDetalhe
          id={detalheId}
          aoFechar={() => setDetalheId(null)}
          aoMudar={carregar}
          aoEditar={(p) => {
            setDetalheId(null);
            setFormulario({ inicial: p });
          }}
        />
      )}
    </div>
  );
}
