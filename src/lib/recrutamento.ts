import { apiRh } from "./rh";

// Portal de RH — Recrutamento (Ulrik Talentos), Fase 1 (12/2026).
// Só perfil RH e Administrador Master. Rotas em /api/rh/recrutamento.

export type Etapa = "TRIAGEM" | "ENTREVISTA_RH" | "ENTREVISTA_GESTOR" | "PROPOSTA" | "ADMISSAO" | "CONTRATADO";
export type StatusContato =
  | "AGUARDANDO"
  | "CONTATO_1"
  | "CONTATO_2"
  | "CONTATO_3"
  | "NAO_ATENDEU"
  | "TEM_INTERESSE"
  | "SEM_INTERESSE"
  | "CONTATO_INCORRETO";

export interface OpcoesRecrutamento {
  etapas: { valor: Etapa; rotulo: string }[];
  statusContato: { valor: StatusContato; rotulo: string }[];
  checklist: { chave: string; nome: string }[];
  origens: string[];
  diasParado: number;
}

export interface VagaRecrutamento {
  id: string;
  numero: number;
  postoNome: string;
  funcao: string;
  escala: string;
  horario: string;
  turno: string | null;
  status: string;
  tipo: string;
  solicitanteNome: string;
  rhResponsavelNome: string | null;
  contratadoNome: string | null;
  criadoEm: string;
  candidatos: number;
  porEtapa: Record<Etapa, number>;
  parados: number;
}

export interface CandidatoLista {
  id: string;
  pessoaId: string;
  nome: string;
  telefone: string;
  email: string | null;
  origem: string | null;
  vagaId: string;
  vaga: { numero: number; postoNome: string; funcao: string; status: string } | null;
  etapa: Etapa;
  statusContato: StatusContato;
  avaliacao: number | null;
  ultimaAtualizacao: string;
  diasSemAtualizar: number;
  parado: boolean;
  checklistFeitos: number;
  criadoEm: string;
  criadoPorNome: string | null;
}

export interface CandidatoDetalhe extends CandidatoLista {
  telefoneDigitos: string;
  admissao: { inicio: string; salario: string; escala: string };
  checklist: { chave: string; nome: string; feito: boolean }[];
  vagaDetalhe: {
    id: string;
    numero: number;
    postoNome: string;
    funcao: string;
    escala: string;
    horario: string;
    turno: string | null;
    plantao: string | null;
    status: string;
    solicitanteNome: string;
    contratadoNome: string | null;
    previsaoInicio: string | null;
  } | null;
  outrasCandidaturas: { id: string; etapa: Etapa; vaga: string }[];
  eventos: { id: string; tipo: string; texto: string; usuarioNome: string | null; criadoEm: string }[];
}

export interface Painel {
  vagasAbertas: number;
  emAndamento: number;
  parados: number;
  contratacoes: number;
  contratacoesMes: number;
  tempoMedioContratacaoDias: number | null;
  porEtapa: { etapa: Etapa; rotulo: string; total: number }[];
  porOrigem: { nome: string; total: number }[];
  atencao: CandidatoLista[];
}

export type Numeros = Record<"triados" | "contatos" | "entrevistas" | "propostas" | "admissoes" | "contratados" | "recusas" | "incorretos", number>;

export interface Semana {
  semana: { inicio: string; fim: string; rotulo: string; atual: boolean };
  departamento: Numeros;
  colaboradores: { id: string; nome: string; numeros: Numeros }[];
  historico: { inicio: string; rotulo: string; numeros: Numeros }[];
}

export interface Modelo {
  chave: string;
  nome: string;
  destinatario: "DP" | "CANDIDATO";
  assunto: string;
  corpo: string;
  personalizado: boolean;
  atualizadoPorNome: string | null;
  atualizadoEm: string | null;
}

export interface MensagemPronta {
  para: string;
  assunto: string;
  corpo: string;
  pendencias: string[];
  avisos: string[];
}

export interface PessoaBusca {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  origem: string | null;
  candidaturas: number;
}

export const NOMES_NUMEROS: [keyof Numeros, string][] = [
  ["triados", "Triados"],
  ["contatos", "Contatos realizados"],
  ["entrevistas", "Entrevistas"],
  ["propostas", "Propostas"],
  ["admissoes", "Admissões iniciadas"],
  ["contratados", "Contratados"],
  ["recusas", "Recusas"],
  ["incorretos", "Contatos incorretos"],
];

export const COR_ETAPA: Record<Etapa, string> = {
  TRIAGEM: "#60a5fa",
  ENTREVISTA_RH: "#a78bfa",
  ENTREVISTA_GESTOR: "#c084fc",
  PROPOSTA: "#f59e0b",
  ADMISSAO: "#34d399",
  CONTRATADO: "#22c55e",
};

export const COR_CONTATO: Record<StatusContato, string> = {
  AGUARDANDO: "#a8a8a8",
  CONTATO_1: "#60a5fa",
  CONTATO_2: "#60a5fa",
  CONTATO_3: "#60a5fa",
  NAO_ATENDEU: "#f59e0b",
  TEM_INTERESSE: "#22c55e",
  SEM_INTERESSE: "#f87171",
  CONTATO_INCORRETO: "#f87171",
};

export const apiRecrutamento = <T,>(caminho: string, opcoes: RequestInit = {}) => apiRh<T>(`/recrutamento${caminho}`, opcoes);
