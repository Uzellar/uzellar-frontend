import { API_URL, authHeaders } from "./api";
import { mensagemErro } from "./mapaRonda";
import type { TomStatus } from "../theme";

// Painel de pendências dos supervisores (12/2026) — só Administrador Master.

const BASE = `${API_URL}/api/supervisao`;

export async function apiSupervisao<T>(caminho: string, opcoes: RequestInit = {}, erroPadrao = "Não foi possível concluir. Tente de novo."): Promise<T> {
  const r = await fetch(`${BASE}${caminho}`, {
    ...opcoes,
    headers: { ...authHeaders(), ...(opcoes.body ? { "Content-Type": "application/json" } : {}), ...(opcoes.headers ?? {}) },
  });
  if (!r.ok) throw new Error(await mensagemErro(r, erroPadrao));
  return r.json();
}

export type Area = "DIURNO" | "NOTURNO" | "LIMPEZA";
export type StatusPendencia = "IDENTIFICADA" | "CONVERSADO" | "ORIENTADO" | "REGULARIZADA";
export type TipoPendencia = "VISITA_META" | "CONFIRMACAO_POSTO" | "MAPA_SEM_REGISTRO" | "MAPA_NAO_ENCERRADO";

// Por categoria no período: total, ainda em aberto e sem tratativa.
export interface Categoria {
  total: number;
  abertas: number;
  semTratativa: number;
}

export interface CartaoSupervisor {
  id: string;
  nome: string;
  area: Area | null;
  usaVeiculo: boolean;
  configurado: boolean;
  condominios: number;
  visitas: Categoria;
  confirmacoes: Categoria;
  mapas: Categoria;
  total: number;
  abertas: number;
  semTratativa: number;
  tratadas: number;
  regularizadas: number;
  situacao: "CONFIGURAR" | "EM_DIA" | "REGULARIZADO" | "PENDENTE";
}

export interface Painel {
  de: string;
  ate: string;
  avaliadoAte: string;
  indicadores: {
    totalSupervisores: number;
    cumpriram: number;
    comPendencias: number;
    semConfiguracao: number;
    confirmacoesNaoRealizadas: number;
    mapasPendentes: number;
    metasNaoAtingidas: number;
    tratadas: number;
    naoRegularizadas: number;
    regularizadas: number;
  };
  supervisores: CartaoSupervisor[];
}

export interface Tratativa {
  id: string;
  status: StatusPendencia;
  observacao: string | null;
  dataConversa: string | null;
  acompanharEm: string | null;
  usuarioNome: string;
  criadoEm: string;
}

export interface Pendencia {
  id: string;
  supervisorId: string;
  supervisorNome: string;
  tipo: TipoPendencia;
  data: string;
  condominioId: string | null;
  condominioNome: string | null;
  descricao: string;
  detalhe: Record<string, unknown> | null;
  status: StatusPendencia;
  identificadaEm: string;
  tratadaEm: string | null;
  regularizadaEm: string | null;
  acompanharEm: string | null;
  ultimaTratativa?: Tratativa | null;
  tratativas?: Tratativa[];
}

export interface ConfigSupervisor {
  id: string;
  nome: string;
  area: Area | null;
  usaVeiculo: boolean;
  condominios: string[];
}

export const ROTULO_AREA: Record<Area, string> = { DIURNO: "Diurno", NOTURNO: "Noturno", LIMPEZA: "Limpeza" };

export const ROTULO_TIPO: Record<TipoPendencia, string> = {
  VISITA_META: "Meta de visitas",
  CONFIRMACAO_POSTO: "Confirmação de posto",
  MAPA_SEM_REGISTRO: "Mapa de ronda",
  MAPA_NAO_ENCERRADO: "Mapa de ronda",
};

// Situação: vermelho = sem tratativa; amarelo = tratada, ainda não
// regularizada; verde = regularizada (padrão de cores da modernização).
export const SITUACOES: { v: StatusPendencia; rotulo: string; curto: string; tom: TomStatus }[] = [
  { v: "IDENTIFICADA", rotulo: "Pendência identificada", curto: "Sem tratativa", tom: "atencao" },
  { v: "CONVERSADO", rotulo: "Conversado com o supervisor", curto: "Conversado", tom: "pendente" },
  { v: "ORIENTADO", rotulo: "Supervisor orientado a atualizar", curto: "Orientado", tom: "pendente" },
  { v: "REGULARIZADA", rotulo: "Regularizado", curto: "Regularizado", tom: "concluido" },
];

export function situacao(s: StatusPendencia) {
  return SITUACOES.find((x) => x.v === s) ?? SITUACOES[0];
}

export function dataBr(aaaaMmDd: string | null | undefined): string {
  return aaaaMmDd ? aaaaMmDd.split("-").reverse().join("/") : "—";
}

export function dataHoraBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Datas no horário de Brasília (AAAA-MM-DD).
export function hojeBr(): string {
  return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
export function somarDiasBr(data: string, n: number): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
export function segundaDaSemana(data: string): string {
  const dia = (new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7;
  return somarDiasBr(data, -dia);
}
