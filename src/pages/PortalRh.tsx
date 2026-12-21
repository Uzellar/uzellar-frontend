import SlaSelo from "../components/SlaSelo";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import NavAdmin from "../components/NavAdmin";
import AvisosCelular from "../components/AvisosCelular";
import { normalizarBusca } from "../components/SeletorCondominio";
import { CORES, FONTES, estiloBotaoPrimario, estiloBotaoSecundario, estiloCartaoVidro } from "../theme";
import { ehAdminMaster } from "../lib/api";
import {
  ANTES_DO_RH,
  COR_STATUS,
  NOME_STATUS,
  ORDEM_STATUS,
  apiRh,
  dataBr,
  dataHoraBr,
  ehControlador,
  hojeBrasilia,
  json,
  type AcessoRh,
  type ColaboradorPosto,
  type HistoricoVaga,
  type OpcoesRh,
  type StatusVaga,
  type TipoVaga,
  type Vaga,
} from "../lib/rh";

// PORTAL DE RH — Gestão de Vagas (12/2026).
// O supervisor liberado abre a vaga (posto, tipo, quem sai, função,
// escala/plantão, horário, motivo). O RH faz a triagem e informa o
// contratado com a previsão de início. Na data de início, a vaga passa
// sozinha para "Aguardando confirmação" e o supervisor confirma se a
// pessoa começou; se não começou, volta para a triagem do RH.
// Vaga aberta por supervisor nasce "Aguardando aprovação": o Admin Master
// (Filipi/Eder) aprova (vai para o RH) ou recusa com motivo.

type Filtro = StatusVaga | "ATIVAS" | "TODAS";

const campo: CSSProperties = {
  height: 40,
  borderRadius: 8,
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  padding: "0 10px",
  fontSize: 14,
  fontFamily: FONTES.corpo,
  colorScheme: "dark",
  boxSizing: "border-box",
  width: "100%",
};
const areaTexto: CSSProperties = { ...campo, height: 80, padding: "8px 10px", resize: "vertical" };
const rotulo: CSSProperties = { fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px", display: "block", fontFamily: FONTES.corpo };
const bloco: CSSProperties = { marginBottom: 14 };

function Selo({ status }: { status: StatusVaga }) {
  const c = COR_STATUS[status];
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, whiteSpace: "nowrap", color: c.cor, background: c.fundo, border: `1px solid ${c.borda}` }}>
      {NOME_STATUS[status]}
    </span>
  );
}

