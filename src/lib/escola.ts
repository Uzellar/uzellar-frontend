import { API_URL, authHeaders } from "./api";

// Escola Ulrik / ZellarHub (12/2026) — tipos e chamadas à API.

export type AreaEscola = "PORTARIA" | "ZELADORIA" | "LIMPEZA" | "TODAS";
export type StatusQuestao = "RASCUNHO" | "APROVADA" | "ARQUIVADA";

export const AREA_NOME: Record<AreaEscola, string> = {
  PORTARIA: "Portaria",
  ZELADORIA: "Zeladoria e Manutenção",
  LIMPEZA: "Limpeza",
  TODAS: "Todas as áreas",
};

export const STATUS_QUESTAO_NOME: Record<StatusQuestao, string> = {
  RASCUNHO: "Rascunho",
  APROVADA: "Aprovada",
  ARQUIVADA: "Arquivada",
};

export interface Questao {
  id: string;
  condominioId: string | null;
  condominioNome: string;
  area: AreaEscola;
  enunciado: string;
  alternativas: string[];
  correta: number;
  fonte: string | null;
  status: StatusQuestao;
  criadoPorNome: string | null;
  aprovadoPorNome: string | null;
  aprovadoEm: string | null;
  criadoEm: string;
}

export interface CondominioEscola {
  id: string;
  nome: string;
  questoesAprovadas: number;
  provas: number;
}

export interface Avaliacao {
  id: string;
  condominioId: string;
  condominioNome: string;
  postoNome: string | null;
  colaboradorNome: string;
  area: string;
  areaNome: string;
  acertos: number | null;
  total: number;
  nota: number | null;
  aprovado: boolean | null;
  iniciadaEm: string;
  concluidaEm: string | null;
  validadoPorNome: string | null;
  validadoEm: string | null;
  observacaoSupervisor: string | null;
  liberadaCliente: boolean;
  questoes?: { enunciado: string; alternativas: string[]; correta: number; resposta: number | null }[];
}

export interface ResumoAvaliacoes {
  total: number;
  aprovados: number;
  reforco: number;
  media: number | null;
  pendentesValidacao: number;
}

const BASE = `${API_URL}/api/escola`;

async function chamar<T>(url: string, opcoes: RequestInit = {}, comLogin = true): Promise<T> {
  const r = await fetch(url, { ...opcoes, headers: { ...(comLogin ? authHeaders() : {}), ...(opcoes.headers ?? {}) } });
  if (!r.ok) {
    const dados = await r.json().catch(() => ({}));
    const msg = Array.isArray(dados.message) ? dados.message[0] : dados.message;
    throw new Error(msg ?? "Não foi possível concluir. Tente de novo.");
  }
  return r.json();
}

export function apiEscola<T>(caminho: string, opcoes: RequestInit = {}) {
  return chamar<T>(`${BASE}${caminho}`, opcoes);
}

// Prova pelo QR Code: sem login.
export function apiProva<T>(caminho: string, opcoes: RequestInit = {}) {
  return chamar<T>(`${BASE}/publico${caminho}`, opcoes, false);
}

export function json(metodo: string, dados: unknown): RequestInit {
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

export function nota(n: number | null | undefined) {
  return n == null ? "—" : n.toFixed(1).replace(".", ",");
}

export function dataHoraBr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function diasAtras(dias: number) {
  return new Date(Date.now() - dias * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export const LETRAS = ["A", "B", "C", "D", "E"];
