import { API_URL, authHeaders, ehAdminMaster, getToken } from "./api";

// Lavação (12/2026) — tipos e chamadas à API.
// Acesso: Administrador Master ou quem tiver "Acesso à Lavação" marcado
// na Configuração de usuários (hoje, a Monica), só nos condomínios dela.

export type StatusLavacao = "PROGRAMADA" | "REALIZADA" | "CANCELADA";
// Situação exibida: PENDENTE = programada com data já passada.
export type SituacaoLavacao = StatusLavacao | "PENDENTE";

export interface Programacao {
  id: string;
  condominioId: string;
  condominioNome: string;
  data: string; // AAAA-MM-DD (primeiro dia)
  dataFim: string; // último dia (igual a "data" quando é um dia só)
  quantidadeFuncionarios: number;
  maquinarios: string[];
  locais: string[];
  observacoes: string | null;
  status: StatusLavacao;
  situacao: SituacaoLavacao;
  motivoCancelamento: string | null;
  realizadaEm: string | null;
  realizadaPorNome: string | null;
  canceladaEm: string | null;
  canceladaPorNome: string | null;
  criadoPorNome: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface HistoricoLavacao {
  acao: string;
  descricao: string;
  usuarioNome: string | null;
  criadoEm: string;
}

export interface DashboardLavacao {
  ano: string;
  hoje: string;
  totais: {
    programadasNoAno: number;
    realizadas: number;
    proximas: number;
    pendentes: number;
    canceladas: number;
    funcionariosPrevistos: number;
    condominiosAtendidos: number;
  };
  proximas: Programacao[];
  pendentes: Programacao[];
  porCondominio: { condominioId: string; nome: string; total: number; realizadas: number; pendentes: number; proxima: string | null }[];
  maquinarios: { nome: string; quantidade: number }[];
  locais: { nome: string; quantidade: number }[];
  porMes: { rotulo: string; realizadas: number; programadas: number; pendentes: number }[];
}

export const BASE_LAVACAO = `${API_URL}/api/lavacao`;

export class ErroLavacao extends Error {
  constructor(mensagem: string, public status: number, public codigo?: string) {
    super(mensagem);
  }
}

export async function apiLavacao<T>(caminho: string, opcoes: RequestInit = {}): Promise<T> {
  const r = await fetch(`${BASE_LAVACAO}${caminho}`, { ...opcoes, headers: { ...authHeaders(), ...(opcoes.headers ?? {}) } });
  if (!r.ok) {
    const dados = await r.json().catch(() => ({}));
    const msg = Array.isArray(dados.message) ? dados.message[0] : dados.message;
    throw new ErroLavacao(msg ?? "Não foi possível concluir. Tente de novo.", r.status, dados.codigo);
  }
  return r.json();
}

export function json(metodo: string, dados: unknown): RequestInit {
  return { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

export const NOME_SITUACAO: Record<SituacaoLavacao, string> = {
  PROGRAMADA: "Programada",
  PENDENTE: "Pendente",
  REALIZADA: "Realizada",
  CANCELADA: "Cancelada",
};

// Cores das situações (mesmos tons usados no restante do U-Zellar).
export const COR_SITUACAO: Record<SituacaoLavacao, { cor: string; fundo: string; borda: string }> = {
  PROGRAMADA: { cor: "#60a5fa", fundo: "rgba(96,165,250,0.12)", borda: "rgba(96,165,250,0.35)" },
  PENDENTE: { cor: "#f59e0b", fundo: "rgba(245,158,11,0.12)", borda: "rgba(245,158,11,0.35)" },
  REALIZADA: { cor: "#22c55e", fundo: "rgba(34,197,94,0.10)", borda: "rgba(34,197,94,0.35)" },
  CANCELADA: { cor: "#8a8a8a", fundo: "rgba(255,255,255,0.04)", borda: "rgba(255,255,255,0.12)" },
};

export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function dataBr(aaaaMmDd: string) {
  return `${aaaaMmDd.slice(8, 10)}/${aaaaMmDd.slice(5, 7)}/${aaaaMmDd.slice(0, 4)}`;
}

export function diaSemana(aaaaMmDd: string) {
  return DIAS_CURTOS[new Date(`${aaaaMmDd}T12:00:00Z`).getUTCDay()];
}

// Período (12/2026): "10/03/2026" ou "10/03/2026 até 12/03/2026".
export function periodoBr(p: { data: string; dataFim?: string | null }, curto = false) {
  const fmt = (d: string) => (curto ? dataBr(d).slice(0, 5) : dataBr(d));
  const fim = p.dataFim && p.dataFim > p.data ? p.dataFim : null;
  return fim ? `${fmt(p.data)} até ${fmt(fim)}` : fmt(p.data);
}

export function diaSemanaPeriodo(p: { data: string; dataFim?: string | null }) {
  const fim = p.dataFim && p.dataFim > p.data ? p.dataFim : null;
  return fim ? `${diaSemana(p.data)} a ${diaSemana(fim)}` : diaSemana(p.data);
}

// Todos os dias do período (para o calendário).
export function diasDoPeriodo(p: { data: string; dataFim?: string | null }) {
  const fim = p.dataFim && p.dataFim > p.data ? p.dataFim : p.data;
  const dias: string[] = [];
  for (let t = Date.parse(`${p.data}T12:00:00Z`); dias.length < 62; t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (d > fim) break;
    dias.push(d);
  }
  return dias;
}

export function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// ---- Menu: quem vê "Lavação" ----
// Admin Master sempre. Os demais: guardado no navegador e conferido no
// servidor ao abrir o menu (atualiza se o Master liberou/tirou o acesso).
const CHAVE = "uzellar_lavacao";

export function temAcessoLavacao(): boolean {
  if (ehAdminMaster()) return true;
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

// Confere uma vez por login (token).
let conferidoPara: string | null = null;
export function conferirAcessoLavacao(aoMudar: () => void) {
  const token = getToken();
  if (!token || ehAdminMaster() || conferidoPara === token) return;
  conferidoPara = token;
  fetch(`${BASE_LAVACAO}/acesso`, { headers: authHeaders() })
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

