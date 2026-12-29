import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import NavAdmin from "../components/NavAdmin";
import AvisosCelular from "../components/AvisosCelular";
import { CORES, FONTES, estiloBotaoSecundario, estiloCartaoVidro, STATUS, estiloBotaoAcao } from "../theme";
import {
  AREA_NOME,
  LETRAS,
  STATUS_QUESTAO_NOME,
  apiEscola,
  dataHoraBr,
  diasAtras,
  hojeBrasilia,
  json,
  nota,
  type AreaEscola,
  type Avaliacao,
  type CondominioEscola,
  type Questao,
  type ResumoAvaliacoes,
  type StatusQuestao,
} from "../lib/escola";
import Emoji, { limpo } from "../components/Emoji";
import { destaque } from "../lib/destaque";

// ESCOLA ULRIK / ZELLARHUB (12/2026) — painel interno.
// Avaliações: Master e Supervisor (condomínios liberados) — ver resultado,
// validar e escrever observação (liberar ou não para o cliente).
// Questões e QR Codes: só o Administrador Master.

type Aba = "avaliacoes" | "questoes" | "qrcodes";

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
};
const areaTexto: CSSProperties = { ...campo, width: "100%", height: 76, padding: "8px 10px", resize: "vertical" };
const rotulo: CSSProperties = { fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px", display: "block" };

function Janela({ titulo, aoFechar, children, largura = 640 }: { titulo: string; aoFechar: () => void; children: ReactNode; largura?: number }) {
  return (
    <div onClick={aoFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 12px", overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...estiloCartaoVidro, background: CORES.superficie, width: "100%", maxWidth: largura, padding: "1.4rem", boxSizing: "border-box", color: CORES.texto, fontFamily: FONTES.corpo }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 12 }}>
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

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        padding: "7px 12px",
        borderRadius: 999,
        border: ativo ? "1px solid transparent" : `1px solid ${CORES.borda}`,
        background: ativo ? destaque().forte : "transparent",
        color: ativo ? "#fff" : CORES.textoSecundario,
        cursor: "pointer",
        fontWeight: 600,
        whiteSpace: "nowrap",
        fontFamily: FONTES.corpo,
      }}
    >
      {children}
    </button>
  );
}

function Numero({ titulo, valor, cor }: { titulo: string; valor: ReactNode; cor?: string }) {
  return (
    <div style={{ ...estiloCartaoVidro, padding: "12px 14px" }}>
      <p style={{ margin: 0, fontSize: 11, color: CORES.textoSecundario, textTransform: "uppercase", letterSpacing: "0.08em" }}>{titulo}</p>
      <p style={{ margin: "4px 0 0", fontSize: 24, fontWeight: 900, color: cor ?? CORES.texto, fontFamily: FONTES.titulo }}>{valor}</p>
    </div>
  );
}

function SeloResultado({ a }: { a: { aprovado: boolean | null; nota: number | null } }) {
  const ok = !!a.aprovado;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, color: ok ? "#22c55e" : "#f59e0b", background: ok ? "rgba(34,197,94,0.10)" : "rgba(245,158,11,0.12)", border: `1px solid ${ok ? "rgba(34,197,94,0.35)" : "rgba(245,158,11,0.35)"}` }}>
      {nota(a.nota)} · {ok ? "Aprovado" : "Precisa de reforço"}
    </span>
  );
}

// ---------------- Avaliações ----------------

