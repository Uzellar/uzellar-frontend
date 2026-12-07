import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import NavAdmin from "../components/NavAdmin";
import { CORES, FONTES, estiloBotaoPrimario, estiloBotaoSecundario, estiloCartaoVidro } from "../theme";
import { ehAdminMaster } from "../lib/api";
import { apiRh, dataBr, dataHoraBr, hojeBrasilia, json } from "../lib/rh";
import {
  COR_CONTATO,
  COR_ETAPA,
  NOMES_NUMEROS,
  apiRecrutamento,
  type CandidatoDetalhe,
  type CandidatoLista,
  type Etapa,
  type MensagemPronta,
  type Modelo,
  type OpcoesRecrutamento,
  type Painel,
  type PessoaBusca,
  type Semana,
  type StatusContato,
  type VagaRecrutamento,
} from "../lib/recrutamento";

// PORTAL DE RH — RECRUTAMENTO (Ulrik Talentos), Fase 1 (12/2026).
// Só perfil RH e Administrador Master (Filipi e Eder). O candidato entra
// numa vaga da Gestão de vagas (depois da aprovação), passa pelo funil
// (Triagem → Entrevista RH → Entrevista gestor → Proposta → Admissão →
// Contratado) e cada movimento fica no histórico. "Informar contratado na
// vaga" usa o fluxo da Gestão de vagas (avisa o supervisor).

type Aba = "painel" | "funil" | "candidatos" | "vagas" | "semana" | "mensagens";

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
const titulo2: CSSProperties = { fontSize: 13, fontWeight: 700, color: CORES.texto, margin: "0 0 10px", fontFamily: FONTES.corpo };
const ESTILO_ERRO: CSSProperties = { fontSize: 13, color: CORES.vermelho, margin: "8px 0", fontFamily: FONTES.corpo };

function saudacao() {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false })) % 24;
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

function Cartao({ children, estilo }: { children: ReactNode; estilo?: CSSProperties }) {
  return <div style={{ ...estiloCartaoVidro, padding: "1rem 1.1rem", ...estilo }}>{children}</div>;
}

function Numero({ rotulo: r, valor, cor, nota }: { rotulo: string; valor: ReactNode; cor?: string; nota?: string }) {
  return (
    <Cartao estilo={{ flex: "1 1 150px", minWidth: 140 }}>
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "0 0 6px", fontFamily: FONTES.corpo }}>{r}</p>
      <p style={{ fontSize: 26, fontWeight: 900, margin: 0, color: cor ?? CORES.texto, fontFamily: FONTES.titulo }}>{valor}</p>
      {nota && <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "4px 0 0", fontFamily: FONTES.corpo }}>{nota}</p>}
    </Cartao>
  );
}

function Chip({ cor, children }: { cor: string; children: ReactNode }) {
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap", color: cor, background: `${cor}1f`, border: `1px solid ${cor}55` }}>
      {children}
    </span>
  );
}

function Estrelas({ valor, aoMudar }: { valor: number | null; aoMudar?: (v: number) => void }) {
  return (
    <span style={{ whiteSpace: "nowrap" }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          onClick={aoMudar ? (e) => (e.stopPropagation(), aoMudar(valor === n ? 0 : n)) : undefined}
          style={{ cursor: aoMudar ? "pointer" : "default", color: (valor ?? 0) >= n ? "#fbbf24" : "rgba(255,255,255,0.18)", fontSize: aoMudar ? 20 : 12 }}
          title={aoMudar ? `${n} de 5` : undefined}
        >
          ★
        </span>
      ))}
    </span>
  );
}

function Janela({ titulo, aoFechar, children, largura = 620, lateral = false }: { titulo: string; aoFechar: () => void; children: ReactNode; largura?: number; lateral?: boolean }) {
  return (
    <div
      onClick={aoFechar}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.65)",
        zIndex: 1000,
        display: "flex",
        alignItems: lateral ? "stretch" : "flex-start",
        justifyContent: lateral ? "flex-end" : "center",
        padding: lateral ? 0 : "4vh 12px",
        overflowY: "auto",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          ...estiloCartaoVidro,
          background: CORES.superficie,
          width: "100%",
          maxWidth: largura,
          padding: "1.3rem",
          boxSizing: "border-box",
          ...(lateral ? { borderRadius: 0, minHeight: "100vh", overflowY: "auto", maxHeight: "100vh" } : {}),
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 12 }}>
          <p style={{ fontSize: 18, fontWeight: 800, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo }}>{titulo}</p>
          <button type="button" onClick={aoFechar} style={{ background: "none", border: "none", color: CORES.textoSecundario, fontSize: 24, cursor: "pointer" }} aria-label="Fechar">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function rotuloVaga(v: { numero: number; funcao: string; postoNome: string }) {
  return `#${v.numero} · ${v.funcao} — ${v.postoNome}`;
}

function linkWhats(telefone: string) {
  const d = telefone.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}

