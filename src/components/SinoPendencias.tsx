import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Icone from "./Icone";
import { obterPainel, painelEmCache, quandoFoi, ROTAS_PAINEL, type Painel } from "../lib/inicio";
import { CORES, FONTES, STATUS, SUPERFICIE, corDoTom } from "../theme";

// Central de pendências (12/2026, modernização): o sino do menu mostra as
// mesmas pendências do "Precisa de atenção" do Início (mesmos dados, mesmas
// permissões), em qualquer tela. Cada item leva direto para a tela certa.

export function temPainel(rotas: Set<string>) {
  return ROTAS_PAINEL.some((r) => rotas.has(r));
}

export default function SinoPendencias({ rotas, tamanho = 40 }: { rotas: Set<string>; tamanho?: number }) {
  const [painel, setPainel] = useState<Painel | null>(() => painelEmCache());
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const chave = [...rotas].sort().join("|");

  useEffect(() => {
    const atualizarDoCache = () => setPainel(painelEmCache());
    window.addEventListener("uzellar-painel", atualizarDoCache);
    obterPainel(rotas)
      .then(setPainel)
      .catch(() => undefined);
    return () => window.removeEventListener("uzellar-painel", atualizarDoCache);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  const atualizar = () => {
    setCarregando(true);
    obterPainel(rotas, true)
      .then(setPainel)
      .catch(() => undefined)
      .finally(() => setCarregando(false));
  };

  const abrir = () => {
    setAberto(true);
    if (!painelEmCache()) atualizar();
  };

  const qtd = painel?.pendencias.length ?? 0;
  const temAtencao = painel?.pendencias.some((p) => p.tom === "atencao");

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        aria-label={qtd ? `Central de pendências: ${qtd} ${qtd === 1 ? "pendência" : "pendências"}` : "Central de pendências"}
        style={{ position: "relative", width: tamanho, height: tamanho, borderRadius: 12, border: "none", background: SUPERFICIE.cartaoElevado, color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}
      >
        <Icone nome="sino" tamanho={20} />
        {qtd > 0 && (
          <span
            aria-hidden="true"
            style={{ position: "absolute", top: -5, right: -5, minWidth: 19, height: 19, padding: "0 5px", boxSizing: "border-box", borderRadius: 10, background: temAtencao ? STATUS.atencao : STATUS.pendente, color: temAtencao ? "#fff" : "#1a1300", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONTES.corpo }}
          >
            {qtd}
          </span>
        )}
      </button>

      {aberto && (
        <div onClick={() => setAberto(false)} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,0.55)", display: "flex", justifyContent: "flex-end" }}>
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Central de pendências"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(420px, 100vw)", height: "100%", boxSizing: "border-box", background: "#0E0E10", borderLeft: `1px solid ${SUPERFICIE.linha}`, padding: "calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 12, overflowY: "auto", fontFamily: FONTES.corpo }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, flex: 1, fontSize: 18, fontWeight: 800, color: CORES.texto, fontFamily: FONTES.titulo }}>Pendências</h2>
              <button type="button" onClick={atualizar} disabled={carregando} style={{ minHeight: 40, padding: "0 12px", borderRadius: 10, border: "none", background: SUPERFICIE.cartaoElevado, color: CORES.texto, fontSize: 13, fontWeight: 600, cursor: "pointer", opacity: carregando ? 0.6 : 1, fontFamily: FONTES.corpo }}>
                {carregando ? "Atualizando…" : "Atualizar"}
              </button>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" style={{ width: 40, height: 40, borderRadius: 10, border: "none", background: SUPERFICIE.cartaoElevado, color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icone nome="fechar" tamanho={18} />
              </button>
            </div>

            {!painel && <p style={{ margin: 0, fontSize: 14, color: "#A1A1AA" }}>Carregando…</p>}
            {painel && painel.pendencias.length === 0 && painel.falhas.length === 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px", borderRadius: 12, background: STATUS.concluidoSuave, color: STATUS.concluidoTexto, fontSize: 14, fontWeight: 700 }}>
                <Icone nome="check" tamanho={20} cor={STATUS.concluido} />
                Nenhuma pendência agora.
              </div>
            )}
            {painel?.pendencias.map((p) => {
              const cor = corDoTom(p.tom);
              return (
                <Link
                  key={p.id}
                  to={p.rota}
                  onClick={() => setAberto(false)}
                  style={{ display: "flex", gap: 12, padding: 12, borderRadius: 12, background: SUPERFICIE.cartao, textDecoration: "none", color: CORES.texto }}
                >
                  <span style={{ width: 38, height: 38, borderRadius: 10, background: cor.suave, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                    <Icone nome={p.icone} tamanho={19} cor={cor.forte} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{p.titulo}</span>
                    <span style={{ display: "block", fontSize: 12.5, color: "#A1A1AA", marginTop: 2, lineHeight: 1.35 }}>{p.detalhe}</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 6, fontSize: 13, fontWeight: 700, color: STATUS.acaoClaro }}>
                      {p.acao}
                      <Icone nome="seta" tamanho={13} />
                    </span>
                  </span>
                </Link>
              );
            })}
            {painel && painel.falhas.length > 0 && <p style={{ margin: 0, fontSize: 12.5, color: "#A1A1AA" }}>Não foi possível consultar agora: {painel.falhas.join(", ")}.</p>}
            {painel && <p style={{ margin: 0, fontSize: 11.5, color: CORES.textoMuted }}>Atualizado {quandoFoi(painel.atualizadoEm)}</p>}
          </aside>
        </div>
      )}
    </>
  );
}
