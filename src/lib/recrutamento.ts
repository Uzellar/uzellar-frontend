import { apiRh } from "./rh";

// Portal de RH — Recrutamento (Ulrik Talentos), Fase 1 (12/2026).
// Só perfil RH e Administrador Master. Rotas em /api/rh/recrutamento.

export type Etapa = "TRIAGEM" | "ENTREVISTA_RH" | "ENTREVISTA_GESTOR" | "PROPOSTA" | "ADMISSAO" | "CONTRATADO" | "REPROVADO" | "DECLINOU";
export type ReprovadoPor = "RH" | "GESTOR" | "DECLINIO";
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
  // 12/2026: documentos da Proposta e quem reprova (servidor novo).
  documentos?: { chave: string; nome: string }[];
  reprovadoPor?: { valor: ReprovadoPor; rotulo: string }[];
  origens: string[];
  diasParado: number;
}

import type { Sla } from "../components/SlaSelo";

export interface VagaRecrutamento {
  sla?: Sla | null;
  id: string;
  numero: number;
  postoNome: string;
  funcao: string;
  escala: string;
  horario: string;
  turno: string | null;
  status: string;
  tipo: string;
  colaboradorAtualNome?: string | null;
  solicitanteNome: string;
  rhResponsavelNome: string | null;
  rhResponsavelId: string | null;
  area: string | null;
  gestor: string | null;
  local: string | null;
  posicoes: number;
  abertaPeloRh: boolean;
  // Link de um arquivo ou documento da vaga.
  link?: string | null;
  contratadoNome: string | null;
  criadoEm: string;
  candidatos: number;
  porEtapa: Record<Etapa, number>;
  porStatusContato: Record<StatusContato, number>;
  parados: number;
  contratados: number;
  diasContratacao: number[];
}

export interface CandidatoLista {
  id: string;
  pessoaId: string;
  nome: string;
  telefone: string;
  email: string | null;
  origem: string | null;
  vagaId: string;
  vaga: { numero: number; postoNome: string; funcao: string; status: string; colaboradorAtualNome?: string | null; sla?: Sla | null } | null;
  etapa: Etapa;
  statusContato: StatusContato;
  avaliacao: number | null;
  ultimaAtualizacao: string;
  diasSemAtualizar: number;
  parado: boolean;
  checklistFeitos: number;
  documentosFeitos?: number;
  documentosTotal?: number;
  reprovadoPor?: ReprovadoPor | null;
  reprovadoPorNome?: string | null;
  reprovadoMotivo?: string | null;
  temFoto?: boolean;
  inicio?: string | null;
  criadoEm: string;
  criadoPorNome: string | null;
}

// Reprovação ou declínio anterior da pessoa (28/12/2026).
export interface Reprovacao {
  id: string;
  etapa: Etapa;
  etapaNome: string;
  porNome: string | null;
  motivo: string | null;
  em: string;
  vaga: string;
}

// Banco de talentos: pessoas com o status "Sem interesse" em alguma vaga.
export interface PessoaBanco {
  id: string;
  nome: string;
  telefone: string;
  email: string | null;
  origem: string | null;
  avaliacao: number | null;
  recusas: { candidaturaId: string; vaga: string; cargo: string; em: string; porNome: string | null }[];
  emAndamento: { candidaturaId: string; vaga: string }[];
  reprovacoes: Reprovacao[];
}

export interface CandidatoDetalhe extends CandidatoLista {
  reprovacoesAnteriores?: Reprovacao[];
  telefoneDigitos: string;
  combinado: { ordemId: string; tomador: string; salario: string; escala: string; beneficios: string } | null;
  admissao: { inicio: string; salario: string; escala: string };
  checklist: { chave: string; nome: string; feito: boolean }[];
  documentos?: { chave: string; nome: string; feito: boolean }[];
  fotoUrl?: string | null;
  cracha?: { status: "PENDENTE" | "FEITO"; feitoPorNome: string | null; feitoEm: string | null; criadoEm: string; temFoto: boolean } | null;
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
    tipo?: string;
    colaboradorAtualNome?: string | null;
    contratadoNome: string | null;
    previsaoInicio: string | null;
  } | null;
  outrasCandidaturas: { id: string; etapa: Etapa; vaga: string }[];
  eventos: { id: string; tipo: string; texto: string; usuarioNome: string | null; criadoEm: string }[];
}

export interface Painel {
  vagasAbertas: number;
  aguardandoSupervisor?: number;
  reprovados?: number;
  slaAbertas?: { VERDE: number; AMARELO: number; VERMELHO: number };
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
  historico: { inicio: string; rotulo: string; numeros: Numeros; vagas?: VagasSemana }[];
  vagas?: VagasSemana;
}