// ============================================================ Novo candidato
function NovoCandidato({
  opcoes,
  vagas,
  vagaInicial,
  aoFechar,
  aoCriar,
}: {
  opcoes: OpcoesRecrutamento;
  vagas: VagaRecrutamento[];
  vagaInicial: string;
  aoFechar: () => void;
  aoCriar: (c: CandidatoDetalhe) => void;
}) {
  const [vagaId, setVagaId] = useState(vagaInicial);
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [origem, setOrigem] = useState("");
  const [avaliacao, setAvaliacao] = useState(0);
  const [observacao, setObservacao] = useState("");
  const [pessoa, setPessoa] = useState<PessoaBusca | null>(null);
  const [sugestoes, setSugestoes] = useState<PessoaBusca[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  // Banco de talentos: procura quem já foi cadastrado pelo nome/telefone.
  useEffect(() => {
    if (pessoa) return;
    const termo = nome.trim().length >= 3 ? nome : telefone.replace(/\D/g, "").length >= 6 ? telefone : "";
    if (!termo) {
      setSugestoes([]);
      return;
    }
    const t = window.setTimeout(() => {
      apiRecrutamento<PessoaBusca[]>(`/pessoas?busca=${encodeURIComponent(termo)}`)
        .then(setSugestoes)
        .catch(() => setSugestoes([]));
    }, 350);
    return () => window.clearTimeout(t);
  }, [nome, telefone, pessoa]);

  const salvar = async () => {
    setErro(null);
    if (!vagaId) return setErro("Escolha a vaga.");
    if (!pessoa && !nome.trim()) return setErro("Informe o nome.");
    if (!pessoa && !telefone.trim() && !email.trim()) return setErro("Informe o telefone ou o e-mail.");
    setSalvando(true);
    try {
      const corpo: Record<string, unknown> = { vagaId };
      if (pessoa) corpo.pessoaId = pessoa.id;
      else Object.assign(corpo, { nome, telefone: telefone || undefined, email: email || undefined, origem: origem || undefined });
      if (avaliacao) corpo.avaliacao = avaliacao;
      if (observacao.trim()) corpo.observacao = observacao.trim();
      const c = await apiRecrutamento<CandidatoDetalhe>("/candidaturas", json("POST", corpo));
      aoCriar(c);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Novo candidato" aoFechar={aoFechar} largura={600}>
      <div style={{ marginBottom: 12 }}>
        <label style={rotulo}>Vaga *</label>
        <select style={campo} value={vagaId} onChange={(e) => setVagaId(e.target.value)}>
          <option value="">Escolha a vaga...</option>
          {vagas.map((v) => (
            <option key={v.id} value={v.id}>
              {rotuloVaga(v)}
            </option>
          ))}
        </select>
        {vagas.length === 0 && <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "6px 0 0" }}>Nenhuma vaga em andamento. As vagas vêm da Gestão de vagas, depois da aprovação.</p>}
      </div>

      {pessoa ? (
        <div style={{ border: "1px solid rgba(96,165,250,0.4)", background: "rgba(96,165,250,0.08)", borderRadius: 12, padding: "10px 12px", marginBottom: 12, fontSize: 13, color: CORES.texto }}>
          <strong>{pessoa.nome}</strong> · {pessoa.telefone || pessoa.email} · do banco de talentos ({pessoa.candidaturas} candidatura{pessoa.candidaturas === 1 ? "" : "s"})
          <button type="button" onClick={() => setPessoa(null)} style={{ marginLeft: 10, background: "none", border: "none", color: "#60a5fa", cursor: "pointer", fontWeight: 700 }}>
            trocar
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 12 }}>
            <div>
              <label style={rotulo}>Nome *</label>
              <input style={campo} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoFocus />
            </div>
            <div>
              <label style={rotulo}>Telefone (com DDD)</label>
              <input style={campo} value={telefone} onChange={(e) => setTelefone(e.target.value)} maxLength={30} inputMode="tel" placeholder="(11) 99999-9999" />
            </div>
            <div>
              <label style={rotulo}>E-mail</label>
              <input style={campo} value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} inputMode="email" />
            </div>
            <div>
              <label style={rotulo}>Origem</label>
              <select style={campo} value={origem} onChange={(e) => setOrigem(e.target.value)}>
                <option value="">Escolha...</option>
                {opcoes.origens.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>
          {sugestoes.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px" }}>Já cadastrado no banco de talentos? Toque para usar o cadastro:</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {sugestoes.slice(0, 5).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPessoa(p)}
                    style={{ textAlign: "left", background: "rgba(255,255,255,0.03)", border: `1px solid ${CORES.borda}`, borderRadius: 8, padding: "6px 10px", color: CORES.texto, cursor: "pointer", fontSize: 13 }}
                  >
                    {p.nome} · {p.telefone || p.email || "sem contato"} <span style={{ color: CORES.textoMuted }}>({p.candidaturas} candidatura{p.candidaturas === 1 ? "" : "s"})</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div style={{ marginBottom: 12 }}>
        <label style={rotulo}>Avaliação</label>
        <Estrelas valor={avaliacao} aoMudar={setAvaliacao} />
      </div>
      <div style={{ marginBottom: 12 }}>
        <label style={rotulo}>Observação</label>
        <textarea style={areaTexto} value={observacao} onChange={(e) => setObservacao(e.target.value)} maxLength={2000} />
      </div>
      {erro && <p style={ESTILO_ERRO}>{erro}</p>}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 18px" }}>
          Cancelar
        </button>
        <button type="button" onClick={salvar} disabled={salvando} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 20px", opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Salvando..." : "Incluir no funil"}
        </button>
      </div>
    </Janela>
  );
}