function DetalheAvaliacao({ id, aoFechar, aoMudar }: { id: string; aoFechar: () => void; aoMudar: () => void }) {
  const [a, setA] = useState<Avaliacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [obs, setObs] = useState("");
  const [liberar, setLiberar] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    apiEscola<Avaliacao>(`/avaliacoes/${id}`)
      .then((d) => {
        setA(d);
        setObs(d.observacaoSupervisor ?? "");
        setLiberar(d.liberadaCliente);
      })
      .catch((e) => setErro(e.message));
  }, [id]);

  const validar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      const d = await apiEscola<Avaliacao>(`/avaliacoes/${id}/validar`, json("POST", { observacao: obs.trim() || undefined, liberarCliente: liberar }));
      setA({ ...d, questoes: a?.questoes });
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Avaliação" aoFechar={aoFechar} largura={700}>
      {!a ? (
        <p style={{ fontSize: 13, color: erro ? "#f87171" : CORES.textoSecundario }}>{erro ?? "Carregando..."}</p>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 17, fontWeight: 800 }}>{a.colaboradorNome}</span>
            <SeloResultado a={a} />
          </div>
          <p style={{ margin: "4px 0 14px", fontSize: 13, color: CORES.textoSecundario }}>
            {a.condominioNome}
            {a.postoNome ? ` · ${a.postoNome}` : ""} · {a.areaNome} · {a.acertos}/{a.total} certas · {dataHoraBr(a.concluidaEm)}
          </p>

          <div style={{ ...estiloCartaoVidro, padding: "12px 14px", marginBottom: 14 }}>
            <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700 }}>Validação do supervisor</p>
            {a.validadoEm && (
              <p style={{ margin: "0 0 8px", fontSize: 12, color: "#22c55e" }}>
                ✔ Validada por {a.validadoPorNome} em {dataHoraBr(a.validadoEm)}
              </p>
            )}
            <span style={rotulo}>Observação (opcional)</span>
            <textarea style={areaTexto} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={1000} placeholder="Ex.: conhece bem os procedimentos de acesso; reforçar regras da piscina." />
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "10px 0", cursor: "pointer" }}>
              <input type="checkbox" checked={liberar} onChange={(e) => setLiberar(e.target.checked)} style={{ width: 16, height: 16, accentColor: STATUS.acao }} />
              Liberar esta observação para o cliente (Portal do Cliente)
            </label>
            {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "0 0 8px" }}>{erro}</p>}
            <button type="button" disabled={salvando} onClick={validar} style={{ ...estiloBotaoAcao, height: 40, padding: "0 18px", fontSize: 13, opacity: salvando ? 0.6 : 1 }}>
              {salvando ? "Salvando..." : a.validadoEm ? "Salvar validação" : "✔ Validar avaliação"}
            </button>
          </div>

          <p style={{ fontSize: 14, fontWeight: 700, margin: "0 0 8px" }}>Respostas</p>
          {(a.questoes ?? []).map((q, i) => {
            const acertou = q.resposta === q.correta;
            return (
              <div key={i} style={{ padding: "10px 0", borderBottom: `1px solid ${CORES.bordaSuave}` }}>
                <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 700 }}>
                  {acertou ? "✅" : "❌"} {i + 1}. {q.enunciado}
                </p>
                {q.alternativas.map((alt, j) => (
                  <p key={j} style={{ margin: "2px 0", fontSize: 12, color: j === q.correta ? "#22c55e" : j === q.resposta ? "#f87171" : CORES.textoSecundario }}>
                    {LETRAS[j]}) {alt}
                    {j === q.correta ? " — certa" : j === q.resposta ? " — resposta dada" : ""}
                  </p>
                ))}
              </div>
            );
          })}
        </>
      )}
    </Janela>
  );
}

