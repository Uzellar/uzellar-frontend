// Tema claro / escuro (12/2026). O U-Zellar foi desenhado no escuro; o
// tema claro é feito por inversão de cores na página inteira (com fotos,
// QR Codes e logos voltando às cores originais). A escolha fica guardada
// neste aparelho.

export type Tema = "escuro" | "claro";
const CHAVE = "uzellar_tema";

export function getTema(): Tema {
  try {
    return localStorage.getItem(CHAVE) === "claro" ? "claro" : "escuro";
  } catch {
    return "escuro";
  }
}

export function aplicarTema(tema: Tema = getTema()) {
  document.documentElement.setAttribute("data-tema", tema);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tema === "claro" ? "#f5f5f5" : "#0a0a0a");
}

export function setTema(tema: Tema) {
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    /* sem armazenamento */
  }
  aplicarTema(tema);
  window.dispatchEvent(new Event("uzellar-tema"));
}

// Suporte pelo WhatsApp (Filipi).
export const WHATSAPP_SUPORTE = "5511978310647";
export function linkSuporte(mensagem = "Olá! Preciso de ajuda com o Uzellar.") {
  return `https://wa.me/${WHATSAPP_SUPORTE}?text=${encodeURIComponent(mensagem)}`;
}
