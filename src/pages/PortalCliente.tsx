import { useCallback, useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import logoUlrik from "../assets/ulrik-logo.png";
import BotaoTema from "../components/BotaoTema";
import { limparToken } from "../lib/api";
import { CORES, FONTES, estiloBotaoSecundario, estiloCartaoVidro } from "../theme";
import {
  DESCRICAO_MODULO,
  ICONE_MODULO,
  NOME_MODULO,
  STATUS_COR,
  STATUS_NOME,
  TIPO_NOME,
  TURNO_NOME,
  apiPortal,
  dataBr,
  dataHoraBr,
  diasAtras,
  hojeBrasilia,
  horaBr,
  querystring,
  type DetalheSolicitacaoCliente,
  type ListaSolicitacoesCliente,
  type MeCliente,
  type Modulos,
  type VisitasCliente,
} from "../lib/portalCliente";

// PORTAL DO CLIENTE (12/2026). Área do cliente da Ulrik (síndico,
// administradora): só os condomínios vinculados e os módulos liberados.
// Tudo é somente leitura; o servidor confere cada pedido.

type Aba = "inicio" | "solicita" | "visitas" | "zellarhub";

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
const rotulo: CSSProperties = { fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px", display: "block", fontFamily: FONTES.corpo };

function Cartao({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ ...estiloCartaoVidro, padding: "16px 18px", ...style }}>{children}</div>;
}

function Numero({ titulo, valor, cor }: { titulo: string; valor: ReactNode; cor?: string }) {
  return (
    <Cartao style={{ padding: "14px 16px" }}>
      <p style={{ margin: 0, fontSize: 12, color: CORES.textoSecundario }}>{titulo}</p>
      <p style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 800, color: cor ?? CORES.texto, fontFamily: FONTES.titulo }}>{valor}</p>
    </Cartao>
  );
}

function Periodo({ de, ate, onChange }: { de: string; ate: string; onChange: (de: string, ate: string) => void }) {
  const atalho = (dias: number, texto: string) => (
    <button
      type="button"
      onClick={() => onChange(diasAtras(dias - 1), hojeBrasilia())}
      style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}
    >
      {texto}
    </button>
  );
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
      <div>
        <span style={rotulo}>De</span>
        <input type="date" style={campo} value={de} max={ate} onChange={(e) => e.target.value && onChange(e.target.value, ate)} />
      </div>
      <div>
        <span style={rotulo}>Até</span>
        <input type="date" style={campo} value={ate} min={de} max={hojeBrasilia()} onChange={(e) => e.target.value && onChange(de, e.target.value)} />
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {atalho(7, "7 dias")}
        {atalho(30, "30 dias")}
        {atalho(90, "90 dias")}
      </div>
    </div>
  );
}

