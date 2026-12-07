import { API_URL, authHeaders } from "./api";

// Portal do Cliente (12/2026) — tipos e chamadas à API.
// Cliente = usuário com perfil CLIENTE: vê só os condomínios vinculados e
// os módulos liberados pelo Administrador Master (o servidor confere tudo).

export interface Modulos {
  solicita: boolean;
  zellarhub: boolean;
  visitas: boolean;
}

export const NOME_MODULO: Record<keyof Modulos, string> = {
  solicita: "Solicita Rápido",
  zellarhub: "ZellarHub — Escola Ulrik",
  visitas: "Visitas da supervisão",
};

export const ICONE_MODULO: Record<keyof Modulos, string> = {
  solicita: "📨",
  zellarhub: "🎓",
  visitas: "👷",
};

export const DESCRICAO_MODULO: Record<keyof Modulos, string> = {
  solicita: "Acompanhe as demandas registradas pelos moradores, do pedido à conclusão.",
  zellarhub: "Treinamentos e avaliações dos colaboradores do seu condomínio.",
  visitas: "Frequência das visitas da supervisão Ulrik, com data, horário e supervisor.",
};

export interface ClientePortal {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  ativo: boolean;
  criadoEm: string;
  documento: string | null;
  cargo: string | null;
  observacao: string | null;
  modulos: Modulos;
  condominios: { id: string; nome: string }[];
}

export interface HistoricoCliente {
  acao: string;
  descricao: string;
  usuarioNome: string | null;
  criadoEm: string;
}

export interface MeCliente {
  nome: string;
  condominios: { id: string; nome: string; endereco: string }[];
  modulos: Modulos;
}

export type StatusSolicitacao = "ABERTA" | "RECEBIDA" | "EM_ANDAMENTO" | "CONCLUIDA" | "CANCELADA";

export interface SolicitacaoCliente {
  id: string;
  protocolo: string;
  tipo: string;
  descricao: string;
  status: StatusSolicitacao;
  criadoEm: string;
  concluidaEm: string | null;
  condominioNome: string;
  localNome: string;
  responsavelNome: string | null;
}

export interface ListaSolicitacoesCliente {
  periodo: { de: string; ate: string };
  contagem: { abertas: number; emAndamento: number; concluidas: number; canceladas: number; total: number };
  solicitacoes: SolicitacaoCliente[];
  limitado: boolean;
}

export interface DetalheSolicitacaoCliente extends SolicitacaoCliente {
  fotoUrl: string | null;
  historico: { criadoEm: string; statusAnterior: StatusSolicitacao | null; statusNovo: StatusSolicitacao | null; observacao: string | null; usuarioNome: string | null }[];
}

export interface VisitasCliente {
  periodo: { de: string; ate: string };
  total: number;
  porCondominio: { condominioId: string; nome: string; total: number; ultima: string | null }[];
  porSupervisor: { nome: string; total: number }[];
  visitas: { id: string; condominioNome: string; supervisorNome: string; turno: "DIURNO" | "NOTURNO" | "LIMPEZA"; iniciadaEm: string; concluidaEm: string }[];
  limitado: boolean;
}

export const STATUS_NOME: Record<StatusSolicitacao, string> = {
  ABERTA: "Aberta",
  RECEBIDA: "Recebida",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
};

export const STATUS_COR: Record<StatusSolicitacao, string> = {
  ABERTA: "#f59e0b",
  RECEBIDA: "#f59e0b",
  EM_ANDAMENTO: "#60a5fa",
  CONCLUIDA: "#22c55e",
  CANCELADA: "#8a8a8a",
};

export const TIPO_NOME: Record<string, string> = {
  LIMPEZA: "Limpeza",
  MANUTENCAO: "Manutenção",
  PORTARIA: "Portaria",
  SEGURANCA: "Segurança",
};

export const TURNO_NOME: Record<string, string> = {
  DIURNO: "Diurno",
  NOTURNO: "Noturno",
  LIMPEZA: "Limpeza",
};

const BASE = `${API_URL}/api/portal-cliente`;

export async function apiPortal<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  const r = await fetch(`${BASE}${caminho}`, { ...opcoes, headers: { ...authHeaders(), ...(opcoes.headers ?? {}) } });
  if (!r.ok) {
    const dados = await r.json().catch(() => ({}));
    const msg = Array.isArray(dados.message) ? dados.message[0] : dados.message;
    throw new Error(msg ?? "Não foi possível concluir. Tente de novo.");
  }
  return r.json();
}

export function corpo(metodo: string, dados: unknown): RequestInit {
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

export function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function diasAtras(dias: number) {
  return new Date(Date.now() - dias * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function dataHoraBr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function dataBr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function horaBr(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

export function querystring(params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}