// ============================================================ Ficha do candidato
function Ficha({ id, opcoes, aoFechar, aoMudar }: { id: string; opcoes: OpcoesRecrutamento; aoFechar: () => void; aoMudar: () => void }) {
  const navigate = useNavigate();
  const [c, setC] = useState<CandidatoDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [obs, setObs] = useState("");
  const [adm, setAdm] = useState({ inicio: "", salario: "", escala: "" });
  const [editando, setEditando] = useState(false);
  const [dados, setDados] = useState({ nome: "", telefone: "", email: "", origem: "" });
  const [mensagem, setMensagem] = useState<MensagemPronta | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [contratado, setContratado] = useState<{ previsao: string; enviado: boolean } | null>(null);

  const carregar = useCallback(() => {
    apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`)
      .then((d) => {
        setC(d);
        setAdm(d.admissao);
        setDados({ nome: d.nome, telefone: d.telefoneDigitos, email: d.email ?? "", origem: d.origem ?? "" });
      })
      .catch((e) => setErro(e.message));
  }, [id]);
  useEffect(carregar, [carregar]);

  const alterar = async (corpo: Record<string, unknown>) => {
    setErro(null);
    setOcupado(true);
    try {
      const d = await apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`, json("PATCH", corpo));
      setC(d);
      setAdm(d.admissao);
      setDados({ nome: d.nome, telefone: d.telefoneDigitos, email: d.email ?? "", origem: d.origem ?? "" });
      aoMudar();
      return true;
    } catch (e: any) {
      setErro(e.message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const abrirMensagem = async (chave: string) => {
    setErro(null);
    try {
      const m = await apiRecrutamento<MensagemPronta>(`/candidaturas/${id}/mensagem`, json("POST", { chave }));
      setMensagem(m);
      setCopiado(false);
      carregar();
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    }
  };

  const informarContratado = async () => {
    if (!c?.vagaDetalhe || !contratado) return;
    setErro(null);
    setOcupado(true);
    try {
      await apiRh(
        `/vagas/${c.vagaDetalhe.id}/contratado`,
        json("POST", { contratadoNome: c.nome, contratadoTelefone: c.telefone || undefined, previsaoInicio: contratado.previsao }),
      );
      setContratado({ ...contratado, enviado: true });
      carregar();
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async () => {
    setOcupado(true);
    try {
      await apiRecrutamento(`/candidaturas/${id}`, { method: "DELETE" });
      aoMudar();
      aoFechar();
    } catch (e: any) {
      setErro(e.message);
      setOcupado(false);
    }
  };

  if (!c)
    return (
      <Janela titulo="Candidato" aoFechar={aoFechar} largura={560} lateral>
        <p style={{ fontSize: 13, color: erro ? CORES.vermelho : CORES.textoMuted }}>{erro ?? "Carregando..."}</p>
      </Janela>
    );

  const whats = linkWhats(c.telefoneDigitos);
  const mostrarAdmissao = c.etapa === "ADMISSAO" || c.etapa === "CONTRATADO";
  const vagaEmTriagem = c.vagaDetalhe?.status === "EM_TRIAGEM";

  return (
    <Janela titulo={c.nome} aoFechar={aoFechar} largura={560} lateral>
      <div style={{ opacity: ocupado ? 0.6 : 1, transition: "opacity 0.15s" }}>
        {/* Vaga */}
        {c.vagaDetalhe && (
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "-6px 0 12px", fontFamily: FONTES.corpo }}>
            Vaga {rotuloVaga(c.vagaDetalhe)} · {c.vagaDetalhe.escala} · {c.vagaDetalhe.horario}
            <br />
            Pedida por {c.vagaDetalhe.solicitanteNome} ·{" "}
            <button type="button" onClick={() => navigate(`/rh/vagas?id=${c.vagaDetalhe!.id}`)} style={{ background: "none", border: "none", color: "#60a5fa", cursor: "pointer", padding: 0, fontSize: 13 }}>
              abrir na Gestão de vagas
            </button>
          </p>
        )}
        {c.parado && (
          <div style={{ border: `1px solid ${CORES.vermelhoBorda}`, background: CORES.vermelhoSuave, borderRadius: 10, padding: "8px 12px", marginBottom: 12, fontSize: 13, color: CORES.texto }}>
            ⏰ Parado há {c.diasSemAtualizar} dias sem movimentação.
          </div>
        )}

        {/* Contato */}
        <Cartao estilo={{ marginBottom: 12 }}>
          {editando ? (
            <div style={{ display: "grid", gap: 10 }}>
              <input style={campo} value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} maxLength={120} placeholder="Nome" />
              <input style={campo} value={dados.telefone} onChange={(e) => setDados({ ...dados, telefone: e.target.value })} maxLength={30} placeholder="Telefone com DDD" />
              <input style={campo} value={dados.email} onChange={(e) => setDados({ ...dados, email: e.target.value })} maxLength={120} placeholder="E-mail" />
              <select style={campo} value={dados.origem} onChange={(e) => setDados({ ...dados, origem: e.target.value })}>
                <option value="">Origem...</option>
                {opcoes.origens.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setEditando(false)} style={{ ...estiloBotaoSecundario, height: 36, padding: "0 14px" }}>
                  Cancelar
                </button>
                <button type="button" onClick={async () => (await alterar(dados)) && setEditando(false)} style={{ ...estiloBotaoPrimario, height: 36, padding: "0 16px" }}>
                  Salvar dados
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 13, color: CORES.texto }}>
              <div style={{ display: "grid", gap: 4 }}>
                <span>📞 {c.telefone || "—"}</span>
                <span>✉️ {c.email || "—"}</span>
                <span style={{ color: CORES.textoSecundario }}>Origem: {c.origem || "não informada"}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                {whats && (
                  <a href={whats} target="_blank" rel="noreferrer" style={{ color: "#22c55e", fontSize: 13, fontWeight: 700 }}>
                    Abrir WhatsApp
                  </a>
                )}
                <button type="button" onClick={() => setEditando(true)} style={{ background: "none", border: "none", color: "#60a5fa", cursor: "pointer", padding: 0, fontSize: 13 }}>
                  Editar dados
                </button>
              </div>
            </div>
          )}
        </Cartao>

        {/* Avaliação, etapa e contato */}
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Avaliação</label>
          <Estrelas valor={c.avaliacao} aoMudar={(v) => alterar({ avaliacao: v })} />
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Etapa do funil</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {opcoes.etapas.map((e) => (
              <button
                key={e.valor}
                type="button"
                onClick={() => e.valor !== c.etapa && alterar({ etapa: e.valor })}
                style={{
                  fontSize: 12,
                  padding: "6px 10px",
                  borderRadius: 999,
                  cursor: "pointer",
                  border: `1px solid ${c.etapa === e.valor ? COR_ETAPA[e.valor] : CORES.borda}`,
                  background: c.etapa === e.valor ? `${COR_ETAPA[e.valor]}26` : "transparent",
                  color: c.etapa === e.valor ? COR_ETAPA[e.valor] : CORES.textoSecundario,
                  fontWeight: c.etapa === e.valor ? 700 : 500,
                }}
              >
                {e.rotulo}
              </button>
            ))}
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <label style={rotulo}>Status de contato</label>
          <select style={campo} value={c.statusContato} onChange={(e) => alterar({ statusContato: e.target.value })}>
            {opcoes.statusContato.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.rotulo}
              </option>
            ))}
          </select>
        </div>

        {/* Observação */}
        <div style={{ marginBottom: 14 }}>
          <label style={rotulo}>Nova observação</label>
          <textarea style={areaTexto} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={2000} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
            <button type="button" disabled={!obs.trim()} onClick={async () => (await alterar({ observacao: obs })) && setObs("")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 14px", opacity: obs.trim() ? 1 : 0.5 }}>
              Registrar observação
            </button>
          </div>
        </div>

        {/* Admissão */}
        {mostrarAdmissao && (
          <Cartao estilo={{ marginBottom: 14 }}>
            <p style={titulo2}>📋 Admissão</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 10 }}>
              <div>
                <label style={rotulo}>Data de início</label>
                <input type="date" style={campo} value={adm.inicio} onChange={(e) => setAdm({ ...adm, inicio: e.target.value })} />
              </div>
              <div>
                <label style={rotulo}>Salário</label>
                <input style={campo} value={adm.salario} onChange={(e) => setAdm({ ...adm, salario: e.target.value })} maxLength={40} placeholder="R$ 0,00" />
              </div>
              <div>
                <label style={rotulo}>Escala</label>
                <input style={campo} value={adm.escala} onChange={(e) => setAdm({ ...adm, escala: e.target.value })} maxLength={80} placeholder={c.vagaDetalhe?.escala ?? ""} />
              </div>
            </div>
            {(adm.inicio !== c.admissao.inicio || adm.salario !== c.admissao.salario || adm.escala !== c.admissao.escala) && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                <button
                  type="button"
                  onClick={() => alterar({ admissaoInicio: adm.inicio, admissaoSalario: adm.salario, admissaoEscala: adm.escala })}
                  style={{ ...estiloBotaoPrimario, height: 34, padding: "0 16px" }}
                >
                  Salvar admissão
                </button>
              </div>
            )}
            <p style={{ ...rotulo, marginTop: 4 }}>Checklist de admissão</p>
            <div style={{ display: "grid", gap: 6 }}>
              {c.checklist.map((i) => (
                <label key={i.chave} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: i.feito ? "#22c55e" : CORES.texto, cursor: "pointer" }}>
                  <input type="checkbox" checked={i.feito} onChange={(e) => alterar({ checklist: { item: i.chave, feito: e.target.checked } })} />
                  {i.nome}
                </label>
              ))}
            </div>
          </Cartao>
        )}

        {/* Mensagens */}
        <Cartao estilo={{ marginBottom: 14 }}>
          <p style={titulo2}>✉️ Mensagens</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" onClick={() => abrirMensagem("NOVA_ADMISSAO")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
              Nova admissão (DP)
            </button>
            <button type="button" onClick={() => abrirMensagem("DOCUMENTOS_PENDENTES")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
              Documentos pendentes (candidato)
            </button>
            <button type="button" onClick={() => abrirMensagem("CANCELAMENTO_ADMISSAO")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
              Cancelamento de admissão (DP)
            </button>
          </div>
          {c.etapa !== "ADMISSAO" && c.etapa !== "CONTRATADO" && (
            <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "8px 0 0" }}>A mensagem ao DP pede data de início, salário e escala (aparecem na etapa Admissão).</p>
          )}
        </Cartao>

        {/* Contratado → avisa o supervisor pela Gestão de vagas */}
        {c.etapa === "CONTRATADO" && c.vagaDetalhe && (
          <Cartao estilo={{ marginBottom: 14, border: "1px solid rgba(34,197,94,0.35)" }}>
            <p style={titulo2}>✅ Vaga #{c.vagaDetalhe.numero}</p>
            {vagaEmTriagem ? (
              contratado?.enviado ? (
                <p style={{ fontSize: 13, color: "#22c55e", margin: 0 }}>Contratado informado na vaga. O supervisor foi avisado.</p>
              ) : contratado ? (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 160px" }}>
                    <label style={rotulo}>Previsão de início</label>
                    <input type="date" style={campo} value={contratado.previsao} min={hojeBrasilia()} onChange={(e) => setContratado({ ...contratado, previsao: e.target.value })} />
                  </div>
                  <button type="button" disabled={!contratado.previsao} onClick={informarContratado} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 16px" }}>
                    Informar e avisar o supervisor
                  </button>
                </div>
              ) : (
                <>
                  <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 8px" }}>Informe na Gestão de vagas que {c.nome} foi contratado(a). O supervisor recebe o aviso, como hoje.</p>
                  <button type="button" onClick={() => setContratado({ previsao: c.admissao.inicio || "", enviado: false })} style={{ ...estiloBotaoPrimario, height: 36, padding: "0 16px" }}>
                    Informar contratado na vaga
                  </button>
                </>
              )
            ) : (
              <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: 0 }}>
                {c.vagaDetalhe.contratadoNome
                  ? `Na Gestão de vagas, o contratado informado é ${c.vagaDetalhe.contratadoNome}${c.vagaDetalhe.previsaoInicio ? ` (início ${dataBr(c.vagaDetalhe.previsaoInicio)})` : ""}.`
                  : "Para informar o contratado, a vaga precisa estar em triagem na Gestão de vagas."}
              </p>
            )}
          </Cartao>
        )}

        {erro && <p style={ESTILO_ERRO}>{erro}</p>}

        {c.outrasCandidaturas.length > 0 && (
          <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "0 0 12px" }}>
            Também está em: {c.outrasCandidaturas.map((o) => o.vaga).join(" · ")}
          </p>
        )}

        {/* Histórico */}
        <p style={titulo2}>🕘 Histórico</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
          {c.eventos.map((e) => (
            <div key={e.id} style={{ fontSize: 12, color: CORES.texto, borderLeft: `2px solid ${CORES.borda}`, paddingLeft: 10 }}>
              <div style={{ whiteSpace: "pre-wrap" }}>{e.texto}</div>
              <div style={{ color: CORES.textoMuted, fontSize: 11 }}>
                {dataHoraBr(e.criadoEm)}
                {e.usuarioNome ? ` · ${e.usuarioNome}` : ""}
              </div>
            </div>
          ))}
        </div>

        {ehAdminMaster() &&
          (confirmarExcluir ? (
            <div style={{ border: `1px solid ${CORES.vermelhoBorda}`, background: CORES.vermelhoSuave, borderRadius: 10, padding: "10px 12px", fontSize: 13, color: CORES.texto }}>
              Excluir {c.nome} desta vaga? O histórico desta candidatura será apagado e não dá para desfazer. O cadastro da pessoa continua no banco de talentos.
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button type="button" onClick={() => setConfirmarExcluir(false)} style={{ ...estiloBotaoSecundario, height: 32, padding: "0 12px" }}>
                  Não
                </button>
                <button type="button" onClick={excluir} style={{ ...estiloBotaoPrimario, height: 32, padding: "0 14px" }}>
                  Sim, excluir
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmarExcluir(true)} style={{ background: "none", border: "none", color: CORES.vermelho, cursor: "pointer", padding: 0, fontSize: 12 }}>
              Excluir candidato desta vaga
            </button>
          ))}
      </div>

      {mensagem && (
        <Janela titulo="Mensagem pronta" aoFechar={() => setMensagem(null)} largura={620}>
          {mensagem.avisos.map((a) => (
            <p key={a} style={{ fontSize: 13, color: "#f59e0b", margin: "0 0 8px" }}>
              ⚠️ {a}
            </p>
          ))}
          <p style={rotulo}>Para</p>
          <p style={{ fontSize: 14, color: CORES.texto, margin: "0 0 10px" }}>{mensagem.para || "—"}</p>
          <p style={rotulo}>Assunto</p>
          <p style={{ fontSize: 14, color: CORES.texto, margin: "0 0 10px" }}>{mensagem.assunto}</p>
          <p style={rotulo}>Texto</p>
          <pre style={{ whiteSpace: "pre-wrap", fontFamily: FONTES.corpo, fontSize: 13, color: CORES.texto, background: "rgba(255,255,255,0.03)", border: `1px solid ${CORES.borda}`, borderRadius: 10, padding: 12, margin: "0 0 12px" }}>
            {mensagem.corpo}
          </pre>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`${mensagem.assunto}\n\n${mensagem.corpo}`).then(() => setCopiado(true), () => setCopiado(false));
              }}
              style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px" }}
            >
              {copiado ? "Copiado ✓" : "Copiar texto"}
            </button>
            <a
              href={`mailto:${encodeURIComponent(mensagem.para)}?subject=${encodeURIComponent(mensagem.assunto)}&body=${encodeURIComponent(mensagem.corpo)}`}
              style={{ ...estiloBotaoPrimario, height: 40, padding: "0 18px", display: "inline-flex", alignItems: "center", textDecoration: "none" }}
            >
              Abrir no e-mail
            </a>
          </div>
          <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "10px 0 0" }}>O histórico registra que o e-mail foi aberto; o envio é feito no seu programa de e-mail.</p>
        </Janela>
      )}
    </Janela>
  );
}

