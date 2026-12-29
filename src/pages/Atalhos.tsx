import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import NavAdmin, { gruposDoUsuario } from "../components/NavAdmin";
import BotaoTema from "../components/BotaoTema";
import Icone from "../components/Icone";
import { CORES, FONTES, STATUS, SUPERFICIE, corDoTom, estiloBotaoAcao, estiloBotaoNeutro, estiloCartao } from "../theme";
import { infoTela, simboloTela } from "../lib/telas";
import { linkSuporte } from "../lib/tema";
import { obterPainel, lerRecentes, painelEmCache, quandoFoi, usuarioAtual, ROTAS_PAINEL, type Painel } from "../lib/inicio";
import { ehSupervisorPublico, perfilEstaEm } from "../lib/api";

// TELA INICIAL (12/2026, modernização). Evolução da tela de Atalhos:
// saudação, resumo do dia, "Precisa de atenção" (dados reais, só das
// telas que a pessoa acessa), acesso rápido personalizável, últimas
// telas abertas, guia de navegação completo e suporte pelo WhatsApp.
// A personalização dos atalhos continua guardada neste aparelho, na
// mesma chave de antes (quem já tinha personalizado não perde nada).

export interface Atalho {
  rota: string;
  rotulo: string;
  grupo: string;
}

const chave = () => `uzellar_atalhos_${usuarioAtual()}`;

export function lerEscolha(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(chave()) ?? "null");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

export function salvarEscolha(rotas: string[] | null) {
  try {
    if (rotas) localStorage.setItem(chave(), JSON.stringify(rotas));
    else localStorage.removeItem(chave());
  } catch {
    /* sem armazenamento */
  }
}

// Atalhos padrão (antes de personalizar): as tarefas do dia a dia
// primeiro; só entram as telas que a pessoa já acessa.
export const PRIORIDADE_ATALHOS = [
  "/confirmacao-posto",
  "/registrar-visita",
  "/solicitacoes",
  "/anotacoes",
  "/rotas",
  "/mapa-ronda",
  "/estoque/requisicoes",
  "/dashboard-supervisao",
  "/estoque/uniformes",
  "/estoque/entradas",
  "/estoque/saidas",
  "/dashboard-condominios",
  "/relatorios",
  "/condominios",
  "/material-apoio",
];
export const MAX_ATALHOS_PADRAO = 8;

export function saudacao(): string {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

export function dataDeHoje(): string {
  const t = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" }).format(new Date());
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function primeiroNome(): string {
  try {
    return (localStorage.getItem("uzellar_nome") ?? "").trim().split(/\s+/)[0] ?? "";
  } catch {
    return "";
  }
}

const titulo2: CSSProperties = { margin: 0, fontSize: 18, fontWeight: 800, color: CORES.texto, fontFamily: FONTES.titulo, letterSpacing: "-0.01em" };

// Grupo recolhível do guia de navegação (lembra aberto/fechado neste aparelho).
function Secao({ titulo, quantidade, aberta, chave, children }: { titulo: string; quantidade: number; aberta: boolean; chave: string; children: ReactNode }) {
  const chaveLocal = `uzellar_inicio_grupo_${chave}`;
  const [abertoEstado, setAberto] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem(chaveLocal);
      return v === null ? aberta : v === "1";
    } catch {
      return aberta;
    }
  });
  const alternar = () =>
    setAberto((v) => {
      try {
        localStorage.setItem(chaveLocal, v ? "0" : "1");
      } catch {
        /* sem armazenamento */
      }
      return !v;
    });
  return (
    <div>
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abertoEstado}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, background: "transparent", border: "none", borderRadius: 10, padding: "12px 8px", minHeight: 44, cursor: "pointer", color: CORES.texto, fontFamily: FONTES.corpo, textAlign: "left" }}
      >
        <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>
          {titulo} <span style={{ color: STATUS.neutro, fontWeight: 500 }}>· {quantidade}</span>
        </span>
        <span aria-hidden="true" style={{ display: "flex", color: STATUS.neutro, transform: abertoEstado ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}>
          <Icone nome="seta" tamanho={16} />
        </span>
      </button>
      {abertoEstado && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 8, padding: "2px 0 12px" }}>{children}</div>}
    </div>
  );
}