function Janela({ titulo, aoFechar, children, largura = 620 }: { titulo: string; aoFechar: () => void; children: ReactNode; largura?: number }) {
  return (
    <div
      onClick={aoFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 12px", overflowY: "auto" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ ...estiloCartaoVidro, background: CORES.superficie, width: "100%", maxWidth: largura, padding: "1.4rem", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12 }}>
          <p style={{ fontSize: 18, fontWeight: 800, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo }}>{titulo}</p>
          <button type="button" onClick={aoFechar} style={{ background: "none", border: "none", color: CORES.textoSecundario, fontSize: 22, cursor: "pointer" }} aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Lista pronta + "Outro (digitar)".
function EscolhaComOutro({ opcoes, valor, onChange, placeholder }: { opcoes: string[]; valor: string; onChange: (v: string) => void; placeholder: string }) {
  const naLista = opcoes.some((o) => o.toLowerCase() === valor.toLowerCase());
  const [outro, setOutro] = useState(!!valor && !naLista);
  useEffect(() => {
    if (valor && !opcoes.some((o) => o.toLowerCase() === valor.toLowerCase())) setOutro(true);
  }, [valor, opcoes]);
  return (
    <>
      <select
        style={campo}
        value={outro ? "__outro" : naLista ? opcoes.find((o) => o.toLowerCase() === valor.toLowerCase()) : ""}
        onChange={(e) => {
          if (e.target.value === "__outro") {
            setOutro(true);
            onChange("");
          } else {
            setOutro(false);
            onChange(e.target.value);
          }
        }}
      >
        <option value="">Escolha...</option>
        {opcoes.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        <option value="__outro">Outro (digitar)</option>
      </select>
      {outro && <input style={{ ...campo, marginTop: 8 }} value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={200} autoFocus />}
    </>
  );
}

// Campo que sugere enquanto a pessoa digita (ignora acentos). Com "livre",
// aceita também um nome que não está na lista (id vazio).
interface Sugestao {
  id: string;
  nome: string;
  detalhe?: string;
}
function CampoSugestao({ nomeCampo, opcoes, valor, texto, onTexto, onChange, placeholder, vazio, livre = false }: {
  nomeCampo: string;
  opcoes: Sugestao[];
  valor: string;
  texto: string;
  onTexto: (t: string) => void;
  onChange: (id: string) => void;
  placeholder: string;
  vazio: string;
  livre?: boolean;
}) {
  // No campo livre nada vem marcado: Enter só escolhe depois das setas.
  const inicial = livre ? -1 : 0;
  const [aberto, setAberto] = useState(false);
  const [marcado, setMarcado] = useState(inicial);
  const idLista = useId();

  const sugestoes = useMemo(() => {
    const palavras = normalizarBusca(texto).split(/\s+/).filter(Boolean);
    if (valor || !palavras.length) return opcoes;
    return opcoes.filter((p) => {
      const nome = normalizarBusca(p.nome);
      return palavras.every((x) => nome.includes(x));
    });
  }, [texto, opcoes, valor]);

  const escolher = (p: Sugestao) => {
    onTexto(p.nome);
    setAberto(false);
    onChange(p.id);
  };

  const mover = (para: number) => {
    setAberto(true);
    setMarcado(para);
    document.getElementById(`${idLista}-${para}`)?.scrollIntoView({ block: "nearest" });
  };

  // A lista abre por cima (absolute): se empurrasse o formulário, ao fechar
  // o clique num botão de baixo cairia fora dele.
  return (
    <div style={{ position: "relative" }}>
      <input
        style={{ ...campo, borderColor: valor ? "rgba(74,222,128,0.5)" : aberto ? CORES.vermelhoBorda : CORES.borda }}
        value={texto}
        placeholder={placeholder}
        maxLength={120}
        autoComplete="off"
        role="combobox"
        aria-label={nomeCampo}
        aria-expanded={aberto}
        aria-controls={idLista}
        onFocus={(e) => {
          e.target.select();
          setMarcado(inicial);
          setAberto(true);
        }}
        onClick={() => setAberto(true)}
        onBlur={() => setAberto(false)}
        onChange={(e) => {
          onTexto(e.target.value);
          setMarcado(inicial);
          setAberto(true);
          if (valor) onChange("");
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            mover(Math.min(marcado + 1, sugestoes.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            mover(Math.max(marcado - 1, 0));
          } else if (e.key === "Enter" && aberto) {
            e.preventDefault();
            if (sugestoes[marcado]) escolher(sugestoes[marcado]);
            else if (livre) setAberto(false);
          } else if (e.key === "Escape") {
            setAberto(false);
          }
        }}
      />
      {aberto && opcoes.length > 0 && (
        <div id={idLista} role="listbox" onMouseDown={(e) => e.preventDefault()} style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20, boxShadow: "0 16px 40px rgba(0,0,0,0.5)", marginTop: 4, maxHeight: 230, overflowY: "auto", background: CORES.superficie2, border: `1px solid ${CORES.borda}`, borderRadius: 8 }}>
          {sugestoes.length === 0 ? (
            <p style={{ fontSize: 12, color: CORES.textoMuted, padding: "10px 12px", margin: 0 }}>{vazio}</p>
          ) : (
            sugestoes.map((p, i) => (
              <button
                key={p.id}
                id={`${idLista}-${i}`}
                type="button"
                role="option"
                aria-selected={p.id === valor}
                tabIndex={-1}
                onMouseEnter={() => setMarcado(i)}
                onClick={() => escolher(p)}
                style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 12px", border: "none", background: i === marcado ? CORES.vermelhoSuave : "transparent", color: CORES.texto, fontSize: 13, fontFamily: FONTES.corpo, cursor: "pointer" }}
              >
                {p.nome}
                {p.detalhe && <span style={{ color: CORES.textoMuted, fontSize: 12 }}> — {p.detalhe}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function Botoes<T extends string>({ opcoes, valor, onChange }: { opcoes: [T, string][]; valor: T | null; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
      {opcoes.map(([v, r]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          style={{
            fontSize: 13,
            padding: "8px 14px",
            borderRadius: 8,
            border: valor === v ? "1px solid transparent" : `1px solid ${CORES.borda}`,
            background: valor === v ? CORES.vermelho : "transparent",
            color: valor === v ? "#fff" : CORES.textoSecundario,
            cursor: "pointer",
            fontFamily: FONTES.corpo,
            fontWeight: 600,
          }}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

function Linha({ r, v }: { r: string; v: ReactNode }) {
  if (v === null || v === undefined || v === "") return null;
  return (
    <div style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: `1px solid ${CORES.bordaSuave}`, fontSize: 13, fontFamily: FONTES.corpo }}>
      <span style={{ color: CORES.textoMuted, minWidth: 150 }}>{r}</span>
      <span style={{ color: CORES.texto, overflowWrap: "anywhere" }}>{v}</span>
    </div>
  );
}

function plantaoTexto(p: string | null) {
  return p === "IMPAR" ? "Ímpar" : p === "PAR" ? "Par" : "";
}

// ---------------- Abrir vaga ----------------

function NovaVaga({ opcoes, aoFechar, aoCriar }: { opcoes: OpcoesRh; aoFechar: () => void; aoCriar: (v: Vaga) => void }) {
  const [postos, setPostos] = useState<{ id: string; nome: string }[]>([]);
  const [postoId, setPostoId] = useState("");
  const [postoTexto, setPostoTexto] = useState("");
  const [tipo, setTipo] = useState<TipoVaga | null>(null);
  const [colaboradores, setColaboradores] = useState<ColaboradorPosto[]>([]);
  const [colaboradorId, setColaboradorId] = useState("");
  const [colaboradorNome, setColaboradorNome] = useState("");
  const [funcao, setFuncao] = useState("");
  const [turno, setTurno] = useState<"DIURNO" | "NOTURNO" | null>(null);
  const [escala, setEscala] = useState("");
  const [plantao, setPlantao] = useState<"IMPAR" | "PAR" | null>(null);
  const [horario, setHorario] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    apiRh<{ id: string; nome: string }[]>("/postos").then(setPostos).catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    setColaboradores([]);
    // Trocou o posto: tira a pessoa escolhida no posto anterior.
    if (colaboradorId) setColaboradorNome("");
    setColaboradorId("");
    if (!postoId) return;
    apiRh<ColaboradorPosto[]>(`/postos/${postoId}/colaboradores`).then(setColaboradores).catch(() => setColaboradores([]));
  }, [postoId]);

  const sugestoesColaborador = useMemo(
    () => colaboradores.map((c) => ({ id: c.id, nome: c.nome, detalhe: `${c.funcao || c.area}${c.turno === "NOTURNO" ? " (noturno)" : c.turno === "DIURNO" ? " (diurno)" : ""}` })),
    [colaboradores],
  );

  const escolherColaborador = (id: string) => {
    setColaboradorId(id);
    const c = colaboradores.find((x) => x.id === id);
    if (!c) return;
    setColaboradorNome(c.nome);
    if (c.funcao) setFuncao(c.funcao);
    if (c.escala) setEscala(c.escala);
    setPlantao(c.plantao);
    if (c.horario) setHorario(c.horario);
    if (c.turno === "DIURNO" || c.turno === "NOTURNO") setTurno(c.turno);
  };

  const pedePlantao = ehControlador(funcao) && /12\s*x\s*36/i.test(escala);
  const faltando =
    !postoId ? "Escolha o posto na lista de sugestões." :
    !tipo ? "Escolha o tipo da vaga." :
    tipo === "SUBSTITUICAO" && !colaboradorId && !colaboradorNome.trim() ? "Informe quem está saindo." :
    !funcao.trim() ? "Informe a função." :
    !escala.trim() ? "Informe a escala." :
    pedePlantao && !plantao ? "Informe o plantão (ímpar ou par)." :
    !horario.trim() ? "Informe o horário." :
    !motivo.trim() ? "Informe o motivo." : null;

  const salvar = async () => {
    if (faltando) {
      setErro(faltando);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      const vaga = await apiRh<Vaga>(
        "/vagas",
        json("POST", {
          postoId,
          tipo,
          colaboradorAtualId: tipo === "SUBSTITUICAO" && colaboradorId ? colaboradorId : undefined,
          colaboradorAtualNome: colaboradorNome.trim() || undefined,
          funcao: funcao.trim(),
          turno: turno ?? undefined,
          escala: escala.trim(),
          plantao: pedePlantao || plantao ? plantao ?? undefined : undefined,
          horario: horario.trim(),
          motivo: motivo.trim(),
          observacao: observacao.trim() || undefined,
        }),
      );
      aoCriar(vaga);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Abrir vaga" aoFechar={aoFechar} largura={640}>
      <div style={bloco}>
        <span style={rotulo}>Data de abertura</span>
        <div style={{ ...campo, display: "flex", alignItems: "center", opacity: 0.8 }}>{new Date().toLocaleDateString("pt-BR")} <span style={{ fontSize: 11, color: CORES.textoMuted, marginLeft: 8 }}>(automática — dia do envio)</span></div>
      </div>

      <div style={bloco}>
        <span style={rotulo}>Posto *</span>
        <CampoSugestao
          nomeCampo="Posto"
          opcoes={postos}
          valor={postoId}
          texto={postoTexto}
          onTexto={setPostoTexto}
          onChange={setPostoId}
          placeholder={postos.length ? "🔍 Digite o nome ou o número do posto..." : "Carregando postos..."}
          vazio="Nenhum posto encontrado."
        />
      </div>

      <div style={bloco}>
        <span style={rotulo}>Tipo da vaga *</span>
        <Botoes<TipoVaga> opcoes={opcoes.tipos.map((t) => [t.valor, t.rotulo] as [TipoVaga, string])} valor={tipo} onChange={setTipo} />
      </div>

      {tipo === "SUBSTITUICAO" && (
        <div style={bloco}>
          <span style={rotulo}>Substituição: quem está saindo *</span>
          <CampoSugestao
            nomeCampo="Quem está saindo"
            opcoes={sugestoesColaborador}
            valor={colaboradorId}
            texto={colaboradorNome}
            onTexto={setColaboradorNome}
            onChange={escolherColaborador}
            placeholder={colaboradores.length ? "🔍 Digite o nome ou escolha na lista..." : "Digite o nome de quem está saindo"}
            vazio="Não está na lista deste posto. Pode continuar: a vaga será aberta com o nome que você escreveu."
            livre
          />
          {colaboradorId && <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "6px 0 0" }}>Função, escala e horário foram preenchidos com os dados da Confirmação de posto. Confira e corrija se precisar.</p>}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        <div style={bloco}>
          <span style={rotulo}>Função *</span>
          <EscolhaComOutro opcoes={opcoes.funcoes} valor={funcao} onChange={setFuncao} placeholder="Digite a função" />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Turno</span>
          <Botoes<"DIURNO" | "NOTURNO"> opcoes={[["DIURNO", "☀️ Diurno"], ["NOTURNO", "🌙 Noturno"]]} valor={turno} onChange={setTurno} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Escala *</span>
          <EscolhaComOutro opcoes={opcoes.escalas} valor={escala} onChange={setEscala} placeholder="Digite a escala" />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Plantão {pedePlantao ? "*" : "(controlador de acesso 12x36)"}</span>
          <Botoes<"IMPAR" | "PAR"> opcoes={[["IMPAR", "Ímpar"], ["PAR", "Par"]]} valor={plantao} onChange={setPlantao} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Horário *</span>
          <input style={campo} value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="Ex.: 06h às 18h" maxLength={60} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Motivo *</span>
          <EscolhaComOutro opcoes={opcoes.motivos} valor={motivo} onChange={setMotivo} placeholder="Digite o motivo" />
        </div>
      </div>

      {tipo && tipo !== "SUBSTITUICAO" && (
        <div style={bloco}>
          <span style={rotulo}>Nome do colaborador atual (opcional)</span>
          <input style={campo} value={colaboradorNome} onChange={(e) => setColaboradorNome(e.target.value)} maxLength={120} />
        </div>
      )}

      <div style={bloco}>
        <span style={rotulo}>Observação para o RH (opcional)</span>
        <textarea style={areaTexto} value={observacao} onChange={(e) => setObservacao(e.target.value)} maxLength={1000} />
      </div>

      {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "0 0 10px" }}>{erro}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 18px", fontSize: 13 }}>
          Voltar
        </button>
        <button type="button" onClick={salvar} disabled={salvando} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 20px", fontSize: 13, opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Enviando..." : "Enviar para o RH"}
        </button>
      </div>
    </Janela>
  );
}

// ---------------- Detalhe ----------------

function Detalhe({ id, aoFechar, aoMudar }: { id: string; aoFechar: () => void; aoMudar: () => void }) {
  const [vaga, setVaga] = useState<Vaga | null>(null);
  const [historico, setHistorico] = useState<HistoricoVaga[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [modo, setModo] = useState<"ver" | "contratado" | "cancelar" | "naoVeio" | "recusar">("ver");
  const [ocupado, setOcupado] = useState(false);
  const [contratadoNome, setContratadoNome] = useState("");
  const [contratadoTelefone, setContratadoTelefone] = useState("");
  const [previsao, setPrevisao] = useState("");
  const [obsRh, setObsRh] = useState("");
  const [motivo, setMotivo] = useState("");

  const carregar = useCallback(async () => {
    try {
      const d = await apiRh<{ vaga: Vaga; historico: HistoricoVaga[] }>(`/vagas/${id}`);
      setVaga(d.vaga);
      setHistorico(d.historico);
    } catch (e: any) {
      setErro(e.message);
    }
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const acao = async (caminho: string, corpo?: unknown) => {
    setOcupado(true);
    setErro(null);
    try {
      await apiRh<Vaga>(`/vagas/${id}/${caminho}`, json("POST", corpo ?? {}));
      setModo("ver");
      setMotivo("");
      await carregar();
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const abrirContratado = () => {
    if (!vaga) return;
    setContratadoNome(vaga.contratadoNome ?? "");
    setContratadoTelefone(vaga.contratadoTelefone ?? "");
    setPrevisao(vaga.previsaoInicio ?? "");
    setObsRh(vaga.observacaoRh ?? "");
    setModo("contratado");
  };

  const botao = (texto: string, onClick: () => void, primario = false, cor?: string): ReactNode => (
    <button
      type="button"
      onClick={onClick}
      disabled={ocupado}
      style={{ ...(primario ? estiloBotaoPrimario : estiloBotaoSecundario), height: 40, padding: "0 16px", fontSize: 13, opacity: ocupado ? 0.6 : 1, ...(cor ? { background: cor, boxShadow: "none", color: "#fff", border: "none" } : {}) }}
    >
      {texto}
    </button>
  );

  return (
    <Janela titulo={vaga ? `Vaga #${vaga.numero}` : "Vaga"} aoFechar={aoFechar} largura={660}>
      {!vaga ? (
        <p style={{ fontSize: 13, color: erro ? "#f87171" : CORES.textoSecundario }}>{erro ?? "Carregando..."}</p>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <Selo status={vaga.status} />
            <span style={{ fontSize: 13, color: CORES.textoSecundario }}>{vaga.postoNome}</span>
          </div>

          {vaga.status === "AGUARDANDO_APROVACAO" && vaga.acoes.aprovar && modo === "ver" && (
            <div style={{ border: "1px solid rgba(251,146,60,0.4)", background: "rgba(251,146,60,0.10)", borderRadius: 12, padding: "12px 14px", marginBottom: 14 }}>
              <p style={{ margin: "0 0 10px", fontSize: 14, color: CORES.texto, fontWeight: 600 }}>Esta vaga aguarda sua aprovação. Aprovada, ela segue para o RH.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {botao("✅ Aprovar e enviar ao RH", () => acao("aprovar"), false, "#16a34a")}
                {vaga.acoes.recusar && botao("❌ Recusar", () => setModo("recusar"))}
              </div>
            </div>
          )}
          {vaga.status === "AGUARDANDO_APROVACAO" && !vaga.acoes.aprovar && (
            <p style={{ fontSize: 13, color: "#fb923c", margin: "0 0 14px" }}>🕓 Aguardando a aprovação do administrador. Depois de aprovada, a vaga segue para o RH.</p>
          )}

          {vaga.status === "AGUARDANDO_CONFIRMACAO" && vaga.acoes.confirmar && modo === "ver" && (
            <div style={{ border: "1px solid rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.10)", borderRadius: 12, padding: "12px 14px", marginBottom: 14 }}>
              <p style={{ margin: "0 0 10px", fontSize: 14, color: CORES.texto, fontWeight: 600 }}>
                {vaga.contratadoNome} começou no posto? (início previsto {dataBr(vaga.previsaoInicio)})
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {botao("✅ Sim, começou", () => acao("confirmacao", { compareceu: true }), false, "#16a34a")}
                {botao("❌ Não compareceu", () => setModo("naoVeio"))}
              </div>
            </div>
          )}

          <Linha r="Tipo" v={vaga.tipoRotulo} />
          <Linha r="Substituindo" v={vaga.colaboradorAtualNome} />
          <Linha r="Função" v={vaga.funcao} />
          <Linha r="Turno" v={vaga.turno === "DIURNO" ? "Diurno" : vaga.turno === "NOTURNO" ? "Noturno" : ""} />
          <Linha r="Escala" v={vaga.escala} />
          <Linha r="Plantão" v={plantaoTexto(vaga.plantao)} />
          <Linha r="Horário" v={vaga.horario} />
          <Linha r="Motivo" v={vaga.motivo} />
          <Linha r="Observação" v={vaga.observacao} />
          <Linha r="Aberta por" v={`${vaga.solicitanteNome} em ${dataHoraBr(vaga.criadoEm)}`} />
          {vaga.sla && <Linha r="SLA (10 dias)" v={<SlaSelo sla={vaga.sla} />} />}
          <Linha r="Responsável no RH" v={vaga.rhResponsavelNome} />
          <Linha r="Contratado" v={vaga.contratadoNome ? `${vaga.contratadoNome}${vaga.contratadoTelefone ? ` · ${vaga.contratadoTelefone}` : ""}` : ""} />
          <Linha r="Previsão de início" v={dataBr(vaga.previsaoInicio)} />
          <Linha r="Observação do RH" v={vaga.observacaoRh} />
          <Linha r={vaga.status === "RECUSADA" ? "Recusa" : "Cancelamento"} v={vaga.motivoCancelamento ? `${vaga.motivoCancelamento} (${vaga.canceladaPorNome ?? ""})` : ""} />

          {modo === "contratado" && (
            <div style={{ marginTop: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <div style={bloco}>
                  <span style={rotulo}>Nome do contratado *</span>
                  <input style={campo} value={contratadoNome} onChange={(e) => setContratadoNome(e.target.value)} maxLength={120} autoFocus />
                </div>
                <div style={bloco}>
                  <span style={rotulo}>Previsão de início *</span>
                  <input type="date" style={campo} value={previsao} onChange={(e) => setPrevisao(e.target.value)} />
                </div>
                <div style={bloco}>
                  <span style={rotulo}>Telefone (opcional)</span>
                  <input style={campo} value={contratadoTelefone} onChange={(e) => setContratadoTelefone(e.target.value)} maxLength={30} />
                </div>
              </div>
              <div style={bloco}>
                <span style={rotulo}>Observação do RH (opcional)</span>
                <textarea style={areaTexto} value={obsRh} onChange={(e) => setObsRh(e.target.value)} maxLength={1000} />
              </div>
              {previsao && previsao <= hojeBrasilia() && (
                <p style={{ fontSize: 12, color: "#fbbf24", margin: "0 0 10px" }}>A data de início é hoje ou já passou: o supervisor já recebe o pedido de confirmação.</p>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {botao("Voltar", () => setModo("ver"))}
                {botao("Salvar contratado", () => {
                  if (!contratadoNome.trim() || !previsao) return setErro("Informe o nome e a previsão de início.");
                  acao("contratado", { contratadoNome: contratadoNome.trim(), contratadoTelefone: contratadoTelefone.trim() || undefined, previsaoInicio: previsao, observacaoRh: obsRh.trim() || undefined });
                }, true)}
              </div>
            </div>
          )}

          {(modo === "cancelar" || modo === "naoVeio" || modo === "recusar") && (
            <div style={{ marginTop: 16 }}>
              <span style={rotulo}>{modo === "cancelar" ? "Motivo do cancelamento *" : modo === "recusar" ? "Motivo da recusa *" : "Observação (opcional)"}</span>
              <textarea style={areaTexto} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoFocus />
              {modo === "naoVeio" && <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "6px 0 0" }}>A vaga volta para a triagem e o RH recebe um aviso.</p>}
              {modo === "recusar" && <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "6px 0 0" }}>A vaga não vai para o RH. O supervisor recebe o aviso com o motivo.</p>}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", marginTop: 10 }}>
                {botao("Voltar", () => setModo("ver"))}
                {modo === "cancelar"
                  ? botao("Cancelar vaga", () => (motivo.trim() ? acao("cancelar", { motivo: motivo.trim() }) : setErro("Informe o motivo.")), false, "#dc2626")
                  : modo === "recusar"
                  ? botao("Recusar vaga", () => (motivo.trim() ? acao("recusar", { motivo: motivo.trim() }) : setErro("Informe o motivo da recusa.")), false, "#dc2626")
                  : botao("Confirmar: não compareceu", () => acao("confirmacao", { compareceu: false, observacao: motivo.trim() || undefined }), false, "#dc2626")}
              </div>
            </div>
          )}

          {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "10px 0 0" }}>{erro}</p>}

          {modo === "ver" && (vaga.acoes.iniciarTriagem || vaga.acoes.informarContratado || vaga.acoes.cancelar) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
              {vaga.acoes.iniciarTriagem && botao("🔎 Iniciar triagem", () => acao("triagem"), true)}
              {vaga.acoes.informarContratado && botao(vaga.contratadoNome ? "✏️ Alterar contratado" : "✅ Informar contratado", abrirContratado, !vaga.acoes.iniciarTriagem)}
              {vaga.acoes.cancelar && botao("🚫 Cancelar vaga", () => setModo("cancelar"))}
            </div>
          )}

          <p style={{ fontSize: 13, fontWeight: 700, color: CORES.texto, margin: "20px 0 8px" }}>Histórico</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {historico.map((h, i) => (
              <div key={i} style={{ fontSize: 12, color: CORES.textoSecundario, borderLeft: `2px solid ${CORES.borda}`, paddingLeft: 10 }}>
                <span style={{ color: CORES.textoMuted }}>{dataHoraBr(h.criadoEm)} · {h.usuarioNome ?? "Sistema"}</span>
                <br />
                {h.descricao}
              </div>
            ))}
          </div>
        </>
      )}
    </Janela>
  );
}

// ---------------- Página ----------------

export default function PortalRh() {
  const location = useLocation();
  const navigate = useNavigate();
  const [acesso, setAcesso] = useState<AcessoRh | null>(null);
  const [opcoes, setOpcoes] = useState<OpcoesRh | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("ATIVAS");
  const [vagas, setVagas] = useState<Vaga[]>([]);
  const [contagem, setContagem] = useState<Record<string, number>>({});
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState(false);
  const idAberto = new URLSearchParams(location.search).get("id");

  useEffect(() => {
    apiRh<AcessoRh>("/acesso")
      .then((a) => {
        setAcesso(a);
        if (a.acesso) apiRh<OpcoesRh>("/opcoes").then(setOpcoes).catch(() => undefined);
      })
      .catch(() => setAcesso({ acesso: false, rh: false, podeAbrir: false, veTudo: false }));
  }, []);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const d = await apiRh<{ vagas: Vaga[]; contagem: Record<string, number> }>(`/vagas?status=${filtro}`);
      setVagas(d.vagas);
      setContagem(d.contagem);
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [filtro]);

  useEffect(() => {
    if (acesso?.acesso) carregar();
  }, [acesso, carregar]);

  const abrir = (id: string | null) => navigate(id ? `/rh/vagas?id=${id}` : "/rh/vagas", { replace: !id });

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return vagas;
    return vagas.filter((v) =>
      [v.postoNome, v.funcao, v.colaboradorAtualNome, v.contratadoNome, v.solicitanteNome, String(v.numero)].some((x) => (x ?? "").toLowerCase().includes(t)),
    );
  }, [busca, vagas]);

  const master = ehAdminMaster() || !!acesso?.master;
  const statusVisiveis = acesso?.rh && !master ? ORDEM_STATUS.filter((s) => !ANTES_DO_RH.includes(s)) : ORDEM_STATUS;
  const ativas = (contagem.AGUARDANDO_APROVACAO ?? 0) + (contagem.ABERTA ?? 0) + (contagem.EM_TRIAGEM ?? 0) + (contagem.CONTRATADO ?? 0) + (contagem.AGUARDANDO_CONFIRMACAO ?? 0);
  const total = Object.values(contagem).reduce((a, b) => a + b, 0);

  if (acesso && !acesso.acesso) {
    return (
      <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
        <NavAdmin />
        <div style={{ flex: 1, padding: "2.5rem 1.5rem", color: CORES.textoSecundario, fontSize: 14, fontFamily: FONTES.corpo }}>
          Você não tem acesso ao Portal de RH. Fale com o administrador.
        </div>
      </div>
    );
  }

  const chip = (f: Filtro, texto: string, n?: number) => (
    <button
      key={f}
      type="button"
      onClick={() => setFiltro(f)}
      style={{
        fontSize: 12,
        padding: "7px 12px",
        borderRadius: 999,
        border: filtro === f ? "1px solid transparent" : `1px solid ${CORES.borda}`,
        background: filtro === f ? CORES.vermelho : "transparent",
        color: filtro === f ? "#fff" : CORES.textoSecundario,
        cursor: "pointer",
        fontWeight: 600,
        fontFamily: FONTES.corpo,
        whiteSpace: "nowrap",
      }}
    >
      {texto}
      {n !== undefined && <span style={{ opacity: 0.8 }}> · {n}</span>}
    </button>
  );

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2.5rem 1.5rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
            <p style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Portal de RH</p>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#a78bfa", background: "rgba(167,139,250,0.12)", border: "1px solid rgba(167,139,250,0.3)", borderRadius: 999, padding: "3px 10px" }}>
              👥 Gestão de vagas
            </span>
          </div>
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 14px", fontFamily: FONTES.corpo }}>
            {acesso?.rh
              ? "Vagas abertas pelos supervisores: faça a triagem, informe o contratado e acompanhe até o início."
              : "Abra vagas para o RH e acompanhe até o contratado começar no posto. A vaga passa pela aprovação do administrador antes de ir ao RH."}
          </p>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
            {acesso?.podeAbrir && (
              <button type="button" onClick={() => setNova(true)} disabled={!opcoes} style={{ ...estiloBotaoPrimario, height: 42, padding: "0 20px", fontSize: 14 }}>
                ＋ Abrir vaga
              </button>
            )}
            <AvisosCelular />
          </div>

          {master && (contagem.AGUARDANDO_APROVACAO ?? 0) > 0 && (
            <div style={{ border: "1px solid rgba(251,146,60,0.4)", background: "rgba(251,146,60,0.10)", borderRadius: 12, padding: "10px 14px", marginBottom: 14, fontSize: 13, color: CORES.texto }}>
              🕓 {contagem.AGUARDANDO_APROVACAO} vaga(s) aguardando sua aprovação.{" "}
              <button type="button" onClick={() => setFiltro("AGUARDANDO_APROVACAO")} style={{ background: "none", border: "none", color: "#fb923c", fontWeight: 700, cursor: "pointer", padding: 0 }}>
                Ver agora
              </button>
            </div>
          )}

          {(contagem.AGUARDANDO_CONFIRMACAO ?? 0) > 0 && !acesso?.rh && (
            <div style={{ border: "1px solid rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.10)", borderRadius: 12, padding: "10px 14px", marginBottom: 14, fontSize: 13, color: CORES.texto }}>
              👋 Você tem {contagem.AGUARDANDO_CONFIRMACAO} vaga(s) aguardando sua confirmação de início.{" "}
              <button type="button" onClick={() => setFiltro("AGUARDANDO_CONFIRMACAO")} style={{ background: "none", border: "none", color: "#fbbf24", fontWeight: 700, cursor: "pointer", padding: 0 }}>
                Ver agora
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 10 }}>
            {chip("ATIVAS", "Em andamento", ativas)}
            {statusVisiveis.map((s) => chip(s, NOME_STATUS[s], contagem[s] ?? 0))}
            {chip("TODAS", "Todas", total)}
          </div>

          <input style={{ ...campo, marginBottom: 14, maxWidth: 420 }} placeholder="🔍 Buscar por posto, função, nome ou número" value={busca} onChange={(e) => setBusca(e.target.value)} />

          {erro && <p style={{ fontSize: 13, color: "#f87171" }}>{erro}</p>}
          {carregando && vagas.length === 0 ? (
            <p style={{ fontSize: 13, color: CORES.textoSecundario }}>Carregando...</p>
          ) : lista.length === 0 ? (
            <div style={{ ...estiloCartaoVidro, padding: "2rem", textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>Nenhuma vaga aqui.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {lista.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => abrir(v.id)}
                  style={{ ...estiloCartaoVidro, padding: "14px 16px", textAlign: "left", cursor: "pointer", color: CORES.texto, fontFamily: FONTES.corpo, display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12, color: CORES.textoMuted, fontFamily: FONTES.mono }}>#{v.numero}</span>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{v.postoNome}</span>
                    <Selo status={v.status} />
                    <SlaSelo sla={v.sla} compacto />
                  </div>
                  <span style={{ fontSize: 13, color: CORES.textoSecundario }}>
                    {v.funcao} · {v.escala}
                    {v.plantao ? ` (${plantaoTexto(v.plantao).toLowerCase()})` : ""} · {v.horario}
                  </span>
                  <span style={{ fontSize: 12, color: CORES.textoMuted }}>
                    {v.tipoRotulo}
                    {v.colaboradorAtualNome ? ` de ${v.colaboradorAtualNome}` : ""} · {v.motivo}
                    {acesso?.veTudo ? ` · aberta por ${v.solicitanteNome}` : ""} · {dataHoraBr(v.criadoEm)}
                  </span>
                  {v.contratadoNome && (
                    <span style={{ fontSize: 12, color: "#34d399" }}>
                      Contratado: {v.contratadoNome} · início {dataBr(v.previsaoInicio)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {nova && opcoes && (
        <NovaVaga
          opcoes={opcoes}
          aoFechar={() => setNova(false)}
          aoCriar={(v) => {
            setNova(false);
            setFiltro("ATIVAS");
            carregar();
            abrir(v.id);
          }}
        />
      )}
      {idAberto && <Detalhe id={idAberto} aoFechar={() => abrir(null)} aoMudar={carregar} />}
    </div>
  );
}