export interface VagasSemana {
  abertas: number;
  encerradas: number;
  canceladas: number;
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
  faltando: string[];
  admissao: { inicio: string; salario: string; escala: string };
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
  reprovacoes?: Reprovacao[];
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
  REPROVADO: "#f87171",
  DECLINOU: "#fb923c",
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

// ---- Ulrik Talentos completo (12/2026) ----

export interface Pessoa {
  id: string;
  nome: string;
  telefone?: string | null;
}

export interface Equipe {
  membros: Pessoa[];
  possiveis: (Pessoa & { perfil: string })[];
  escolhida: boolean;
  // Administradores do Portal de RH (perfil RH) e quem está logado.
  admins: string[];
  souAdmin: boolean;
  souMaster: boolean;
}

export type CategoriaEvento = "ANIVERSARIANTES" | "INTEGRACAO" | "CAFE" | "TREINAMENTO" | "OUTROS";
export const CATEGORIAS: [CategoriaEvento, string][] = [
  ["ANIVERSARIANTES", "Aniversariantes"],
  ["INTEGRACAO", "Integração"],
  ["CAFE", "Café da tarde"],
  ["TREINAMENTO", "Treinamento"],
  ["OUTROS", "Outros"],
];

export interface ItemAgenda {
  id: string;
  tipo: "COMPROMISSO" | "EVENTO";
  categoria: CategoriaEvento | null;
  categoriaNome: string | null;
  titulo: string;
  data: string;
  hora: string;
  local: string | null;
  responsavelId: string | null;
  responsavelNome: string | null;
  candidaturaId: string | null;
  candidatoNome: string | null;
  concluido: boolean;
  naoCompareceu?: boolean;
  criadoPorNome: string | null;
  // Google Meet (12/2026)
  candidatoEmail?: string | null;
  cargo?: string | null;
  online?: boolean;
  duracaoMin?: number;
  cancelado?: boolean;
  meetLink?: string | null;
  googleErro?: string | null;
  conviteEmail?: string | null;
  conviteEnviadoEm?: string | null;
  // Outras pessoas da entrevista (gestor, outro entrevistador).
  convidados?: Convidado[];
}

export interface Convidado {
  nome?: string | null;
  email: string;
}

export interface StatusGoogle {
  configurado: boolean;
  conectado: boolean;
  email: string | null;
  conectados: string[];
}

export interface ResumoAgenda {
  hoje: string;
  agendaHoje: ItemAgenda[];
  pendentesHoje: number;
  proximosEventos: ItemAgenda[];
}

export interface PostoOrdem {
  cargo: string;
  quantidade: number;
  salario: string;
  escala: string;
  beneficios: string;
}

export interface OrdemImplantacao {
  id: string;
  tomador: string;
  endereco: string;
  contato: string;
  telefone: string;
  inicio: string;
  status: string;
  uniforme: string;
  observacao: string;
  postos: PostoOrdem[];
  pdf: { nome: string; tamanho: number } | null;
  atualizadoPorNome: string | null;
  atualizadoEm: string;
}

// Mesmo critério do servidor para achar o combinado com o tomador.
export function normalizarTexto(texto?: string | null) {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(condominio|cond|residencial|edificio|ed)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function mesmoTomador(a?: string | null, b?: string | null) {
  const x = normalizarTexto(a);
  const y = normalizarTexto(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

export function acharCombinado(ordens: OrdemImplantacao[], tomador: string, cargo: string) {
  for (const o of ordens) {
    if (!mesmoTomador(o.tomador, tomador)) continue;
    const p = o.postos.find((x) => normalizarTexto(x.cargo) === normalizarTexto(cargo));
    if (p) return { ordem: o, posto: p };
  }
  return null;
}

// Vaga com contratado informado: encerrada para o RH (o supervisor ainda
// confirma a chegada na Gestão de vagas).
export function vagaEncerradaRh(status: string) {
  return status === "CONTRATADO" || status === "AGUARDANDO_CONFIRMACAO";
}

// Pedido de crachá (estoque).
export interface PedidoCracha {
  id: string;
  nome: string;
  cargo: string;
  area: string | null;
  postoNome: string;
  escala: string | null;
  inicio: string | null;
  inicioBr: string;
  status: "PENDENTE" | "FEITO";
  solicitadoPorNome: string | null;
  feitoPorNome: string | null;
  feitoEm: string | null;
  criadoEm: string;
  temFoto: boolean;
  fotoUrl: string | null;
}