function CartaoGuia({ rota, rotulo }: { rota: string; rotulo: string }) {
  const info = infoTela(rota);
  return (
    <Link to={rota} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, background: SUPERFICIE.cartaoElevado, textDecoration: "none", color: CORES.texto, minHeight: 60, boxSizing: "border-box" }}>
      <span style={{ width: 38, height: 38, borderRadius: 10, background: STATUS.acaoSuave, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
        <Icone nome={simboloTela(rota)} tamanho={19} cor={STATUS.acaoClaro} />
      </span>
      <span style={{ minWidth: 0, fontFamily: FONTES.corpo }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{rotulo}</span>
        {info.descricao && <span style={{ display: "block", fontSize: 12.5, color: "#A1A1AA", marginTop: 2, lineHeight: 1.35 }}>{info.descricao}</span>}
      </span>
    </Link>
  );
}

export function Personalizar({ disponiveis, escolha, aoFechar, aoSalvar }: { disponiveis: Atalho[]; escolha: string[]; aoFechar: () => void; aoSalvar: (r: string[] | null) => void }) {
  // Ordem: escolhidos primeiro (na ordem salva), depois os demais.
  const [ordem, setOrdem] = useState<string[]>(() => [...escolha, ...disponiveis.map((d) => d.rota).filter((r) => !escolha.includes(r))]);
  const [marcados, setMarcados] = useState<string[]>(escolha);
  const porRota = new Map(disponiveis.map((d) => [d.rota, d]));
  const mover = (i: number, d: number) =>
    setOrdem((o) => {
      const j = i + d;
      if (j < 0 || j >= o.length) return o;
      const n = [...o];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const alternar = (r: string) => setMarcados((m) => (m.includes(r) ? m.filter((x) => x !== r) : [...m, r]));
  const botaoSeta: CSSProperties = { width: 40, height: 40, borderRadius: 10, border: "none", background: SUPERFICIE.cartaoHover, color: CORES.texto, cursor: "pointer", fontSize: 15 };

  return (
    <div onClick={aoFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "4vh 12px", overflowY: "auto" }}>
      <div role="dialog" aria-modal="true" aria-label="Personalizar acesso rápido" onClick={(e) => e.stopPropagation()} style={{ ...estiloCartao, background: SUPERFICIE.cartao, width: "100%", maxWidth: 560, padding: "1.4rem", boxSizing: "border-box" }}>
        <p style={{ ...titulo2, marginBottom: 4 }}>Personalizar acesso rápido</p>
        <p style={{ fontSize: 13, color: "#A1A1AA", margin: "0 0 14px", fontFamily: FONTES.corpo }}>Marque os atalhos que quer ver na tela inicial e use as setas para mudar a ordem.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "60vh", overflowY: "auto" }}>
          {ordem.map((r, i) => {
            const a = porRota.get(r);
            if (!a) return null;
            return (
              <label key={r} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, background: SUPERFICIE.cartaoElevado, cursor: "pointer" }}>
                <input type="checkbox" checked={marcados.includes(r)} onChange={() => alternar(r)} style={{ width: 20, height: 20, accentColor: STATUS.acao }} />
                <Icone nome={simboloTela(r)} tamanho={18} cor={STATUS.acaoClaro} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: CORES.texto, fontFamily: FONTES.corpo }}>
                  {a.rotulo}
                  <span style={{ display: "block", fontSize: 11.5, color: "#A1A1AA" }}>{a.grupo}</span>
                </span>
                <button type="button" style={botaoSeta} onClick={(e) => { e.preventDefault(); mover(i, -1); }} aria-label={`Subir ${a.rotulo}`}>↑</button>
                <button type="button" style={botaoSeta} onClick={(e) => { e.preventDefault(); mover(i, 1); }} aria-label={`Descer ${a.rotulo}`}>↓</button>
              </label>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap", marginTop: 16 }}>
          <button type="button" onClick={() => aoSalvar(null)} style={estiloBotaoNeutro}>
            Voltar ao padrão
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={aoFechar} style={estiloBotaoNeutro}>
              Cancelar
            </button>
            <button type="button" onClick={() => aoSalvar(ordem.filter((r) => marcados.includes(r)))} style={estiloBotaoAcao}>
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Atalhos() {
  const [versao, setVersao] = useState(0);
  const [personalizando, setPersonalizando] = useState(false);
  const [escolha, setEscolha] = useState<string[] | null>(lerEscolha());
  const [painel, setPainel] = useState<Painel | null>(() => painelEmCache());
  const [carregando, setCarregando] = useState(false);
  const guiaRef = useRef<HTMLDivElement>(null);

  // O menu pode mudar depois de conferir os acessos no servidor (Lavação, RH).
  useEffect(() => {
    const t = setTimeout(() => setVersao((v) => v + 1), 1500);
    return () => clearTimeout(t);
  }, []);

  const grupos = useMemo(() => gruposDoUsuario(), [versao]);
  const disponiveis = useMemo<Atalho[]>(() => {
    const vistos = new Set<string>();
    const lista: Atalho[] = [];
    for (const g of grupos) for (const i of g.itens) if (!vistos.has(i.rota)) {
      vistos.add(i.rota);
      lista.push({ rota: i.rota, rotulo: i.rotulo, grupo: g.titulo });
    }
    return lista;
  }, [grupos]);
  const rotasDaPessoa = useMemo(() => new Set(disponiveis.map((d) => d.rota)), [disponiveis]);
  const chaveRotas = useMemo(() => [...rotasDaPessoa].sort().join("|"), [rotasDaPessoa]);

  const padrao = useMemo(() => {
    const porRota = new Map(disponiveis.map((d) => [d.rota, d]));
    const primeiro = PRIORIDADE_ATALHOS.map((r) => porRota.get(r)).filter((a): a is Atalho => !!a);
    const resto = disponiveis.filter((d) => !PRIORIDADE_ATALHOS.includes(d.rota));
    return [...primeiro, ...resto].slice(0, MAX_ATALHOS_PADRAO);
  }, [disponiveis]);

  const atalhos = useMemo(() => {
    if (!escolha) return padrao;
    const porRota = new Map(disponiveis.map((d) => [d.rota, d]));
    return escolha.map((r) => porRota.get(r)).filter((a): a is Atalho => !!a);
  }, [escolha, disponiveis, padrao]);

  const recentes = useMemo(() => lerRecentes().filter((r) => rotasDaPessoa.has(r.rota)).slice(0, 5), [rotasDaPessoa]);
  const rotuloDe = useMemo(() => new Map(disponiveis.map((d) => [d.rota, d.rotulo])), [disponiveis]);

  const atualizar = useCallback(() => {
    setCarregando(true);
    obterPainel(rotasDaPessoa, true)
      .then(setPainel)
      .finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveRotas]);

  // Carrega ao abrir (usa o resumo recente, se houver) e quando o menu muda;
  // acompanha as atualizações feitas pelo sino de pendências.
  useEffect(() => {
    const doCache = () => {
      const c = painelEmCache();
      if (c) setPainel(c);
    };
    window.addEventListener("uzellar-painel", doCache);
    if (rotasDaPessoa.size > 0) obterPainel(rotasDaPessoa).then(setPainel).catch(() => undefined);
    return () => window.removeEventListener("uzellar-painel", doCache);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveRotas]);

  const salvar = (rotas: string[] | null) => {
    salvarEscolha(rotas);
    setEscolha(rotas);
    setPersonalizando(false);
  };

  const nome = primeiroNome();
  const temPainel = ROTAS_PAINEL.some((r) => rotasDaPessoa.has(r));
  const mostraBusca = !ehSupervisorPublico() && !perfilEstaEm("RH", "CLIENTE");

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <style>{`@media (max-width: 560px) { .uz-acao-texto { display: none; } }`}</style>
      <NavAdmin />
      <main style={{ flex: 1, padding: "1.75rem clamp(1rem, 3vw, 2rem) 3rem", minWidth: 0, fontFamily: FONTES.corpo }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
          {/* Saudação */}
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div>
              <p style={{ fontSize: 13, color: "#A1A1AA", margin: 0, fontWeight: 600 }}>{dataDeHoje()}</p>
              <h1 style={{ fontSize: "clamp(24px, 4vw, 30px)", fontWeight: 900, color: CORES.texto, margin: "4px 0 0", fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>
                {saudacao()}
                {nome ? `, ${nome}` : ""}
              </h1>
            </div>
            <BotaoTema />
          </div>

          {mostraBusca && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("uzellar-abrir-busca"))}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 48, padding: "0 16px", borderRadius: 14, border: "none", background: SUPERFICIE.cartao, color: "#A1A1AA", fontSize: 15, cursor: "pointer", fontFamily: FONTES.corpo, textAlign: "left" }}
            >
              <Icone nome="busca" tamanho={19} />
              <span style={{ flex: 1 }}>Buscar condomínio, posto, colaborador, protocolo…</span>
            </button>
          )}

          {/* Resumo do dia */}
          {temPainel && painel && painel.indicadores.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
              {painel.indicadores.map((ind) => {
                const cor = corDoTom(ind.tom);
                return (
                  <Link key={ind.id} to={ind.rota} style={{ ...estiloCartao, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8, textDecoration: "none", color: CORES.texto }}>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 13, fontWeight: 600, color: "#C4C4CC" }}>
                      {ind.rotulo}
                      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: cor.forte, flex: "none" }} />
                    </span>
                    <span style={{ fontSize: "clamp(24px, 5vw, 30px)", fontWeight: 800, lineHeight: 1.1, fontFamily: FONTES.titulo }}>{ind.valor}</span>
                    {ind.progresso !== undefined && (
                      <span aria-hidden="true" style={{ height: 6, borderRadius: 3, background: SUPERFICIE.cartaoHover, overflow: "hidden" }}>
                        <span style={{ display: "block", height: 6, width: `${Math.round(ind.progresso * 100)}%`, background: cor.forte }} />
                      </span>
                    )}
                    <span style={{ fontSize: 12.5, color: "#A1A1AA" }}>{ind.complemento}</span>
                  </Link>
                );
              })}
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 22, alignItems: "flex-start" }}>
            {/* Precisa de atenção */}
            {temPainel && (
              <section aria-labelledby="titulo-atencao" style={{ ...estiloCartao, flex: "3 1 440px", minWidth: 0, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <h2 id="titulo-atencao" style={titulo2}>Precisa de atenção</h2>
                  <button type="button" onClick={atualizar} disabled={carregando} style={{ ...estiloBotaoNeutro, minHeight: 36, padding: "0 12px", fontSize: 13, border: "none", background: SUPERFICIE.cartaoElevado, opacity: carregando ? 0.6 : 1 }}>
                    {carregando ? "Atualizando…" : "Atualizar"}
                  </button>
                </div>
                {!painel && <p style={{ margin: 0, fontSize: 14, color: "#A1A1AA" }}>Carregando as pendências…</p>}
                {painel && painel.pendencias.length === 0 && painel.falhas.length === 0 && (
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12, background: STATUS.concluidoSuave, color: STATUS.concluidoTexto, fontSize: 14, fontWeight: 700 }}>
                    <Icone nome="check" tamanho={20} cor={STATUS.concluido} />
                    Tudo em dia por aqui.
                  </div>
                )}
                {painel?.pendencias.map((p) => {
                  const cor = corDoTom(p.tom);
                  return (
                    <Link key={p.id} to={p.rota} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 14px", borderRadius: 12, background: SUPERFICIE.cartaoElevado, textDecoration: "none", color: CORES.texto, minHeight: 64, boxSizing: "border-box" }}>
                      <span style={{ width: 40, height: 40, borderRadius: 10, background: cor.suave, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                        <Icone nome={p.icone} tamanho={20} cor={cor.forte} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 14.5, fontWeight: 700 }}>{p.titulo}</span>
                        <span style={{ display: "block", fontSize: 12.5, color: "#A1A1AA", marginTop: 2, lineHeight: 1.35 }}>{p.detalhe}</span>
                      </span>
                      <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 700, color: STATUS.acaoClaro, flex: "none" }}>
                        <span className="uz-acao-texto">{p.acao}</span>
                        <Icone nome="seta" tamanho={14} />
                      </span>
                    </Link>
                  );
                })}
                {painel && painel.falhas.length > 0 && (
                  <p style={{ margin: 0, fontSize: 12.5, color: "#A1A1AA" }}>Não foi possível consultar agora: {painel.falhas.join(", ")}. Toque em Atualizar para tentar de novo.</p>
                )}
                {painel && <p style={{ margin: 0, fontSize: 11.5, color: CORES.textoMuted }}>Atualizado {quandoFoi(painel.atualizadoEm)}</p>}
              </section>
            )}

            {/* Acesso rápido */}
            <section aria-labelledby="titulo-acesso" style={{ ...estiloCartao, flex: "2 1 320px", minWidth: 0, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <h2 id="titulo-acesso" style={titulo2}>Acesso rápido</h2>
                <button type="button" onClick={() => setPersonalizando(true)} style={{ ...estiloBotaoNeutro, minHeight: 36, padding: "0 12px", fontSize: 13, border: "none", background: SUPERFICIE.cartaoElevado, display: "flex", alignItems: "center", gap: 6 }}>
                  <Icone nome="ajustes" tamanho={15} />
                  Personalizar
                </button>
              </div>
              {atalhos.length === 0 ? (
                <p style={{ fontSize: 14, color: "#A1A1AA", margin: 0 }}>
                  Nenhum atalho escolhido. Toque em <b>Personalizar</b>.
                </p>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 8 }}>
                  {atalhos.map((a) => (
                    <Link
                      key={a.rota}
                      to={a.rota}
                      title={infoTela(a.rota).descricao || a.rotulo}
                      style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 92, padding: "12px 8px", borderRadius: 12, background: SUPERFICIE.cartaoElevado, textDecoration: "none", color: CORES.texto, fontSize: 13, fontWeight: 700, textAlign: "center", lineHeight: 1.25, boxSizing: "border-box" }}
                    >
                      <Icone nome={simboloTela(a.rota)} tamanho={24} cor={STATUS.acaoClaro} />
                      {a.rotulo}
                    </Link>
                  ))}
                </div>
              )}
              <button type="button" onClick={() => guiaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} style={{ background: "transparent", border: "none", color: STATUS.acaoClaro, fontSize: 13, fontWeight: 700, cursor: "pointer", padding: "6px 0", alignSelf: "flex-start", fontFamily: FONTES.corpo }}>
                Ver todas as telas
              </button>
            </section>
          </div>

          {/* Últimas telas abertas */}
          {recentes.length > 0 && (
            <section aria-labelledby="titulo-recentes" style={{ ...estiloCartao, padding: 18 }}>
              <h2 id="titulo-recentes" style={{ ...titulo2, marginBottom: 6 }}>Últimas telas abertas</h2>
              {recentes.map((r, i) => (
                <Link key={r.rota} to={r.rota} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 4px", minHeight: 44, boxSizing: "border-box", borderTop: i === 0 ? "none" : `1px solid ${SUPERFICIE.linha}`, textDecoration: "none", color: CORES.texto, fontSize: 14 }}>
                  <Icone nome={simboloTela(r.rota)} tamanho={18} cor={STATUS.neutro} />
                  <span style={{ flex: 1, fontWeight: 600 }}>{rotuloDe.get(r.rota) ?? r.rota}</span>
                  <span style={{ fontSize: 12.5, color: "#A1A1AA" }}>{quandoFoi(r.em)}</span>
                </Link>
              ))}
            </section>
          )}

          {/* Guia de navegação: todas as telas da pessoa, por grupo do menu */}
          <section ref={guiaRef} aria-labelledby="titulo-guia" style={{ ...estiloCartao, padding: "18px 14px", scrollMarginTop: 80 }}>
            <h2 id="titulo-guia" style={{ ...titulo2, padding: "0 8px" }}>Todas as telas</h2>
            <p style={{ fontSize: 13, color: "#A1A1AA", margin: "4px 8px 6px" }}>Separadas como no menu. Toque num grupo para abrir ou fechar.</p>
            {grupos.map((g) => (
              <Secao key={g.titulo} titulo={g.titulo} quantidade={g.itens.length} aberta={grupos.length <= 2} chave={g.titulo}>
                {g.itens.map((i) => (
                  <CartaoGuia key={i.rota} rota={i.rota} rotulo={i.rotulo} />
                ))}
              </Secao>
            ))}
          </section>

          {/* Suporte */}
          <a href={linkSuporte()} target="_blank" rel="noreferrer" style={{ ...estiloCartao, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, textDecoration: "none", color: CORES.texto }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: STATUS.concluidoSuave, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
              <Icone nome="whatsapp" tamanho={20} cor={STATUS.concluido} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>Precisa de ajuda?</span>
              <span style={{ display: "block", fontSize: 13, color: "#A1A1AA", marginTop: 2 }}>Fale com o suporte pelo WhatsApp: (11) 97831-0647</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 700, color: STATUS.acaoClaro, whiteSpace: "nowrap" }}>
              Abrir
              <Icone nome="seta" tamanho={14} />
            </span>
          </a>
        </div>
      </main>

      {personalizando && <Personalizar disponiveis={disponiveis} escolha={escolha ?? padrao.map((d) => d.rota)} aoFechar={() => setPersonalizando(false)} aoSalvar={salvar} />}
    </div>
  );
}