// ============================================================ Cartão do funil
function CartaoCandidato({ c, aoAbrir, arrastavel }: { c: CandidatoLista; aoAbrir: () => void; arrastavel?: boolean }) {
  return (
    <div
      draggable={arrastavel}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", c.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={aoAbrir}
      style={{
        background: c.parado ? CORES.vermelhoSuave : "rgba(255,255,255,0.04)",
        border: `1px solid ${c.parado ? CORES.vermelhoBorda : CORES.borda}`,
        borderRadius: 10,
        padding: "8px 10px",
        cursor: "pointer",
        fontFamily: FONTES.corpo,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: CORES.texto }}>{c.nome}</span>
        <Estrelas valor={c.avaliacao} />
      </div>
      {c.vaga && <div style={{ fontSize: 11, color: CORES.textoSecundario, marginTop: 2 }}>{rotuloVaga(c.vaga)}</div>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6, alignItems: "center" }}>
        <Chip cor={COR_CONTATO[c.statusContato]}>{NOME_CONTATO_CURTO[c.statusContato]}</Chip>
        {c.parado && <span style={{ fontSize: 11, color: CORES.vermelho, fontWeight: 700 }}>⏰ {c.diasSemAtualizar} dias parado</span>}
      </div>
    </div>
  );
}

const NOME_CONTATO_CURTO: Record<StatusContato, string> = {
  AGUARDANDO: "Aguardando contato",
  CONTATO_1: "1º contato",
  CONTATO_2: "2º contato",
  CONTATO_3: "3º contato",
  NAO_ATENDEU: "Não atendeu",
  TEM_INTERESSE: "Tem interesse",
  SEM_INTERESSE: "Sem interesse",
  CONTATO_INCORRETO: "Contato incorreto",
};