function Avaliacoes({ condominios, idInicial }: { condominios: CondominioEscola[]; idInicial: string | null }) {
  const [condominioId, setCondominioId] = useState("");
  const [de, setDe] = useState(diasAtras(29));
  const [ate, setAte] = useState(hojeBrasilia());
  const [resultado, setResultado] = useState("TODAS");
  const [dados, setDados] = useState<{ resumo: ResumoAvaliacoes; avaliacoes: Avaliacao[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<string | null>(idInicial);
  const [busca, setBusca] = useState("");

  const carregar = useCallback(() => {
    const q = new URLSearchParams({ de, ate, resultado });
    if (condominioId) q.set("condominioId", condominioId);
    apiEscola<{ resumo: ResumoAvaliacoes; avaliacoes: Avaliacao[] }>(`/avaliacoes?${q.toString()}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [condominioId, de, ate, resultado]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (dados?.avaliacoes ?? []).filter((a) => !t || a.colaboradorNome.toLowerCase().includes(t) || a.condominioNome.toLowerCase().includes(t));
  }, [dados, busca]);

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
        <div>
          <span style={rotulo}>Condomínio</span>
          <select style={{ ...campo, minWidth: 220 }} value={condominioId} onChange={(e) => setCondominioId(e.target.value)}>
            <option value="">Todos</option>
            {condominios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span style={rotulo}>De</span>
          <input type="date" style={campo} value={de} max={ate} onChange={(e) => setDe(e.target.value)} />
        </div>
        <div>
          <span style={rotulo}>Até</span>
          <input type="date" style={campo} value={ate} min={de} onChange={(e) => setAte(e.target.value)} />
        </div>
        <input style={{ ...campo, flex: "1 1 200px" }} placeholder={limpo("🔍 Buscar colaborador")} value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 12 }}>
        <Chip ativo={resultado === "TODAS"} onClick={() => setResultado("TODAS")}>Todas</Chip>
        <Chip ativo={resultado === "APROVADOS"} onClick={() => setResultado("APROVADOS")}>Aprovados</Chip>
        <Chip ativo={resultado === "REFORCO"} onClick={() => setResultado("REFORCO")}>Precisa de reforço</Chip>
        <Chip ativo={resultado === "PENDENTES_VALIDACAO"} onClick={() => setResultado("PENDENTES_VALIDACAO")}>Falta validar</Chip>
      </div>
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {dados && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 14 }}>
            <Numero titulo="Provas" valor={dados.resumo.total} />
            <Numero titulo="Aprovados" valor={dados.resumo.aprovados} cor="#22c55e" />
            <Numero titulo="Reforço" valor={dados.resumo.reforco} cor={dados.resumo.reforco ? "#f59e0b" : undefined} />
            <Numero titulo="Média" valor={nota(dados.resumo.media)} />
            <Numero titulo="Falta validar" valor={dados.resumo.pendentesValidacao} cor={dados.resumo.pendentesValidacao ? "#f59e0b" : undefined} />
          </div>
          {lista.length === 0 ? (
            <div style={{ ...estiloCartaoVidro, padding: "1.6rem", textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>Nenhuma prova neste período.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {lista.map((a) => (
                <button key={a.id} type="button" onClick={() => setAberta(a.id)} style={{ ...estiloCartaoVidro, padding: "12px 14px", textAlign: "left", cursor: "pointer", color: CORES.texto, fontFamily: FONTES.corpo }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{a.colaboradorNome}</span>
                    <SeloResultado a={a} />
                    {!a.validadoEm && <span style={{ fontSize: 11, color: "#f59e0b" }}>● falta validar</span>}
                    {a.liberadaCliente && <span style={{ fontSize: 11, color: "#60a5fa" }}>● observação liberada ao cliente</span>}
                  </div>
                  <span style={{ display: "block", fontSize: 12, color: CORES.textoSecundario, marginTop: 4 }}>
                    {a.condominioNome} · {a.areaNome} · {a.acertos}/{a.total} certas · {dataHoraBr(a.concluidaEm)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {aberta && <DetalheAvaliacao id={aberta} aoFechar={() => setAberta(null)} aoMudar={carregar} />}
    </div>
  );
}

// ---------------- Questões (Master) ----------------

interface FormQuestao {
  id?: string;
  condominioId: string;
  area: AreaEscola;
  enunciado: string;
  alternativas: string[];
  correta: number;
  fonte: string;
}

function EditarQuestao({ inicial, condominios, aoFechar, aoSalvar }: { inicial: FormQuestao; condominios: CondominioEscola[]; aoFechar: () => void; aoSalvar: () => void }) {
  const [f, setF] = useState<FormQuestao>(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const mudar = (p: Partial<FormQuestao>) => setF((x) => ({ ...x, ...p }));

  const salvar = async (aprovar: boolean) => {
    const alternativas = f.alternativas.map((a) => a.trim());
    if (!f.enunciado.trim()) return setErro("Escreva a pergunta.");
    if (alternativas.filter(Boolean).length < 2) return setErro("Preencha pelo menos 2 alternativas.");
    if (!alternativas[f.correta]) return setErro("Marque a alternativa correta (ela precisa estar preenchida).");
    // Tira alternativas vazias mantendo a correta no lugar certo.
    const usadas = alternativas.map((a, i) => ({ a, i })).filter((x) => x.a);
    const correta = usadas.findIndex((x) => x.i === f.correta);
    setSalvando(true);
    setErro(null);
    try {
      const corpo = {
        condominioId: f.condominioId || undefined,
        area: f.area,
        enunciado: f.enunciado.trim(),
        alternativas: usadas.map((x) => x.a),
        correta,
        fonte: f.fonte.trim() || undefined,
        ...(aprovar ? { status: "APROVADA" } : {}),
      };
      if (f.id) await apiEscola(`/questoes/${f.id}`, json("PATCH", corpo));
      else await apiEscola(`/questoes`, json("POST", corpo));
      aoSalvar();
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={f.id ? "Editar questão" : "Nova questão"} aoFechar={aoFechar}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
        <div>
          <span style={rotulo}>Vale para</span>
          <select style={{ ...campo, width: "100%" }} value={f.condominioId} onChange={(e) => mudar({ condominioId: e.target.value })}>
            <option value="">Geral Ulrik (todos os condomínios)</option>
            {condominios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <span style={rotulo}>Área</span>
          <select style={{ ...campo, width: "100%" }} value={f.area} onChange={(e) => mudar({ area: e.target.value as AreaEscola })}>
            {(Object.keys(AREA_NOME) as AreaEscola[]).map((a) => (
              <option key={a} value={a}>
                {AREA_NOME[a]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <span style={{ ...rotulo, marginTop: 12 }}>Pergunta</span>
      <textarea style={areaTexto} value={f.enunciado} onChange={(e) => mudar({ enunciado: e.target.value })} maxLength={600} />
      <span style={{ ...rotulo, marginTop: 12 }}>Alternativas (marque a correta)</span>
      {f.alternativas.map((a, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
          <input type="radio" name="correta" checked={f.correta === i} onChange={() => mudar({ correta: i })} style={{ width: 18, height: 18, accentColor: "#22c55e" }} />
          <b style={{ width: 16, color: CORES.textoSecundario }}>{LETRAS[i]}</b>
          <input style={{ ...campo, flex: 1 }} value={a} maxLength={300} onChange={(e) => mudar({ alternativas: f.alternativas.map((x, j) => (j === i ? e.target.value : x)) })} />
        </div>
      ))}
      {f.alternativas.length < 5 && (
        <button type="button" onClick={() => mudar({ alternativas: [...f.alternativas, ""] })} style={{ background: "none", border: "none", color: CORES.textoSecundario, textDecoration: "underline", fontSize: 12, cursor: "pointer" }}>
          ＋ alternativa
        </button>
      )}
      <span style={{ ...rotulo, marginTop: 12 }}>Fonte (trecho do regimento ou da norma)</span>
      <textarea style={{ ...areaTexto, height: 60 }} value={f.fonte} onChange={(e) => mudar({ fonte: e.target.value })} maxLength={1000} placeholder="Ex.: Regimento interno, art. 12 — horário de uso da piscina." />
      {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "10px 0 0" }}>{erro}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", marginTop: 14 }}>
        <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}>
          Voltar
        </button>
        <button type="button" disabled={salvando} onClick={() => salvar(false)} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}>
          Salvar
        </button>
        <button type="button" disabled={salvando} onClick={() => salvar(true)} style={{ ...estiloBotaoAcao, height: 40, padding: "0 18px", fontSize: 13, opacity: salvando ? 0.6 : 1 }}>
          Salvar e aprovar
        </button>
      </div>
    </Janela>
  );
}

function Questoes({ condominios, gerais, aoMudar }: { condominios: CondominioEscola[]; gerais: number; aoMudar: () => void }) {
  const [filtroCond, setFiltroCond] = useState("");
  const [status, setStatus] = useState<StatusQuestao | "TODAS" | "">("");
  const [dados, setDados] = useState<{ contagem: Record<string, number>; questoes: Questao[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<FormQuestao | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(() => {
    const q = new URLSearchParams();
    if (filtroCond) q.set("condominioId", filtroCond);
    if (status) q.set("status", status);
    apiEscola<{ contagem: Record<string, number>; questoes: Questao[] }>(`/questoes?${q.toString()}`)
      .then((d) => {
        setDados(d);
        setMarcadas([]);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [filtroCond, status]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const mudarStatus = async (ids: string[], novo: StatusQuestao) => {
    if (!ids.length) return;
    setOcupado(true);
    try {
      await apiEscola(`/questoes/status`, json("PATCH", { ids, status: novo }));
      carregar();
      aoMudar();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async (q: Questao) => {
    if (!confirm("Excluir esta questão? As provas já feitas não mudam.")) return;
    try {
      await apiEscola(`/questoes/${q.id}`, { method: "DELETE" });
      carregar();
      aoMudar();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const vazio: FormQuestao = { condominioId: filtroCond && filtroCond !== "GERAL" ? filtroCond : "", area: "TODAS", enunciado: "", alternativas: ["", "", "", ""], correta: 0, fonte: "" };
  const rascunhosVisiveis = (dados?.questoes ?? []).filter((q) => q.status === "RASCUNHO");

  return (
    <div>
      <div style={{ ...estiloCartaoVidro, padding: "12px 14px", marginBottom: 12, fontSize: 13, color: CORES.textoSecundario }}>
        As questões entram na prova <b>só depois de aprovadas</b>. A prova sorteia até 10 questões da área do colaborador, metade do regimento do condomínio e metade das normas gerais da Ulrik. Cada área precisa de pelo menos 5 questões aprovadas.
        <span style={{ display: "block", marginTop: 4 }}>Questões gerais aprovadas: <b>{gerais}</b>.</span>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 10 }}>
        <div>
          <span style={rotulo}>Vale para</span>
          <select style={{ ...campo, minWidth: 240 }} value={filtroCond} onChange={(e) => setFiltroCond(e.target.value)}>
            <option value="">Todos</option>
            <option value="GERAL">Geral Ulrik</option>
            {condominios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
        <button type="button" onClick={() => setEditando(vazio)} style={{ ...estiloBotaoAcao, height: 40, padding: "0 18px", fontSize: 13 }}>
          ＋ Nova questão
        </button>
      </div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 10 }}>
        <Chip ativo={status === ""} onClick={() => setStatus("")}>Em uso e rascunhos</Chip>
        {(["RASCUNHO", "APROVADA", "ARQUIVADA"] as StatusQuestao[]).map((s) => (
          <Chip key={s} ativo={status === s} onClick={() => setStatus(s)}>
            {STATUS_QUESTAO_NOME[s]} · {dados?.contagem[s] ?? 0}
          </Chip>
        ))}
        <Chip ativo={status === "TODAS"} onClick={() => setStatus("TODAS")}>Todas</Chip>
      </div>
      {rascunhosVisiveis.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <label style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={marcadas.length > 0 && marcadas.length === rascunhosVisiveis.length}
              onChange={(e) => setMarcadas(e.target.checked ? rascunhosVisiveis.map((q) => q.id) : [])}
              style={{ width: 16, height: 16, accentColor: STATUS.acao }}
            />
            Marcar todos os rascunhos ({rascunhosVisiveis.length})
          </label>
          <button type="button" disabled={!marcadas.length || ocupado} onClick={() => mudarStatus(marcadas, "APROVADA")} style={{ ...estiloBotaoAcao, height: 36, padding: "0 14px", fontSize: 12, opacity: marcadas.length ? 1 : 0.5, background: "#16a34a", boxShadow: "none" }}>
            <Emoji>✅ </Emoji>Aprovar marcadas ({marcadas.length})
          </button>
        </div>
      )}
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {dados && dados.questoes.length === 0 && (
        <div style={{ ...estiloCartaoVidro, padding: "1.6rem", textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>
          Nenhuma questão aqui. Mande o regimento do condomínio e as normas da Ulrik para o Claude montar os rascunhos, ou crie em "＋ Nova questão".
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {(dados?.questoes ?? []).map((q) => (
          <div key={q.id} style={{ ...estiloCartaoVidro, padding: "12px 14px", opacity: q.status === "ARQUIVADA" ? 0.6 : 1 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
              {q.status === "RASCUNHO" && (
                <input type="checkbox" checked={marcadas.includes(q.id)} onChange={() => setMarcadas((m) => (m.includes(q.id) ? m.filter((x) => x !== q.id) : [...m, q.id]))} style={{ width: 16, height: 16, accentColor: STATUS.acao }} />
              )}
              <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, color: q.status === "APROVADA" ? "#22c55e" : q.status === "RASCUNHO" ? "#f59e0b" : CORES.textoSecundario, border: `1px solid ${CORES.borda}` }}>
                {STATUS_QUESTAO_NOME[q.status]}
              </span>
              <span style={{ fontSize: 12, color: CORES.textoSecundario }}>
                {q.condominioNome} · {AREA_NOME[q.area]}
              </span>
            </div>
            <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 700 }}>{q.enunciado}</p>
            {q.alternativas.map((a, j) => (
              <p key={j} style={{ margin: "2px 0", fontSize: 13, color: j === q.correta ? "#22c55e" : CORES.textoSecundario, fontWeight: j === q.correta ? 700 : 400 }}>
                {LETRAS[j]}) {a}
                {j === q.correta ? " ✔" : ""}
              </p>
            ))}
            {q.fonte && <p style={{ margin: "6px 0 0", fontSize: 12, color: CORES.textoMuted }}><Emoji>📖 </Emoji>{q.fonte}</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {q.status !== "APROVADA" && (
                <button type="button" disabled={ocupado} onClick={() => mudarStatus([q.id], "APROVADA")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12, color: "#22c55e" }}>
                  <Emoji>✅ </Emoji>Aprovar
                </button>
              )}
              <button type="button" onClick={() => setEditando({ id: q.id, condominioId: q.condominioId ?? "", area: q.area, enunciado: q.enunciado, alternativas: [...q.alternativas], correta: q.correta, fonte: q.fonte ?? "" })} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
                <Emoji>✏️ </Emoji>Editar
              </button>
              {q.status !== "ARQUIVADA" ? (
                <button type="button" disabled={ocupado} onClick={() => mudarStatus([q.id], "ARQUIVADA")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
                  <Emoji>🗄 </Emoji>Arquivar
                </button>
              ) : (
                <button type="button" disabled={ocupado} onClick={() => mudarStatus([q.id], "RASCUNHO")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
                  ↩ Voltar a rascunho
                </button>
              )}
              <button type="button" onClick={() => excluir(q)} style={{ background: "none", border: "none", color: "#f87171", fontSize: 12, cursor: "pointer", textDecoration: "underline" }}>
                Excluir
              </button>
            </div>
          </div>
        ))}
      </div>
      {editando && (
        <EditarQuestao
          inicial={editando}
          condominios={condominios}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            carregar();
            aoMudar();
          }}
        />
      )}
    </div>
  );
}

// ---------------- QR Codes (Master) ----------------

function QrCodes({ condominios, gerais }: { condominios: CondominioEscola[]; gerais: number }) {
  const [aberto, setAberto] = useState<{ nome: string; imagem: string; url: string } | null>(null);
  const [carregando, setCarregando] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const abrir = async (c: CondominioEscola) => {
    setCarregando(c.id);
    try {
      const d = await apiEscola<{ imagem: string; url: string; condominioNome: string }>(`/qrcode/${c.id}`);
      setAberto({ nome: d.condominioNome, imagem: d.imagem, url: d.url });
    } catch (e: any) {
      alert(e.message);
    } finally {
      setCarregando(null);
    }
  };

  const imprimir = () => {
    if (!aberto) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>Escola Ulrik — ${aberto.nome}</title></head><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh"><img src="${aberto.imagem}" style="max-width:90%;max-height:95vh" onload="window.print()" /></body></html>`);
    w.document.close();
  };

  const lista = condominios.filter((c) => !busca.trim() || c.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  return (
    <div>
      <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 10px" }}>
        Um QR Code por condomínio. O colaborador lê com a câmera do celular, escolhe o nome na lista do posto e faz a prova — sem login.
      </p>
      <input style={{ ...campo, width: "100%", maxWidth: 360, marginBottom: 10 }} placeholder={limpo("🔍 Buscar condomínio")} value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
        {lista.map((c) => {
          const pronto = c.questoesAprovadas + gerais >= 5;
          return (
            <div key={c.id} style={{ ...estiloCartaoVidro, padding: "12px 14px" }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>{c.nome}</p>
              <p style={{ margin: "4px 0 10px", fontSize: 12, color: pronto ? CORES.textoSecundario : "#f59e0b" }}>
                {c.questoesAprovadas} questão(ões) do condomínio + {gerais} gerais · {c.provas} prova(s)
                {!pronto && " · ainda sem prova suficiente"}
              </p>
              <button type="button" disabled={carregando === c.id} onClick={() => abrir(c)} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
                {carregando === c.id ? "Gerando..." : limpo("🔳 Ver QR Code")}
              </button>
            </div>
          );
        })}
      </div>
      {aberto && (
        <Janela titulo={`QR Code — ${aberto.nome}`} aoFechar={() => setAberto(null)} largura={480}>
          <img src={aberto.imagem} alt="QR Code da Escola Ulrik" style={{ width: "100%", borderRadius: 12 }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <a href={aberto.imagem} download={`Escola Ulrik - ${aberto.nome}.png`} style={{ ...estiloBotaoAcao, height: 40, padding: "0 16px", fontSize: 13, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              <Emoji>⬇ </Emoji>Baixar PNG
            </a>
            <button type="button" onClick={imprimir} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}>
              <Emoji>🖨 </Emoji>Imprimir
            </button>
            <a href={aberto.url} target="_blank" rel="noreferrer" style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              Abrir a prova
            </a>
          </div>
        </Janela>
      )}
    </div>
  );
}

// ---------------- Página ----------------

export default function EscolaUlrik() {
  const location = useLocation();
  const navigate = useNavigate();
  const idAvaliacao = new URLSearchParams(location.search).get("avaliacao");
  const [avaliacaoInicial] = useState(idAvaliacao);
  const [acesso, setAcesso] = useState<{ acesso: boolean; master: boolean } | null>(null);
  const [aba, setAba] = useState<Aba>("avaliacoes");
  const [cond, setCond] = useState<{ gerais: number; condominios: CondominioEscola[] } | null>(null);

  const carregarCond = useCallback(() => {
    apiEscola<{ gerais: number; condominios: CondominioEscola[] }>("/condominios").then(setCond).catch(() => setCond({ gerais: 0, condominios: [] }));
  }, []);

  useEffect(() => {
    apiEscola<{ acesso: boolean; master: boolean }>("/acesso")
      .then((a) => {
        setAcesso(a);
        if (a.acesso) carregarCond();
      })
      .catch(() => setAcesso({ acesso: false, master: false }));
  }, [carregarCond]);

  useEffect(() => {
    if (idAvaliacao) navigate("/escola", { replace: true });
  }, [idAvaliacao, navigate]);

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2.5rem 1.5rem", minWidth: 0, color: CORES.texto, fontFamily: FONTES.corpo }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
            <p className="uz-titulo" style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Escola Ulrik</p>
            <span className="uz-selo-modulo" style={{ fontSize: 11, fontWeight: 700, color: "#a78bfa", background: "rgba(167,139,250,0.12)", border: "1px solid rgba(167,139,250,0.3)", borderRadius: 999, padding: "3px 10px" }}>🎓 ZellarHub</span>
          </div>
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 14px", fontFamily: FONTES.corpo }}>
            Provas dos colaboradores sobre o regimento de cada condomínio e as normas da Ulrik. Aprovado com nota 7 ou mais.
          </p>
          {acesso && !acesso.acesso ? (
            <p style={{ fontSize: 14, color: CORES.textoSecundario }}>Você não tem acesso à Escola Ulrik.</p>
          ) : !acesso || !cond ? (
            <p style={{ fontSize: 14, color: CORES.textoSecundario }}>Carregando...</p>
          ) : (
            <>
              <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 16, alignItems: "center" }}>
                <Chip ativo={aba === "avaliacoes"} onClick={() => setAba("avaliacoes")}><Emoji>📝 </Emoji>Avaliações</Chip>
                {acesso.master && <Chip ativo={aba === "questoes"} onClick={() => setAba("questoes")}><Emoji>❓ </Emoji>Questões</Chip>}
                {acesso.master && <Chip ativo={aba === "qrcodes"} onClick={() => setAba("qrcodes")}><Emoji>🔳 </Emoji>QR Codes</Chip>}
                <span style={{ marginLeft: "auto" }}>
                  <AvisosCelular />
                </span>
              </div>
              {aba === "avaliacoes" && <Avaliacoes condominios={cond.condominios} idInicial={avaliacaoInicial} />}
              {aba === "questoes" && acesso.master && <Questoes condominios={cond.condominios} gerais={cond.gerais} aoMudar={carregarCond} />}
              {aba === "qrcodes" && acesso.master && <QrCodes condominios={cond.condominios} gerais={cond.gerais} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