function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  return (
    <div
      onClick={aoFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 12px", overflowY: "auto" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ background: CORES.superficie, border: `1px solid ${CORES.borda}`, borderRadius: 16, width: "100%", maxWidth: 640, padding: "18px 20px", color: CORES.texto, fontFamily: FONTES.corpo }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 10 }}>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 800, fontFamily: FONTES.titulo }}>{titulo}</p>
          <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 14px", fontSize: 13 }}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Linha({ r, v }: { r: string; v: ReactNode }) {
  if (v === null || v === undefined || v === "") return null;
  return (
    <div style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: `1px solid ${CORES.bordaSuave}`, fontSize: 13 }}>
      <span style={{ color: CORES.textoSecundario, minWidth: 130 }}>{r}</span>
      <span style={{ color: CORES.texto, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{v}</span>
    </div>
  );
}

function SeloStatus({ status }: { status: keyof typeof STATUS_NOME }) {
  const cor = STATUS_COR[status];
  return (
    <span style={{ fontSize: 11, fontWeight: 700, color: cor, border: `1px solid ${cor}55`, background: `${cor}1a`, borderRadius: 999, padding: "2px 10px", whiteSpace: "nowrap" }}>
      {STATUS_NOME[status]}
    </span>
  );
}

// ---------------- Solicita Rápido ----------------

const FILTROS_STATUS: [string, string, keyof ListaSolicitacoesCliente["contagem"]][] = [
  ["ABERTAS", "Abertas", "abertas"],
  ["EM_ANDAMENTO", "Em andamento", "emAndamento"],
  ["CONCLUIDAS", "Concluídas", "concluidas"],
  ["CANCELADAS", "Canceladas", "canceladas"],
  ["TODAS", "Todas", "total"],
];

function SolicitaRapido({ condominioId }: { condominioId: string }) {
  const [de, setDe] = useState(diasAtras(29));
  const [ate, setAte] = useState(hojeBrasilia());
  const [status, setStatus] = useState("TODAS");
  const [dados, setDados] = useState<ListaSolicitacoesCliente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aberta, setAberta] = useState<string | null>(null);

  useEffect(() => {
    setCarregando(true);
    apiPortal<ListaSolicitacoesCliente>(`/cliente/solicitacoes${querystring({ condominioId: condominioId || undefined, status, de, ate })}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [condominioId, status, de, ate]);

  return (
    <div>
      <Periodo de={de} ate={ate} onChange={(a, b) => { setDe(a); setAte(b); }} />
      <div style={{ display: "flex", gap: 6, overflowX: "auto", margin: "14px 0", paddingBottom: 4 }}>
        {FILTROS_STATUS.map(([valor, texto, chave]) => (
          <button
            key={valor}
            type="button"
            onClick={() => setStatus(valor)}
            style={{
              fontSize: 12,
              padding: "7px 12px",
              borderRadius: 999,
              border: status === valor ? "1px solid transparent" : `1px solid ${CORES.borda}`,
              background: status === valor ? CORES.vermelho : "transparent",
              color: status === valor ? "#fff" : CORES.textoSecundario,
              cursor: "pointer",
              fontWeight: 600,
              whiteSpace: "nowrap",
              fontFamily: FONTES.corpo,
            }}
          >
            {texto}
            {dados && <span style={{ opacity: 0.8 }}> · {dados.contagem[chave]}</span>}
          </button>
        ))}
      </div>
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {carregando && !dados ? (
        <p style={{ color: CORES.textoSecundario, fontSize: 13 }}>Carregando...</p>
      ) : dados && dados.solicitacoes.length === 0 ? (
        <Cartao style={{ textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>Nenhuma solicitação neste período.</Cartao>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, opacity: carregando ? 0.6 : 1 }}>
          {dados?.solicitacoes.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setAberta(s.id)}
              style={{ ...estiloCartaoVidro, padding: "14px 16px", textAlign: "left", cursor: "pointer", color: CORES.texto, fontFamily: FONTES.corpo, display: "flex", flexDirection: "column", gap: 6 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12, color: CORES.textoMuted, fontFamily: FONTES.mono }}>{s.protocolo}</span>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{s.localNome}</span>
                <SeloStatus status={s.status} />
              </div>
              <span style={{ fontSize: 13, color: CORES.textoSecundario, overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{s.descricao}</span>
              <span style={{ fontSize: 12, color: CORES.textoMuted }}>
                {TIPO_NOME[s.tipo] ?? s.tipo} · {s.condominioNome} · aberta em {dataHoraBr(s.criadoEm)}
                {s.concluidaEm ? ` · concluída em ${dataHoraBr(s.concluidaEm)}` : ""}
              </span>
            </button>
          ))}
          {dados?.limitado && <p style={{ fontSize: 12, color: CORES.textoMuted }}>Mostrando as 500 mais recentes. Diminua o período para ver as demais.</p>}
        </div>
      )}
      {aberta && <DetalheSolicitacao id={aberta} aoFechar={() => setAberta(null)} />}
    </div>
  );
}

function DetalheSolicitacao({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const [s, setS] = useState<DetalheSolicitacaoCliente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    apiPortal<DetalheSolicitacaoCliente>(`/cliente/solicitacoes/${id}`).then(setS).catch((e) => setErro(e.message));
  }, [id]);
  return (
    <Janela titulo={s ? `Solicitação ${s.protocolo}` : "Solicitação"} aoFechar={aoFechar}>
      {!s ? (
        <p style={{ fontSize: 13, color: erro ? "#f87171" : CORES.textoSecundario }}>{erro ?? "Carregando..."}</p>
      ) : (
        <>
          <div style={{ marginBottom: 10 }}>
            <SeloStatus status={s.status} />
          </div>
          <Linha r="Condomínio" v={s.condominioNome} />
          <Linha r="Local" v={s.localNome} />
          <Linha r="Tipo" v={TIPO_NOME[s.tipo] ?? s.tipo} />
          <Linha r="Descrição" v={s.descricao} />
          <Linha r="Aberta em" v={dataHoraBr(s.criadoEm)} />
          <Linha r="Concluída em" v={dataHoraBr(s.concluidaEm)} />
          <Linha r="Responsável" v={s.responsavelNome} />
          {s.fotoUrl && (
            <div style={{ marginTop: 12 }}>
              <span style={rotulo}>Foto enviada</span>
              <a href={s.fotoUrl} target="_blank" rel="noreferrer">
                <img className="uz-manter-cor" src={s.fotoUrl} alt="Foto da solicitação" style={{ maxWidth: "100%", maxHeight: 320, borderRadius: 10, border: `1px solid ${CORES.borda}` }} />
              </a>
            </div>
          )}
          <p style={{ fontSize: 13, fontWeight: 700, margin: "18px 0 8px" }}>Histórico de atualizações</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {s.historico.map((h, i) => (
              <div key={i} style={{ fontSize: 12, color: CORES.textoSecundario, borderLeft: `2px solid ${CORES.borda}`, paddingLeft: 10 }}>
                <span style={{ color: CORES.textoMuted }}>
                  {dataHoraBr(h.criadoEm)}
                  {h.usuarioNome ? ` · ${h.usuarioNome}` : ""}
                </span>
                <br />
                {h.statusNovo && h.statusNovo !== h.statusAnterior ? `Situação: ${STATUS_NOME[h.statusNovo]}` : "Atualização"}
                {h.observacao ? ` — ${h.observacao}` : ""}
              </div>
            ))}
          </div>
        </>
      )}
    </Janela>
  );
}

// ---------------- Visitas da supervisão ----------------

function VisitasSupervisao({ condominioId, totalCondominios }: { condominioId: string; totalCondominios: number }) {
  const [de, setDe] = useState(diasAtras(29));
  const [ate, setAte] = useState(hojeBrasilia());
  const [dados, setDados] = useState<VisitasCliente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    setCarregando(true);
    apiPortal<VisitasCliente>(`/cliente/visitas${querystring({ condominioId: condominioId || undefined, de, ate })}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [condominioId, de, ate]);

  const visitados = dados ? dados.porCondominio.filter((c) => c.total > 0).length : 0;
  const universo = condominioId ? 1 : totalCondominios;

  return (
    <div>
      <Periodo de={de} ate={ate} onChange={(a, b) => { setDe(a); setAte(b); }} />
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "10px 0 0" }}>Contam só as visitas concluídas e registradas no sistema pelo supervisor no condomínio.</p>
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {carregando && !dados ? (
        <p style={{ color: CORES.textoSecundario, fontSize: 13 }}>Carregando...</p>
      ) : dados ? (
        <div style={{ opacity: carregando ? 0.6 : 1 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, margin: "14px 0" }}>
            <Numero titulo="Visitas no período" valor={dados.total} />
            <Numero titulo="Condomínios visitados" valor={`${visitados}/${universo}`} cor={visitados < universo ? "#f59e0b" : "#22c55e"} />
            <Numero titulo="Supervisores" valor={dados.porSupervisor.length} />
          </div>

          {!condominioId && dados.porCondominio.length > 1 && (
            <Cartao style={{ marginBottom: 12 }}>
              <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: 14 }}>Por condomínio</p>
              {dados.porCondominio.map((c) => (
                <div key={c.condominioId} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderBottom: `1px solid ${CORES.bordaSuave}`, fontSize: 13 }}>
                  <span>{c.nome}</span>
                  <span style={{ color: c.total ? CORES.texto : "#f87171", whiteSpace: "nowrap" }}>
                    {c.total} visita(s){c.ultima ? ` · última ${dataBr(c.ultima)}` : " · sem visita"}
                  </span>
                </div>
              ))}
            </Cartao>
          )}

          {dados.porSupervisor.length > 0 && (
            <Cartao style={{ marginBottom: 12 }}>
              <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: 14 }}>Por supervisor</p>
              {dados.porSupervisor.map((s) => (
                <div key={s.nome} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderBottom: `1px solid ${CORES.bordaSuave}`, fontSize: 13 }}>
                  <span>{s.nome}</span>
                  <span>{s.total} visita(s)</span>
                </div>
              ))}
            </Cartao>
          )}

          <p style={{ margin: "16px 0 8px", fontWeight: 700, fontSize: 14 }}>Histórico de visitas</p>
          {dados.visitas.length === 0 ? (
            <Cartao style={{ textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>Nenhuma visita concluída neste período.</Cartao>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {dados.visitas.map((v) => (
                <Cartao key={v.id} style={{ padding: "12px 14px", display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center", fontSize: 13 }}>
                  <span style={{ fontWeight: 700, minWidth: 90 }}>{dataBr(v.iniciadaEm)}</span>
                  <span style={{ color: CORES.textoSecundario }}>
                    {horaBr(v.iniciadaEm)} às {horaBr(v.concluidaEm)}
                  </span>
                  <span>{v.condominioNome}</span>
                  <span style={{ color: CORES.textoSecundario }}>
                    {v.supervisorNome} · {TURNO_NOME[v.turno] ?? v.turno}
                  </span>
                </Cartao>
              ))}
              {dados.limitado && <p style={{ fontSize: 12, color: CORES.textoMuted }}>Mostrando as 3.000 mais recentes. Diminua o período para ver as demais.</p>}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ---------------- ZellarHub — Escola Ulrik ----------------

interface EscolaClienteDados {
  periodo: { de: string; ate: string };
  notaMinima: number;
  resumo: { total: number; aprovados: number; reforco: number; media: number | null };
  avaliacoes: {
    id: string;
    condominioNome: string;
    postoNome: string | null;
    colaboradorNome: string;
    areaNome: string;
    nota: number | null;
    acertos: number | null;
    total: number;
    aprovado: boolean | null;
    concluidaEm: string;
    validado: boolean;
    observacao: string | null;
  }[];
}

function notaBr(n: number | null) {
  return n == null ? "—" : n.toFixed(1).replace(".", ",");
}

function EscolaCliente({ condominioId }: { condominioId: string }) {
  const [de, setDe] = useState(diasAtras(89));
  const [ate, setAte] = useState(hojeBrasilia());
  const [dados, setDados] = useState<EscolaClienteDados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    setCarregando(true);
    apiPortal<EscolaClienteDados>(`/cliente/escola${querystring({ condominioId: condominioId || undefined, de, ate })}`)
      .then((d) => {
        setDados(d);
        setErro(null);
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregando(false));
  }, [condominioId, de, ate]);

  return (
    <div>
      <Periodo de={de} ate={ate} onChange={(a, b) => { setDe(a); setAte(b); }} />
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "10px 0 0" }}>
        Provas feitas pelos colaboradores sobre o regimento do condomínio e as normas da Ulrik. Aprovado com nota {dados?.notaMinima ?? 7} ou mais.
      </p>
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {carregando && !dados ? (
        <p style={{ color: CORES.textoSecundario, fontSize: 13 }}>Carregando...</p>
      ) : dados ? (
        <div style={{ opacity: carregando ? 0.6 : 1 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, margin: "14px 0" }}>
            <Numero titulo="Avaliações" valor={dados.resumo.total} />
            <Numero titulo="Aprovados" valor={dados.resumo.aprovados} cor="#22c55e" />
            <Numero titulo="Em reforço" valor={dados.resumo.reforco} cor={dados.resumo.reforco ? "#f59e0b" : undefined} />
            <Numero titulo="Média" valor={notaBr(dados.resumo.media)} />
          </div>
          {dados.avaliacoes.length === 0 ? (
            <Cartao style={{ textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>Nenhuma avaliação neste período.</Cartao>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {dados.avaliacoes.map((a) => (
                <Cartao key={a.id} style={{ padding: "12px 14px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" }}>
                    <span style={{ fontWeight: 700, fontSize: 14 }}>{a.colaboradorNome}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: a.aprovado ? "#22c55e" : "#f59e0b" }}>
                      {notaBr(a.nota)} · {a.aprovado ? "Aprovado" : "Precisa de reforço"}
                    </span>
                    {a.validado && <span style={{ fontSize: 11, color: CORES.textoSecundario }}>✔ validada pela supervisão</span>}
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: CORES.textoSecundario }}>
                    {dataBr(a.concluidaEm)} · {a.areaNome}
                    {condominioId ? "" : ` · ${a.condominioNome}`} · {a.acertos}/{a.total} certas
                  </p>
                  {a.observacao && <p style={{ margin: "6px 0 0", fontSize: 13 }}>💬 {a.observacao}</p>}
                </Cartao>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ---------------- Página ----------------

export default function PortalCliente() {
  const navigate = useNavigate();
  const [me, setMe] = useState<MeCliente | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("inicio");
  const [condominioId, setCondominioId] = useState("");

  const carregar = useCallback(() => {
    apiPortal<MeCliente>("/cliente/me")
      .then((d) => {
        setMe(d);
        if (d.condominios.length === 1) setCondominioId(d.condominios[0].id);
      })
      .catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const sair = () => {
    limparToken();
    navigate("/login");
  };

  const modulosLiberados = me ? (Object.keys(me.modulos) as (keyof Modulos)[]).filter((k) => me.modulos[k]) : [];
  const abrirModulo = (m: keyof Modulos) => {
    if (m === "solicita") setAba("solicita");
    if (m === "visitas") setAba("visitas");
    if (m === "zellarhub") setAba("zellarhub");
  };

  const botaoAba = (valor: Aba, texto: string) => (
    <button
      key={valor}
      type="button"
      onClick={() => setAba(valor)}
      style={{
        fontSize: 13,
        padding: "8px 14px",
        borderRadius: 999,
        border: aba === valor ? "1px solid transparent" : `1px solid ${CORES.borda}`,
        background: aba === valor ? CORES.vermelho : "transparent",
        color: aba === valor ? "#fff" : CORES.textoSecundario,
        cursor: "pointer",
        fontWeight: 600,
        whiteSpace: "nowrap",
        fontFamily: FONTES.corpo,
      }}
    >
      {texto}
    </button>
  );

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", color: CORES.texto, fontFamily: FONTES.corpo }}>
      <header style={{ borderBottom: `1px solid ${CORES.borda}`, padding: "12px 16px", position: "sticky", top: 0, background: CORES.fundo, zIndex: 10 }}>
        <div style={{ maxWidth: 1060, margin: "0 auto", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 26, width: "auto" }} />
          <div style={{ flex: 1, minWidth: 140 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 900, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>Portal do Cliente</p>
            {me && <p style={{ margin: 0, fontSize: 12, color: CORES.textoSecundario }}>{me.nome}</p>}
          </div>
          <BotaoTema compacto />
          <button type="button" onClick={() => navigate("/trocar-senha")} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
            🔑 Senha
          </button>
          <button type="button" onClick={sair} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 12px", fontSize: 12 }}>
            Sair
          </button>
        </div>
      </header>

      <main style={{ maxWidth: 1060, margin: "0 auto", padding: "1.5rem 1rem 3rem" }}>
        {erro && !me ? (
          <Cartao style={{ color: "#f87171", fontSize: 14 }}>{erro}</Cartao>
        ) : !me ? (
          <p style={{ color: CORES.textoSecundario, fontSize: 14 }}>Carregando...</p>
        ) : (
          <>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 16 }}>
              <div style={{ flex: "1 1 260px" }}>
                <span style={rotulo}>Condomínio</span>
                {me.condominios.length === 1 ? (
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{me.condominios[0].nome}</p>
                ) : (
                  <select style={{ ...campo, width: "100%", maxWidth: 420 }} value={condominioId} onChange={(e) => setCondominioId(e.target.value)}>
                    <option value="">Todos os meus condomínios ({me.condominios.length})</option>
                    {me.condominios.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 6, marginBottom: 16 }}>
              {botaoAba("inicio", "🏠 Início")}
              {me.modulos.solicita && botaoAba("solicita", "📨 Solicita Rápido")}
              {me.modulos.visitas && botaoAba("visitas", "👷 Visitas da supervisão")}
              {me.modulos.zellarhub && botaoAba("zellarhub", "🎓 ZellarHub")}
            </div>

            {me.condominios.length === 0 ? (
              <Cartao style={{ color: CORES.textoSecundario, fontSize: 14 }}>Nenhum condomínio está vinculado ao seu acesso. Fale com a Ulrik.</Cartao>
            ) : aba === "inicio" ? (
              <>
                <p style={{ fontSize: 24, fontWeight: 900, margin: "0 0 4px", fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Olá, {me.nome.split(" ")[0]}</p>
                <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 18px" }}>Acompanhe o que a Ulrik faz no seu condomínio.</p>
                {modulosLiberados.length === 0 ? (
                  <Cartao style={{ color: CORES.textoSecundario, fontSize: 14 }}>Nenhum módulo foi liberado para o seu acesso ainda. Fale com a Ulrik.</Cartao>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 12 }}>
                    {modulosLiberados.map((m) => {
                      const emBreve = false;
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={emBreve}
                          onClick={() => abrirModulo(m)}
                          style={{ ...estiloCartaoVidro, padding: "18px 18px", textAlign: "left", cursor: emBreve ? "default" : "pointer", color: CORES.texto, fontFamily: FONTES.corpo, display: "flex", flexDirection: "column", gap: 8 }}
                        >
                          <span style={{ fontSize: 28 }}>{ICONE_MODULO[m]}</span>
                          <span style={{ fontSize: 16, fontWeight: 800, fontFamily: FONTES.titulo }}>{NOME_MODULO[m]}</span>
                          <span style={{ fontSize: 13, color: CORES.textoSecundario }}>{DESCRICAO_MODULO[m]}</span>
                          {emBreve ? (
                            <span style={{ fontSize: 12, color: "#f59e0b", fontWeight: 700 }}>Em breve</span>
                          ) : (
                            <span style={{ fontSize: 12, color: CORES.vermelho, fontWeight: 700 }}>Abrir →</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : aba === "solicita" && me.modulos.solicita ? (
              <SolicitaRapido condominioId={condominioId} />
            ) : aba === "visitas" && me.modulos.visitas ? (
              <VisitasSupervisao condominioId={condominioId} totalCondominios={me.condominios.length} />
            ) : aba === "zellarhub" && me.modulos.zellarhub ? (
              <EscolaCliente condominioId={condominioId} />
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
