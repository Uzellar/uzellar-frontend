import type { NomeIcone } from "../components/Icone";

// Menu do Administrador Master (ele e Eder) — 12/2026, reorganização da
// navegação. São as MESMAS telas e rotas de antes, agrupadas por assunto:
// o menu lateral mostra só as seções, e as telas de cada seção aparecem em
// abas no topo da página. Os demais perfis continuam com o menu de sempre
// (NavAdmin.tsx). Nenhuma permissão muda aqui.

export interface TelaMenu {
  rota: string;
  rotulo: string; // nome curto, usado nas abas
  completo?: string; // nome completo, usado na busca e nos atalhos
  antes?: string; // como se chamava no menu antigo (a busca também acha por ele)
  secundaria?: boolean; // vai para "Mais" nas abas
}

export interface SecaoMenu {
  id: string;
  titulo: string;
  curto?: string; // menu estreito (tablet)
  bloco: "Operação" | "Recursos" | "Sistema";
  icone: NomeIcone;
  telas: TelaMenu[];
}

export const SECOES_MASTER: SecaoMenu[] = [
  {
    id: "supervisores",
    titulo: "Supervisores",
    bloco: "Operação",
    icone: "postos",
    telas: [
      { rota: "/pendencias-supervisores", rotulo: "Pendências", completo: "Pendências dos supervisores" },
      { rota: "/dashboard-supervisao", rotulo: "Visitas e metas", completo: "Visitas e metas dos supervisores", antes: "Dashboard de supervisão" },
      { rota: "/mapas-ronda", rotulo: "Mapas de ronda", completo: "Controle de mapas de ronda" },
      { rota: "/localizacao-equipe", rotulo: "Localização", completo: "Localização da equipe" },
    ],
  },
  {
    id: "postos",
    titulo: "Postos",
    bloco: "Operação",
    icone: "escudo",
    telas: [
      { rota: "/confirmacao-posto", rotulo: "Confirmação", completo: "Confirmação de posto" },
      { rota: "/confirmacao-posto/movimentacoes", rotulo: "Movimentações", completo: "Movimentações dos postos" },
      { rota: "/confirmacao-posto/historico", rotulo: "Histórico", completo: "Histórico de postos" },
      { rota: "/confirmacao-posto/fechamento", rotulo: "Fechamento de FT" },
      { rota: "/equipamentos-posto", rotulo: "Equipamentos", completo: "Equipamentos do posto" },
    ],
  },
  {
    id: "visitas",
    titulo: "Visitas e rondas",
    curto: "Visitas",
    bloco: "Operação",
    icone: "visitas",
    telas: [
      { rota: "/registrar-visita", rotulo: "Registrar visita" },
      { rota: "/rotas", rotulo: "Rotas", completo: "Condomínios e rotas" },
      { rota: "/mapa-ronda", rotulo: "Abrir mapa de ronda", completo: "Abrir mapa de ronda", antes: "Mapa de ronda" },
      { rota: "/relatorio-visitas", rotulo: "Relatório", completo: "Relatório de visitas" },
      { rota: "/visitas-operacionais", rotulo: "QR Codes e checklists", completo: "QR Codes e checklists da supervisão", antes: "Visita da supervisão" },
    ],
  },
  {
    id: "condominios",
    titulo: "Condomínios",
    bloco: "Operação",
    icone: "condominios",
    telas: [
      { rota: "/solicitacoes", rotulo: "Solicita Rápido" },
      { rota: "/anotacoes", rotulo: "Anotações", completo: "Anotações do condomínio" },
      { rota: "/lavacao", rotulo: "Lavação" },
      { rota: "/dashboard-condominios", rotulo: "Indicadores", completo: "Indicadores dos condôminos", antes: "Dashboard de condôminos" },
      { rota: "/relatorios", rotulo: "Relatórios", completo: "Relatórios de condôminos" },
    ],
  },
  {
    id: "estoque",
    titulo: "Estoque",
    bloco: "Recursos",
    icone: "estoque",
    telas: [
      { rota: "/estoque/dashboard", rotulo: "Visão geral", completo: "Dashboard do estoque" },
      { rota: "/estoque/requisicoes", rotulo: "Requisições" },
      { rota: "/estoque/uniformes", rotulo: "Itens e saldo", completo: "Uniformes, materiais e saldo" },
      { rota: "/estoque/entradas", rotulo: "Entradas" },
      { rota: "/estoque/saidas", rotulo: "Saídas" },
      { rota: "/estoque/historico", rotulo: "Histórico", completo: "Histórico de movimentações" },
      { rota: "/estoque/relatorios", rotulo: "Relatórios", completo: "Relatórios do estoque", secundaria: true },
      { rota: "/estoque/crachas", rotulo: "Crachás", secundaria: true },
      { rota: "/estoque/kits", rotulo: "Kits por contrato", secundaria: true },
      { rota: "/estoque/contratos", rotulo: "Contratos", secundaria: true },
      { rota: "/estoque/fornecedores", rotulo: "Fornecedores", secundaria: true },
    ],
  },
  {
    id: "rh",
    titulo: "Portal de RH",
    curto: "RH",
    bloco: "Recursos",
    icone: "maleta",
    telas: [
      { rota: "/rh/vagas", rotulo: "Gestão de vagas" },
      { rota: "/rh/recrutamento", rotulo: "Recrutamento" },
    ],
  },
  {
    id: "treinamento",
    titulo: "Treinamento",
    bloco: "Recursos",
    icone: "escola",
    telas: [
      { rota: "/escola", rotulo: "Provas e avaliações", completo: "Escola Ulrik — provas e avaliações" },
      { rota: "/material-apoio", rotulo: "Material de apoio" },
    ],
  },
  {
    id: "configuracoes",
    titulo: "Configurações",
    curto: "Ajustes",
    bloco: "Sistema",
    icone: "configuracoes",
    telas: [
      { rota: "/usuarios", rotulo: "Usuários", completo: "Configuração de usuários" },
      { rota: "/condominios", rotulo: "Condomínios", completo: "Cadastro de condomínios" },
      { rota: "/clientes-portal", rotulo: "Clientes do portal" },
      { rota: "/veiculos", rotulo: "Veículos" },
      { rota: "/sugestoes", rotulo: "Sugestões", completo: "Sugestões recebidas" },
    ],
  },
];

export const nomeCompleto = (t: TelaMenu) => t.completo ?? t.rotulo;

// Tela do menu que corresponde ao endereço atual: a mais específica
// (ex.: "Histórico" e não "Confirmação").
export function localizar(pathname: string): { secao: SecaoMenu; tela: TelaMenu } | null {
  let melhor: { secao: SecaoMenu; tela: TelaMenu } | null = null;
  for (const secao of SECOES_MASTER)
    for (const tela of secao.telas)
      if ((pathname === tela.rota || pathname.startsWith(tela.rota + "/")) && (!melhor || tela.rota.length > melhor.tela.rota.length)) melhor = { secao, tela };
  return melhor;
}
