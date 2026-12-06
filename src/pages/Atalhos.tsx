import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import NavAdmin, { gruposDoUsuario } from "../components/NavAdmin";
import BotaoTema from "../components/BotaoTema";
import { CORES, FONTES, estiloBotaoPrimario, estiloBotaoSecundario, estiloCartaoVidro } from "../theme";
import { getToken } from "../lib/api";
import { infoTela } from "../lib/telas";
import { linkSuporte } from "../lib/tema";

// TELA INICIAL — Atalhos (12/2026). Cartões com as telas que a pessoa
// pode acessar (cada perfil vê só as suas), com "Personalizar" para
// escolher e ordenar os atalhos, guia de navegação completo e botão de
// suporte pelo WhatsApp. A personalização fica guardada neste aparelho.

interface Atalho {
  rota: string;
  rotulo: string;
  grupo: string;
}

function usuarioAtual(): string {
  try {
    const parte = (getToken() ?? "").split(".")[1];
    const dados = JSON.parse(atob(parte.replace(/-/g, "+").replace(/_/g, "/")));
    return String(dados.sub ?? dados.id ?? "anonimo");
  } catch {
    return "anonimo";
  }
}

const chave = () => `uzellar_atalhos_${usuarioAtual()}`;

function lerEscolha(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(chave()) ?? "null");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null;
  }
}

function salvarEscolha(rotas: string[] | null) {
  try {
    if (rotas) localStorage.setItem(chave(), JSON.stringify(rotas));
    else localStorage.removeItem(chave());
  } catch {
    /* sem armazenamento */
  }
}

const iconeCaixa: CSSProperties = {
  width: 52,
  height: 52,
  minWidth: 52,
  borderRadius: 14,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 24,
  background: CORES.vermelhoSuave,
  border: `1px solid ${CORES.vermelhoBorda}`,
};

function Cartao({ a }: { a: Atalho }) {
  const info = infoTela(a.rota);
  return (
    <Link
      to={a.rota}
      style={{
        ...estiloCartaoVidro,
        borderRadius: 16,
        padding: "16px 18px",
        display: "flex",
        alignItems: "center",
        gap: 16,
        textDecoration: "none",
        color: CORES.texto,
        minHeight: 88,
        boxSizing: "border-box",
      }}
    >
      <span style={iconeCaixa}>
        <span className="uz-manter-cor">{info.icone}</span>
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 700, fontFamily: FONTES.corpo }}>{a.rotulo}</span>
        <span style={{ display: "block", fontSize: 10, letterSpacing: "0.14em", textTransform: "uppercase", color: CORES.textoMuted, marginTop: 3, fontFamily: FONTES.corpo }}>
          {a.grupo}
        </span>
        {info.descricao && <span style={{ display: "block", fontSize: 12, color: CORES.textoSecundario, marginTop: 5, fontFamily: FONTES.corpo }}>{info.descricao}</span>}
      </span>
    </Link>
  );
}

