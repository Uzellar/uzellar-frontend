import { API_URL, authHeaders, ehAdminMaster, getToken, perfilEstaEm } from "./api";

// Portal de RH / Gestão de Vagas (12/2026) — tipos e chamadas à API.
// Acesso: Administrador Master, perfil RH e supervisores com "Acesso ao
// Portal de RH" marcado na Configuração de usuários.

export type StatusVaga = "AGUARDANDO_APROVACAO" | "ABERTA" | "EM_TRIAGEM" | "CONTRATADO" | "AGUARDANDO_CONFIRMACAO" | "CONCLUIDA" | "CANCELADA" | "RECUSADA";
export type TipoVaga = "SUBSTITUICAO" | "AUMENTO_QUADRO" | "NOVA_VAGA";

import type { Sla } from "../components/SlaSelo";

export interface Vaga {
  sla?: Sla | null;
  importada?: boolean;
  id: string;
  numero: number;
  postoId: string;
  postoNome: string;
  tipo: TipoVaga;
  tipoRotulo: string;
  colaboradorAtualNome: string | null;
  funcao: string;
  turno: "DIURNO" | "NOTURNO" | null;
  escala: string;
  plantao: "IMPAR" | "PAR" | null;
  horario: string;
  motivo: string;
  observacao: string | null;
  status: StatusVaga;
  statusRotulo: string;
  contratadoNome: string | null;
  contratadoTelefone: string | null;
  previsaoInicio: string | null;
  observacaoRh: string | null;
  rhResponsavelNome: string | null;
  motivoCancelamento: string | null;
  canceladaPorNome: string | null;
  canceladaEm: string | null;
  concluidaEm: string | null;
  solicitanteNome: string;
  criadoEm: string;
  atualizadoEm: string;
  acoes: { iniciarTriagem: boolean; informarContratado: boolean; confirmar: boolean; cancelar: boolean; aprovar?: boolean; recusar?: boolean };
}

export interface HistoricoVaga {
  acao: string;
  descricao: string;
  usuarioNome: string | null;
  criadoEm: string;
}

export interface AcessoRh {
  acesso: boolean;
  rh: boolean;
  podeAbrir: boolean;
  veTudo: boolean;
  // Administrador Master ou Administrador do Portal de RH (ex.: Adriane).
  master?: boolean;
}

export interface ColaboradorPosto {
  id: string;
  nome: string;
  area: string;
  turno: string;
  funcao: string;
  escala: string;
  plantao: "IMPAR" | "PAR" | null;
  horario: string;
}

export interface OpcoesRh {
  tipos: { valor: TipoVaga; rotulo: string }[];
  funcoes: string[];
  escalas: string[];
  motivos: string[];
}

export const BASE_RH = `${API_URL}/api/rh`;

export async function apiRh<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  const r = await fetch(`${BASE_RH}${caminho}`, { ...opcoes, headers: { ...authHeaders(), ...(opcoes.headers ?? {}) } });
  if (!r.ok) {
    const dados = await r.json().catch(() => ({}));
    const msg = Array.isArray(dados.message) ? dados.message[0] : dados.message;
    throw new Error(msg ?? "Não foi possível concluir. Tente de novo.");
  }
  return r.json();
}

export function json(metodo: string, dados: unknown): RequestInit {
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

export const ORDEM_STATUS: StatusVaga[] = ["AGUARDANDO_APROVACAO", "ABERTA", "EM_TRIAGEM", "CONTRATADO", "AGUARDANDO_CONFIRMACAO", "CONCLUIDA", "CANCELADA", "RECUSADA"];

// Etapas antes do RH (aprovação do Admin Master): o perfil RH não vê.
export const ANTES_DO_RH: StatusVaga[] = ["AGUARDANDO_APROVACAO", "RECUSADA"];

export const NOME_STATUS: Record<StatusVaga, string> = {
  AGUARDANDO_APROVACAO: "Aguardando aprovação",
  ABERTA: "Aberta",
  EM_TRIAGEM: "Em triagem",
  CONTRATADO: "Contratado",
  AGUARDANDO_CONFIRMACAO: "Aguardando confirmação",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
  RECUSADA: "Recusada",
};

export const COR_STATUS: Record<StatusVaga, { cor: string; fundo: string; borda: string }> = {
  AGUARDANDO_APROVACAO: { cor: "#fb923c", fundo: "rgba(251,146,60,0.12)", borda: "rgba(251,146,60,0.35)" },
  ABERTA: { cor: "#60a5fa", fundo: "rgba(96,165,250,0.12)", borda: "rgba(96,165,250,0.35)" },
  EM_TRIAGEM: { cor: "#a78bfa", fundo: "rgba(167,139,250,0.12)", borda: "rgba(167,139,250,0.35)" },
  CONTRATADO: { cor: "#34d399", fundo: "rgba(52,211,153,0.10)", borda: "rgba(52,211,153,0.35)" },
  AGUARDANDO_CONFIRMACAO: { cor: "#f59e0b", fundo: "rgba(245,158,11,0.12)", borda: "rgba(245,158,11,0.35)" },
  CONCLUIDA: { cor: "#22c55e", fundo: "rgba(34,197,94,0.10)", borda: "rgba(34,197,94,0.35)" },
  CANCELADA: { cor: "#8a8a8a", fundo: "rgba(255,255,255,0.04)", borda: "rgba(255,255,255,0.12)" },
  RECUSADA: { cor: "#f87171", fundo: "rgba(248,113,113,0.10)", borda: "rgba(248,113,113,0.35)" },
};

export function dataBr(aaaaMmDd: string | null) {
  if (!aaaaMmDd) return "";
  return `${aaaaMmDd.slice(8, 10)}/${aaaaMmDd.slice(5, 7)}/${aaaaMmDd.slice(0, 4)}`;
}

export function dataHoraBr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function ehControlador(funcao: string) {
  return /controlador/i.test(funcao) || /porteir/i.test(funcao);
}

// ---- Menu: quem vê "Portal de RH" ----
// Master e perfil RH sempre. Os demais: guardado no navegador e conferido
// no servidor ao abrir o menu (atualiza se o Master liberou/tirou).
const CHAVE = "uzellar_rh";

export function temAcessoRh(): boolean {
  if (ehAdminMaster() || perfilEstaEm("RH")) return true;
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

let conferidoPara: string | null = null;
export function conferirAcessoRh(aoMudar: () => void) {
  const token = getToken();
  if (!token || ehAdminMaster() || perfilEstaEm("RH") || conferidoPara === token) return;
  conferidoPara = token;
  fetch(`${BASE_RH}/acesso`, { headers: authHeaders() })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return;
      const valor = d.acesso ? "1" : "0";
      let anterior: string | null = null;
      try {
        anterior = localStorage.getItem(CHAVE);
        localStorage.setItem(CHAVE, valor);
      } catch {
        /* sem armazenamento */
      }
      if ((anterior === "1") !== (valor === "1")) aoMudar();
    })
    .catch(() => undefined);
}
