import type { ReactNode } from "react";
import { ehAdminMaster } from "../lib/api";
import Icone, { type NomeIcone } from "./Icone";

// Padrão visual do Administrador Master (12/2026): sem emojis nos títulos,
// abas e botões. Os demais perfis continuam vendo a tela como sempre foi.

const INICIO_EMOJI = /^[\p{Extended_Pictographic}\u{FE0F}\u{200D}]+\s*/u;

// Texto com emoji na frente → só o texto (Master) ou igual (demais perfis).
export function limpo(texto: string): string {
  return ehAdminMaster() ? texto.replace(INICIO_EMOJI, "") : texto;
}

// Emoji solto na tela: some (ou vira ícone desenhado) para o Master.
export default function Emoji({ children, icone, tamanho = 16 }: { children: ReactNode; icone?: NomeIcone; tamanho?: number }) {
  if (!ehAdminMaster()) return <>{children}</>;
  if (!icone) return null;
  return <Icone nome={icone} tamanho={tamanho} style={{ display: "inline-block", verticalAlign: "-0.18em", marginRight: 6 }} />;
}