function Personalizar({ disponiveis, escolha, aoFechar, aoSalvar }: { disponiveis: Atalho[]; escolha: string[]; aoFechar: () => void; aoSalvar: (r: string[] | null) => void }) {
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
  const botaoSeta: CSSProperties = { width: 32, height: 32, borderRadius: 8, border: `1px solid ${CORES.borda}`, background: "transparent", color: CORES.textoSecundario, cursor: "pointer" };

  return (
    <div onClick={aoFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "4vh 12px", overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ ...estiloCartaoVidro, background: CORES.superficie, width: "100%", maxWidth: 560, padding: "1.4rem", boxSizing: "border-box" }}>
        <p style={{ fontSize: 18, fontWeight: 800, color: CORES.texto, margin: "0 0 4px", fontFamily: FONTES.titulo }}>Personalizar atalhos</p>
        <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "0 0 14px", fontFamily: FONTES.corpo }}>Marque os atalhos que quer ver na tela inicial e use as setas para mudar a ordem.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "60vh", overflowY: "auto" }}>
          {ordem.map((r, i) => {
            const a = porRota.get(r);
            if (!a) return null;
            return (
              <div key={r} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, background: "rgba(255,255,255,0.03)" }}>
                <input type="checkbox" checked={marcados.includes(r)} onChange={() => alternar(r)} style={{ width: 18, height: 18, accentColor: CORES.vermelho }} />
                <span className="uz-manter-cor" style={{ fontSize: 18 }}>{infoTela(r).icone}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: CORES.texto, fontFamily: FONTES.corpo }}>
                  {a.rotulo}
                  <span style={{ display: "block", fontSize: 10, color: CORES.textoMuted, letterSpacing: "0.1em", textTransform: "uppercase" }}>{a.grupo}</span>
                </span>
                <button type="button" style={botaoSeta} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
                <button type="button" style={botaoSeta} onClick={() => mover(i, 1)} aria-label="Descer">↓</button>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap", marginTop: 16 }}>
          <button type="button" onClick={() => aoSalvar(null)} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}>
            Voltar ao padrão
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}>
              Cancelar
            </button>
            <button type="button" onClick={() => aoSalvar(ordem.filter((r) => marcados.includes(r)))} style={{ ...estiloBotaoPrimario, height: 40, padding: "0 18px", fontSize: 13 }}>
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
  const [guiaAberto, setGuiaAberto] = useState(false);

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

  const atalhos = useMemo(() => {
    if (!escolha) return disponiveis;
    const porRota = new Map(disponiveis.map((d) => [d.rota, d]));
    return escolha.map((r) => porRota.get(r)).filter((a): a is Atalho => !!a);
  }, [escolha, disponiveis]);

  const salvar = (rotas: string[] | null) => {
    salvarEscolha(rotas);
    setEscolha(rotas);
    setPersonalizando(false);
  };

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2rem 1.25rem 3rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1060, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
            <div>
              <p style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Início</p>
              <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "4px 0 0", fontFamily: FONTES.corpo }}>Bem-vindo(a) ao Uzellar. Escolha por onde começar.</p>
            </div>
            <BotaoTema />
          </div>

          <div
            style={{
              borderRadius: 20,
              padding: "18px 20px",
              display: "flex",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap",
              background: "linear-gradient(135deg, #FF3B3B 0%, #c81e1e 100%)",
              boxShadow: "0 16px 40px -14px rgba(255,59,59,0.55)",
              marginBottom: 18,
            }}
          >
            <span style={{ ...iconeCaixa, background: "rgba(255,255,255,0.95)", border: "none" }}>
              <span>🧭</span>
            </span>
            <span style={{ flex: "1 1 220px", minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 18, fontWeight: 800, color: "#fff", fontFamily: FONTES.titulo }}>Atalhos da tela inicial</span>
              <span style={{ display: "block", fontSize: 13, color: "rgba(255,255,255,0.88)", marginTop: 2, fontFamily: FONTES.corpo }}>Acesso rápido aos recursos que você mais utiliza</span>
            </span>
            <button
              type="button"
              onClick={() => setPersonalizando(true)}
              style={{ height: 42, padding: "0 18px", borderRadius: 12, border: "none", background: "#fff", color: "#c81e1e", fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: FONTES.corpo }}
            >
              ⚙️ Personalizar
            </button>
          </div>

          {atalhos.length === 0 ? (
            <div style={{ ...estiloCartaoVidro, padding: "2rem", textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>
              Nenhum atalho escolhido. Toque em <b>Personalizar</b> para escolher.
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
              {atalhos.map((a) => (
                <Cartao key={a.rota} a={a} />
              ))}
            </div>
          )}

          {/* Guia de navegação: todas as telas que a pessoa acessa, por grupo */}
          <div style={{ ...estiloCartaoVidro, padding: "1.1rem 1.2rem", marginTop: 22 }}>
            <button
              type="button"
              onClick={() => setGuiaAberto((v) => !v)}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", cursor: "pointer", color: CORES.texto, padding: 0, fontFamily: FONTES.corpo }}
            >
              <span style={{ textAlign: "left" }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>
                  <span className="uz-manter-cor">📖</span> Guia de navegação
                </span>
                <span style={{ display: "block", fontSize: 12, color: CORES.textoSecundario, marginTop: 2 }}>Todas as telas que você pode acessar e para que serve cada uma.</span>
              </span>
              <span style={{ fontSize: 12, color: CORES.textoSecundario, transform: guiaAberto ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.15s" }}>▾</span>
            </button>
            {guiaAberto && (
              <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 16 }}>
                {grupos.map((g) => (
                  <div key={g.titulo}>
                    <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: CORES.vermelho, margin: "0 0 6px", fontFamily: FONTES.corpo }}>{g.titulo}</p>
                    {g.itens.map((i) => (
                      <Link key={i.rota} to={i.rota} style={{ display: "flex", gap: 10, padding: "7px 0", borderBottom: `1px solid ${CORES.bordaSuave}`, textDecoration: "none", alignItems: "flex-start" }}>
                        <span className="uz-manter-cor" style={{ fontSize: 16, width: 22 }}>{infoTela(i.rota).icone}</span>
                        <span style={{ fontSize: 13, fontFamily: FONTES.corpo }}>
                          <span style={{ color: CORES.texto, fontWeight: 600 }}>{i.rotulo}</span>
                          {infoTela(i.rota).descricao && <span style={{ color: CORES.textoSecundario }}> — {infoTela(i.rota).descricao}</span>}
                        </span>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Suporte */}
          <a
            href={linkSuporte()}
            target="_blank"
            rel="noreferrer"
            style={{ ...estiloCartaoVidro, marginTop: 14, padding: "14px 18px", display: "flex", alignItems: "center", gap: 14, textDecoration: "none", color: CORES.texto, border: "1px solid rgba(34,197,94,0.35)" }}
          >
            <span style={{ ...iconeCaixa, background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.35)" }}>
              <span className="uz-manter-cor">💬</span>
            </span>
            <span style={{ flex: 1, minWidth: 0, fontFamily: FONTES.corpo }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>Precisa de ajuda?</span>
              <span style={{ display: "block", fontSize: 12, color: CORES.textoSecundario, marginTop: 2 }}>Fale com o suporte pelo WhatsApp: (11) 97831-0647</span>
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#22c55e", whiteSpace: "nowrap" }}>Abrir →</span>
          </a>
        </div>
      </div>

      {personalizando && <Personalizar disponiveis={disponiveis} escolha={escolha ?? disponiveis.map((d) => d.rota)} aoFechar={() => setPersonalizando(false)} aoSalvar={salvar} />}
    </div>
  );
}