// ============================================================ Página
export default function Recrutamento() {
  const [aba, setAba] = useState<Aba>("painel");
  const [opcoes, setOpcoes] = useState<OpcoesRecrutamento | null>(null);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [vagas, setVagas] = useState<VagaRecrutamento[]>([]);
  const [candidatos, setCandidatos] = useState<CandidatoLista[]>([]);
  const [semana, setSemana] = useState<Semana | null>(null);
  const [dataSemana, setDataSemana] = useState(hojeBrasilia());
  const [filtroVaga, setFiltroVaga] = useState("");
  const [busca, setBusca] = useState("");
  const [incluirEncerradas, setIncluirEncerradas] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arrastandoSobre, setArrastandoSobre] = useState<Etapa | null>(null);

  const carregarTudo = useCallback(async () => {
    try {
      const [p, v, c] = await Promise.all([
        apiRecrutamento<Painel>("/painel"),
        apiRecrutamento<VagaRecrutamento[]>(`/vagas${incluirEncerradas ? "?todas=1" : ""}`),
        apiRecrutamento<CandidatoLista[]>(`/candidaturas${incluirEncerradas ? "?vagas=TODAS" : ""}`),
      ]);
      setPainel(p);
      setVagas(v);
      setCandidatos(c);
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    }
  }, [incluirEncerradas]);

  const carregarSemana = useCallback(() => {
    apiRecrutamento<Semana>(`/semana?data=${dataSemana}`)
      .then(setSemana)
      .catch(() => undefined);
  }, [dataSemana]);

  useEffect(() => {
    apiRecrutamento<OpcoesRecrutamento>("/opcoes")
      .then(setOpcoes)
      .catch((e) => setErro(e.message));
  }, []);
  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);
  useEffect(() => {
    carregarSemana();
  }, [carregarSemana]);

  // Números da semana: atualiza sozinho a cada 10 segundos (aba aberta).
  useEffect(() => {
    if (aba !== "semana" && aba !== "painel") return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") carregarSemana();
    }, 10_000);
    return () => window.clearInterval(t);
  }, [aba, carregarSemana]);

  const aoMudar = () => {
    carregarTudo();
    carregarSemana();
  };

  const vagasAtivas = useMemo(() => vagas.filter((v) => ["ABERTA", "EM_TRIAGEM", "CONTRATADO", "AGUARDANDO_CONFIRMACAO"].includes(v.status)), [vagas]);

  const filtrados = useMemo(() => {
    const t = busca
      .trim()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
    const d = busca.replace(/\D/g, "");
    return candidatos.filter((c) => {
      if (filtroVaga && c.vagaId !== filtroVaga) return false;
      if (!t) return true;
      const nome = c.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      return nome.includes(t) || (d.length >= 4 && c.telefone.replace(/\D/g, "").includes(d)) || (c.email ?? "").toLowerCase().includes(t);
    });
  }, [candidatos, filtroVaga, busca]);

  const mover = async (id: string, etapa: Etapa) => {
    const c = candidatos.find((x) => x.id === id);
    if (!c || c.etapa === etapa) return;
    setCandidatos((lista) => lista.map((x) => (x.id === id ? { ...x, etapa } : x)));
    try {
      await apiRecrutamento(`/candidaturas/${id}`, json("PATCH", { etapa }));
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
      carregarTudo();
    }
  };

  const nomeLogado = (localStorage.getItem("uzellar_nome") ?? "").trim().split(" ")[0];

  const abaBotao = (a: Aba, texto: string) => (
    <button
      key={a}
      type="button"
      onClick={() => setAba(a)}
      style={{
        fontSize: 13,
        padding: "8px 14px",
        borderRadius: 999,
        cursor: "pointer",
        border: aba === a ? "1px solid transparent" : `1px solid ${CORES.borda}`,
        background: aba === a ? CORES.vermelho : "transparent",
        color: aba === a ? "#fff" : CORES.textoSecundario,
        fontWeight: 600,
        fontFamily: FONTES.corpo,
      }}
    >
      {texto}
    </button>
  );

  const filtroBarra = (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
      <select style={{ ...campo, width: "auto", minWidth: 240, flex: "1 1 240px" }} value={filtroVaga} onChange={(e) => setFiltroVaga(e.target.value)}>
        <option value="">Todas as vagas</option>
        {vagas.map((v) => (
          <option key={v.id} value={v.id}>
            {rotuloVaga(v)}
          </option>
        ))}
      </select>
      <input style={{ ...campo, width: "auto", flex: "1 1 200px" }} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, telefone ou e-mail" />
      <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: CORES.textoSecundario, fontFamily: FONTES.corpo }}>
        <input type="checkbox" checked={incluirEncerradas} onChange={(e) => setIncluirEncerradas(e.target.checked)} />
        incluir vagas encerradas
      </label>
    </div>
  );

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2.5rem 1.5rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
            <p style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Recrutamento</p>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#a78bfa", background: "rgba(167,139,250,0.12)", border: "1px solid rgba(167,139,250,0.3)", borderRadius: 999, padding: "3px 10px" }}>
              🧲 Ulrik Talentos · só RH
            </span>
          </div>
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 14px", fontFamily: FONTES.corpo }}>
            {saudacao()}
            {nomeLogado ? `, ${nomeLogado}` : ""}! Triagem, funil e admissão dos candidatos das vagas aprovadas na Gestão de vagas.
          </p>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
            {abaBotao("painel", "📊 Painel")}
            {abaBotao("funil", "🧲 Funil")}
            {abaBotao("candidatos", "👥 Candidatos")}
            {abaBotao("vagas", "📋 Vagas")}
            {abaBotao("semana", "📅 Números da semana")}
            {abaBotao("mensagens", "✉️ Modelos de mensagem")}
            <button type="button" onClick={() => setNovo(true)} disabled={!opcoes} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 18px", fontSize: 14, marginLeft: "auto" }}>
              ＋ Novo candidato
            </button>
          </div>

          {erro && <p style={ESTILO_ERRO}>{erro}</p>}

          {/* ---------------- Painel ---------------- */}
          {aba === "painel" && painel && (
            <>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
                <Numero rotulo="Vagas em andamento" valor={painel.vagasAbertas} />
                <Numero rotulo="Candidatos em andamento" valor={painel.emAndamento} />
                <Numero rotulo={`Parados há ${opcoes?.diasParado ?? 5}+ dias`} valor={painel.parados} cor={painel.parados ? CORES.vermelho : "#22c55e"} />
                <Numero rotulo="Contratações" valor={painel.contratacoes} nota={`${painel.contratacoesMes} neste mês`} cor="#22c55e" />
                <Numero
                  rotulo="Tempo médio de contratação"
                  valor={painel.tempoMedioContratacaoDias === null ? "—" : `${String(painel.tempoMedioContratacaoDias).replace(".", ",")} dias`}
                  nota="da entrada no funil até contratado"
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, marginBottom: 16 }}>
                <Cartao>
                  <p style={titulo2}>Candidatos por etapa</p>
                  {painel.porEtapa.map((e) => {
                    const max = Math.max(1, ...painel.porEtapa.map((x) => x.total));
                    return (
                      <div key={e.etapa} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, fontSize: 12, color: CORES.textoSecundario }}>
                        <span style={{ width: 120 }}>{e.rotulo}</span>
                        <div style={{ flex: 1, height: 10, borderRadius: 999, background: "rgba(255,255,255,0.05)" }}>
                          <div style={{ width: `${(e.total / max) * 100}%`, height: "100%", borderRadius: 999, background: COR_ETAPA[e.etapa] }} />
                        </div>
                        <strong style={{ color: CORES.texto, width: 26, textAlign: "right" }}>{e.total}</strong>
                      </div>
                    );
                  })}
                </Cartao>
                <Cartao>
                  <p style={titulo2}>⏰ Precisam de atenção ({painel.parados})</p>
                  {painel.atencao.length === 0 ? (
                    <p style={{ fontSize: 12, color: "#22c55e", margin: 0 }}>Nenhum candidato parado. 👏</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {painel.atencao.map((c) => (
                        <CartaoCandidato key={c.id} c={c} aoAbrir={() => setAberto(c.id)} />
                      ))}
                    </div>
                  )}
                </Cartao>
                <Cartao>
                  <p style={titulo2}>📅 Esta semana ({semana?.semana.rotulo ?? ""})</p>
                  {semana &&
                    NOMES_NUMEROS.map(([k, nome]) => (
                      <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: CORES.textoSecundario, padding: "3px 0", borderBottom: `1px solid ${CORES.bordaSuave}` }}>
                        <span>{nome}</span>
                        <strong style={{ color: CORES.texto }}>{semana.departamento[k]}</strong>
                      </div>
                    ))}
                </Cartao>
                <Cartao>
                  <p style={titulo2}>Origem dos candidatos</p>
                  {painel.porOrigem.length === 0 ? (
                    <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 0 }}>Sem candidatos ainda.</p>
                  ) : (
                    painel.porOrigem.map((o) => (
                      <div key={o.nome} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: CORES.textoSecundario, padding: "3px 0" }}>
                        <span>{o.nome}</span>
                        <strong style={{ color: CORES.texto }}>{o.total}</strong>
                      </div>
                    ))
                  )}
                </Cartao>
              </div>
            </>
          )}

          {/* ---------------- Funil ---------------- */}
          {aba === "funil" && opcoes && (
            <>
              {filtroBarra}
              <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 10 }}>
                {opcoes.etapas.map((e) => {
                  const daEtapa = filtrados.filter((c) => c.etapa === e.valor);
                  return (
                    <div
                      key={e.valor}
                      onDragOver={(ev) => {
                        ev.preventDefault();
                        setArrastandoSobre(e.valor);
                      }}
                      onDragLeave={() => setArrastandoSobre(null)}
                      onDrop={(ev) => {
                        ev.preventDefault();
                        setArrastandoSobre(null);
                        const id = ev.dataTransfer.getData("text/plain");
                        if (id) mover(id, e.valor);
                      }}
                      style={{
                        flex: "1 0 190px",
                        background: arrastandoSobre === e.valor ? "rgba(96,165,250,0.08)" : "rgba(255,255,255,0.02)",
                        border: `1px solid ${arrastandoSobre === e.valor ? "rgba(96,165,250,0.5)" : CORES.borda}`,
                        borderTop: `3px solid ${COR_ETAPA[e.valor]}`,
                        borderRadius: 12,
                        padding: 10,
                        minHeight: 300,
                      }}
                    >
                      <p style={{ fontSize: 13, fontWeight: 700, color: CORES.texto, margin: "0 0 8px", fontFamily: FONTES.corpo }}>
                        {e.rotulo} <span style={{ color: CORES.textoMuted, fontWeight: 400 }}>({daEtapa.length})</span>
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {daEtapa.map((c) => (
                          <CartaoCandidato key={c.id} c={c} aoAbrir={() => setAberto(c.id)} arrastavel />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "6px 0 0" }}>
                Arraste o cartão para mudar de etapa (no celular, abra o candidato e toque na etapa). Em vermelho: parado há {opcoes.diasParado} dias ou mais.
              </p>
            </>
          )}

          {/* ---------------- Candidatos ---------------- */}
          {aba === "candidatos" && opcoes && (
            <>
              {filtroBarra}
              <Cartao estilo={{ padding: 0, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, color: CORES.texto, fontFamily: FONTES.corpo }}>
                  <thead>
                    <tr style={{ color: CORES.textoMuted, textAlign: "left", fontSize: 12 }}>
                      <th style={{ padding: "10px 12px" }}>Candidato</th>
                      <th style={{ padding: "10px 12px" }}>Vaga</th>
                      <th style={{ padding: "10px 12px" }}>Etapa</th>
                      <th style={{ padding: "10px 12px" }}>Contato</th>
                      <th style={{ padding: "10px 12px" }}>Avaliação</th>
                      <th style={{ padding: "10px 12px" }}>Última atualização</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtrados.map((c) => (
                      <tr key={c.id} onClick={() => setAberto(c.id)} style={{ borderTop: `1px solid ${CORES.borda}`, cursor: "pointer", background: c.parado ? CORES.vermelhoSuave : "transparent" }}>
                        <td style={{ padding: "10px 12px" }}>
                          <strong>{c.nome}</strong>
                          <div style={{ fontSize: 11, color: CORES.textoMuted }}>{c.telefone || c.email}</div>
                        </td>
                        <td style={{ padding: "10px 12px", fontSize: 12, color: CORES.textoSecundario }}>{c.vaga ? rotuloVaga(c.vaga) : "—"}</td>
                        <td style={{ padding: "10px 12px" }}>
                          <Chip cor={COR_ETAPA[c.etapa]}>{opcoes.etapas.find((e) => e.valor === c.etapa)?.rotulo}</Chip>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Chip cor={COR_CONTATO[c.statusContato]}>{NOME_CONTATO_CURTO[c.statusContato]}</Chip>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <Estrelas valor={c.avaliacao} />
                        </td>
                        <td style={{ padding: "10px 12px", fontSize: 12, color: c.parado ? CORES.vermelho : CORES.textoSecundario }}>
                          {c.diasSemAtualizar === 0 ? "hoje" : `há ${c.diasSemAtualizar} dia${c.diasSemAtualizar === 1 ? "" : "s"}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filtrados.length === 0 && <p style={{ fontSize: 13, color: CORES.textoMuted, padding: 14, margin: 0 }}>Nenhum candidato encontrado.</p>}
              </Cartao>
            </>
          )}

          {/* ---------------- Vagas ---------------- */}
          {aba === "vagas" && opcoes && (
            <>
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: CORES.textoSecundario, marginBottom: 12, fontFamily: FONTES.corpo }}>
                <input type="checkbox" checked={incluirEncerradas} onChange={(e) => setIncluirEncerradas(e.target.checked)} />
                incluir vagas encerradas
              </label>
              {vagas.length === 0 && <p style={{ fontSize: 13, color: CORES.textoMuted }}>Nenhuma vaga. As vagas são abertas na Gestão de vagas e entram aqui depois da aprovação.</p>}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 12 }}>
                {vagas.map((v) => (
                  <Cartao key={v.id}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <p style={{ fontSize: 14, fontWeight: 700, color: CORES.texto, margin: 0 }}>
                        #{v.numero} · {v.funcao}
                      </p>
                      <span style={{ fontSize: 11, color: CORES.textoSecundario }}>{v.status.replace(/_/g, " ").toLowerCase()}</span>
                    </div>
                    <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "4px 0 8px" }}>
                      {v.postoNome} · {v.escala} · {v.horario}
                      <br />
                      Pedida por {v.solicitanteNome}
                      {v.rhResponsavelNome ? ` · RH: ${v.rhResponsavelNome}` : ""}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
                      {opcoes.etapas.map((e) => (
                        <Chip key={e.valor} cor={COR_ETAPA[e.valor]}>
                          {e.rotulo}: {v.porEtapa[e.valor] ?? 0}
                        </Chip>
                      ))}
                    </div>
                    <p style={{ fontSize: 12, color: v.parados ? CORES.vermelho : CORES.textoMuted, margin: "0 0 8px" }}>
                      {v.candidatos} candidato{v.candidatos === 1 ? "" : "s"}
                      {v.parados ? ` · ${v.parados} parado${v.parados === 1 ? "" : "s"}` : ""}
                    </p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setFiltroVaga(v.id);
                          setAba("funil");
                        }}
                        style={{ ...estiloBotaoSecundario, height: 32, padding: "0 12px", fontSize: 12 }}
                      >
                        Ver no funil
                      </button>
                      <a href={`#/rh/vagas?id=${v.id}`} style={{ fontSize: 12, color: "#60a5fa", alignSelf: "center" }}>
                        Gestão de vagas
                      </a>
                    </div>
                  </Cartao>
                ))}
              </div>
            </>
          )}

          {/* ---------------- Números da semana ---------------- */}
          {aba === "semana" && semana && (
            <>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
                <button type="button" onClick={() => setDataSemana(somar(dataSemana, -7))} style={{ ...estiloBotaoSecundario, height: 36, width: 36 }}>
                  ‹
                </button>
                <strong style={{ color: CORES.texto, fontSize: 14, fontFamily: FONTES.corpo }}>Semana {semana.semana.rotulo}</strong>
                <button type="button" onClick={() => setDataSemana(somar(dataSemana, 7))} disabled={semana.semana.atual} style={{ ...estiloBotaoSecundario, height: 36, width: 36, opacity: semana.semana.atual ? 0.4 : 1 }}>
                  ›
                </button>
                {!semana.semana.atual && (
                  <button type="button" onClick={() => setDataSemana(hojeBrasilia())} style={{ background: "none", border: "none", color: "#60a5fa", cursor: "pointer" }}>
                    semana atual
                  </button>
                )}
                <span style={{ fontSize: 11, color: CORES.textoMuted }}>segunda a domingo · atualiza a cada 10 segundos</span>
              </div>
              <Cartao estilo={{ padding: 0, overflowX: "auto", marginBottom: 16 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, color: CORES.texto, fontFamily: FONTES.corpo }}>
                  <thead>
                    <tr style={{ color: CORES.textoMuted, fontSize: 12 }}>
                      <th style={{ padding: "10px 12px", textAlign: "left" }}>Indicador</th>
                      <th style={{ padding: "10px 12px" }}>Departamento</th>
                      {semana.colaboradores.map((c) => (
                        <th key={c.id} style={{ padding: "10px 12px" }}>
                          {c.nome.split(" ").slice(0, 2).join(" ")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {NOMES_NUMEROS.map(([k, nome]) => (
                      <tr key={k} style={{ borderTop: `1px solid ${CORES.borda}` }}>
                        <td style={{ padding: "8px 12px", color: CORES.textoSecundario }}>{nome}</td>
                        <td style={{ padding: "8px 12px", textAlign: "center", fontWeight: 800 }}>{semana.departamento[k]}</td>
                        {semana.colaboradores.map((c) => (
                          <td key={c.id} style={{ padding: "8px 12px", textAlign: "center" }}>
                            {c.numeros[k]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Cartao>
              <p style={titulo2}>Últimas 6 semanas (departamento)</p>
              <Cartao estilo={{ padding: 0, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, color: CORES.texto, fontFamily: FONTES.corpo }}>
                  <thead>
                    <tr style={{ color: CORES.textoMuted }}>
                      <th style={{ padding: "8px 10px", textAlign: "left" }}>Semana</th>
                      {NOMES_NUMEROS.map(([k, nome]) => (
                        <th key={k} style={{ padding: "8px 10px" }}>
                          {nome}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {semana.historico.map((h) => (
                      <tr key={h.inicio} style={{ borderTop: `1px solid ${CORES.borda}` }}>
                        <td style={{ padding: "8px 10px", whiteSpace: "nowrap", color: CORES.textoSecundario }}>{h.rotulo}</td>
                        {NOMES_NUMEROS.map(([k]) => (
                          <td key={k} style={{ padding: "8px 10px", textAlign: "center" }}>
                            {h.numeros[k]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Cartao>
              <p style={{ fontSize: 11, color: CORES.textoMuted, margin: "8px 0 0" }}>
                Cada número é contado pelo histórico: quem fez a ação (triagem, contato, mudança de etapa) e quando.
              </p>
            </>
          )}

          {/* ---------------- Modelos de mensagem ---------------- */}
          {aba === "mensagens" && <Modelos />}
        </div>
      </div>

      {novo && opcoes && (
        <NovoCandidato
          opcoes={opcoes}
          vagas={vagasAtivas}
          vagaInicial={filtroVaga && vagasAtivas.some((v) => v.id === filtroVaga) ? filtroVaga : ""}
          aoFechar={() => setNovo(false)}
          aoCriar={(c) => {
            setNovo(false);
            aoMudar();
            setAberto(c.id);
          }}
        />
      )}
      {aberto && opcoes && <Ficha id={aberto} opcoes={opcoes} aoFechar={() => setAberto(null)} aoMudar={aoMudar} />}
    </div>
  );
}

function somar(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// ============================================================ Modelos de mensagem
function Modelos() {
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [emailDp, setEmailDp] = useState("");
  const [emailSalvo, setEmailSalvo] = useState("");
  const [rascunho, setRascunho] = useState<Record<string, { assunto: string; corpo: string }>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    apiRecrutamento<Modelo[]>("/modelos").then(setModelos).catch((e) => setErro(e.message));
    apiRecrutamento<{ emailDp: string }>("/config")
      .then((c) => {
        setEmailDp(c.emailDp);
        setEmailSalvo(c.emailDp);
      })
      .catch(() => undefined);
  }, []);

  const salvarEmail = async () => {
    setErro(null);
    try {
      const c = await apiRecrutamento<{ emailDp: string }>("/config", json("PUT", { emailDp }));
      setEmailDp(c.emailDp);
      setEmailSalvo(c.emailDp);
      setMsg("E-mail do DP salvo.");
    } catch (e: any) {
      setErro(e.message);
    }
  };

  const salvar = async (chave: string) => {
    setErro(null);
    try {
      setModelos(await apiRecrutamento<Modelo[]>(`/modelos/${chave}`, json("PUT", rascunho[chave])));
      setRascunho(({ [chave]: _, ...resto }) => resto);
      setMsg("Modelo salvo.");
    } catch (e: any) {
      setErro(e.message);
    }
  };

  const restaurar = async (chave: string) => {
    setErro(null);
    try {
      setModelos(await apiRecrutamento<Modelo[]>(`/modelos/${chave}`, { method: "DELETE" }));
      setRascunho(({ [chave]: _, ...resto }) => resto);
      setMsg("Texto padrão restaurado.");
    } catch (e: any) {
      setErro(e.message);
    }
  };

  return (
    <div>
      <Cartao estilo={{ marginBottom: 14 }}>
        <p style={titulo2}>E-mail do Departamento Pessoal (DP)</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input style={{ ...campo, flex: "1 1 260px", width: "auto" }} value={emailDp} onChange={(e) => setEmailDp(e.target.value)} placeholder="dp@grupoulrik.com.br" inputMode="email" />
          <button type="button" onClick={salvarEmail} disabled={!emailDp.trim() || emailDp === emailSalvo} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 18px", opacity: !emailDp.trim() || emailDp === emailSalvo ? 0.5 : 1 }}>
            Salvar
          </button>
        </div>
      </Cartao>
      {msg && <p style={{ fontSize: 13, color: "#22c55e", margin: "0 0 10px" }}>{msg}</p>}
      {erro && <p style={ESTILO_ERRO}>{erro}</p>}
      <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "0 0 10px" }}>
        Campos preenchidos sozinhos: {"{nome} {cargo} {tomador} {local} {gestor} {inicio} {salario} {escala} {telefone} {email} {pendencias} {responsavel}"}
      </p>
      {modelos.map((m) => {
        const r = rascunho[m.chave] ?? { assunto: m.assunto, corpo: m.corpo };
        const mudou = !!rascunho[m.chave];
        return (
          <Cartao key={m.chave} estilo={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <p style={{ ...titulo2, margin: 0 }}>
                {m.nome} <span style={{ fontWeight: 400, color: CORES.textoMuted }}>· para {m.destinatario === "DP" ? "o DP" : "o candidato"}</span>
              </p>
              {m.personalizado && (
                <span style={{ fontSize: 11, color: CORES.textoMuted }}>
                  editado{m.atualizadoPorNome ? ` por ${m.atualizadoPorNome}` : ""}
                  {m.atualizadoEm ? ` em ${dataHoraBr(m.atualizadoEm)}` : ""}
                </span>
              )}
            </div>
            <label style={rotulo}>Assunto</label>
            <input style={{ ...campo, marginBottom: 8 }} value={r.assunto} maxLength={200} onChange={(e) => setRascunho({ ...rascunho, [m.chave]: { ...r, assunto: e.target.value } })} />
            <label style={rotulo}>Texto</label>
            <textarea style={{ ...areaTexto, height: 220 }} value={r.corpo} maxLength={5000} onChange={(e) => setRascunho({ ...rascunho, [m.chave]: { ...r, corpo: e.target.value } })} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              {m.personalizado && (
                <button type="button" onClick={() => restaurar(m.chave)} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 14px" }}>
                  Restaurar padrão
                </button>
              )}
              <button type="button" disabled={!mudou} onClick={() => salvar(m.chave)} style={{ ...estiloBotaoPrimario, height: 34, padding: "0 16px", opacity: mudou ? 1 : 0.5 }}>
                Salvar modelo
              </button>
            </div>
          </Cartao>
        );
      })}
    </div>
  );
}
