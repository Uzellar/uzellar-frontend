import type { CSSProperties } from "react";

// Design tokens extraídos do site institucional (ulrik.com.br) — usar
// esses valores em vez de repetir cores/fontes soltas em cada tela.

export const CORES = {
  fundo: "#0a0a0a",
  superficie: "#141414",
  superficie2: "#1a1a1a",
  borda: "rgba(255,255,255,0.08)",
  bordaSuave: "rgba(255,255,255,0.06)",
  texto: "#ffffff",
  textoSecundario: "#a8a8a8",
  textoMuted: "#6b6b6b",
  vermelho: "#FF3B3B",
  vermelhoSuave: "rgba(255,59,59,0.10)",
  vermelhoBorda: "rgba(255,59,59,0.20)",
};

export const FONTES = {
  titulo: "'Inter Tight', 'Inter', sans-serif",
  corpo: "'Inter', sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
};

// Cartão com efeito de vidro fosco (glassmorphism), usado no site
// institucional em painéis, badges e destaques.
export const estiloCartaoVidro: CSSProperties = {
  background: "rgba(255,255,255,0.03)",
  border: `1px solid ${CORES.borda}`,
  borderRadius: 20,
  backdropFilter: "blur(18px) saturate(140%)",
};

// Botão principal — pílula vermelha com brilho, igual ao "Solicitar
// Diagnóstico" do site institucional.
export const estiloBotaoPrimario: CSSProperties = {
  background: CORES.vermelho,
  color: "#fff",
  border: "none",
  borderRadius: 9999,
  fontFamily: FONTES.corpo,
  fontWeight: 600,
  boxShadow: "0 12px 40px -6px rgba(255,59,59,0.45), 0 0 0 1px rgba(255,255,255,0.06) inset",
  cursor: "pointer",
};

export const estiloBotaoSecundario: CSSProperties = {
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  borderRadius: 9999,
  fontFamily: FONTES.corpo,
  fontWeight: 600,
  backdropFilter: "blur(10px)",
  cursor: "pointer",
};

// Selo pequeno com pontinho vermelho pulsante + texto mono maiúsculo,
// igual ao badge "Segurança Inteligente" do hero do site institucional.
export const estiloBadge: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  borderRadius: 9999,
  padding: "6px 14px",
  background: "rgba(255,255,255,0.03)",
  border: `1px solid ${CORES.bordaSuave}`,
  backdropFilter: "blur(12px)",
  fontFamily: FONTES.mono,
  fontSize: 10,
  letterSpacing: "0.28em",
  textTransform: "uppercase" as const,
  color: CORES.textoSecundario,
};

// ---------------------------------------------------------------------
// PADRÃO VISUAL DA MODERNIZAÇÃO (12/2026) — item 16 do projeto:
// verde = concluído · amarelo = pendente · vermelho = exige atenção ·
// cinza = neutro · azul = ações e informações importantes.
// O vermelho da Ulrik fica para a marca e para o que exige atenção;
// botões de ação passam a ser azuis. Usar estes valores nas telas novas
// e nas telas que forem sendo modernizadas.
export const STATUS = {
  concluido: "#22C55E",
  concluidoSuave: "rgba(34,197,94,0.12)",
  concluidoTexto: "#86EFAC",
  pendente: "#F59E0B",
  pendenteSuave: "rgba(245,158,11,0.13)",
  pendenteTexto: "#FCD34D",
  atencao: "#EF4444",
  atencaoSuave: "rgba(239,68,68,0.13)",
  atencaoTexto: "#FCA5A5",
  neutro: "#A1A1AA",
  neutroSuave: "rgba(255,255,255,0.06)",
  acao: "#2563EB",
  acaoClaro: "#60A5FA",
  acaoSuave: "rgba(59,130,246,0.14)",
};

export type TomStatus = "concluido" | "pendente" | "atencao" | "neutro" | "acao";

export function corDoTom(tom: TomStatus): { forte: string; suave: string; texto: string } {
  switch (tom) {
    case "concluido":
      return { forte: STATUS.concluido, suave: STATUS.concluidoSuave, texto: STATUS.concluidoTexto };
    case "pendente":
      return { forte: STATUS.pendente, suave: STATUS.pendenteSuave, texto: STATUS.pendenteTexto };
    case "atencao":
      return { forte: STATUS.atencao, suave: STATUS.atencaoSuave, texto: STATUS.atencaoTexto };
    case "acao":
      return { forte: STATUS.acao, suave: STATUS.acaoSuave, texto: STATUS.acaoClaro };
    default:
      return { forte: STATUS.neutro, suave: STATUS.neutroSuave, texto: "#D4D4D8" };
  }
}

// Superfícies sem vidro, sombra ou brilho (pedido: menos efeitos).
export const SUPERFICIE = {
  cartao: "#151517",
  cartaoElevado: "#1B1B1E",
  cartaoHover: "#212125",
  linha: "rgba(255,255,255,0.07)",
};

export const estiloCartao: CSSProperties = {
  background: SUPERFICIE.cartao,
  borderRadius: 16,
};

// Botão de ação (azul, sem brilho). Altura mínima de 44 px para o dedo.
export const estiloBotaoAcao: CSSProperties = {
  background: STATUS.acao,
  color: "#fff",
  border: "none",
  borderRadius: 12,
  minHeight: 44,
  padding: "0 18px",
  fontFamily: FONTES.corpo,
  fontWeight: 700,
  fontSize: 14,
  cursor: "pointer",
};

export const estiloBotaoNeutro: CSSProperties = {
  background: "transparent",
  color: CORES.texto,
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: 12,
  minHeight: 44,
  padding: "0 16px",
  fontFamily: FONTES.corpo,
  fontWeight: 600,
  fontSize: 14,
  cursor: "pointer",
};
