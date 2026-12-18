import type { NomeIcone } from "../components/Icone";

// Guia de navegação (12/2026): ícone e uma frase sobre cada tela do
// menu, usados na tela inicial de Atalhos.

export interface InfoTela {
  icone: string;
  descricao: string;
}

export const TELAS: Record<string, InfoTela> = {
  "/confirmacao-posto": { icone: "🛡️", descricao: "Marque presença, faltas e coberturas de cada posto." },
  "/confirmacao-posto/historico": { icone: "🗂️", descricao: "Consulte as confirmações dos dias anteriores." },
  "/confirmacao-posto/fechamento": { icone: "🧾", descricao: "Fechamento mensal das folgas trabalhadas (FT)." },
  "/confirmacao-posto/movimentacoes": { icone: "🔁", descricao: "Entradas, saídas e remanejamentos nos postos." },
  "/equipamentos-posto": { icone: "🧰", descricao: "Equipamentos instalados em cada posto." },
  "/localizacao-equipe": { icone: "📍", descricao: "Onde está cada supervisor neste momento." },
  "/registrar-visita": { icone: "📷", descricao: "Leia o QR Code do condomínio para iniciar ou concluir a visita." },
  "/visitas-operacionais": { icone: "👷", descricao: "QR Codes, telefones e checklists das visitas." },
  "/dashboard-supervisao": { icone: "📊", descricao: "Visitas, metas do dia e condomínios sem visita na semana." },
  "/pendencias-supervisores": { icone: "🚩", descricao: "Quem cumpriu metas, confirmações e mapas de ronda, e a tratativa de cada pendência." },
  "/relatorio-visitas": { icone: "📄", descricao: "Baixe o relatório de visitas em PDF ou Excel." },
  "/mapa-ronda": { icone: "🚗", descricao: "KM, veículo e avarias da ronda do dia." },
  "/mapas-ronda": { icone: "🗺️", descricao: "Acompanhe os mapas de ronda dos supervisores." },
  "/rotas": { icone: "🧭", descricao: "Endereços dos condomínios e rotas no Maps ou Waze." },
  "/anotacoes": { icone: "📝", descricao: "Anotações e ocorrências por condomínio, com lembrete." },
  "/solicitacoes": { icone: "📨", descricao: "Solicita Rápido: pedidos dos condôminos feitos pelo QR Code." },
  "/dashboard-condominios": { icone: "📈", descricao: "Indicadores das solicitações dos condôminos." },
  "/relatorios": { icone: "📑", descricao: "Relatórios das solicitações em PDF e Excel." },
  "/estoque/dashboard": { icone: "📊", descricao: "Saldo, consumo e valores do estoque de uniformes." },
  "/estoque/requisicoes": { icone: "👕", descricao: "Peça uniformes para a equipe e acompanhe a entrega." },
  "/estoque/uniformes": { icone: "👔", descricao: "Uniformes e materiais cadastrados, com saldo atual." },
  "/estoque/entradas": { icone: "📥", descricao: "Registre compras e entradas no estoque." },
  "/estoque/saidas": { icone: "📤", descricao: "Registre entregas e saídas do estoque." },
  "/estoque/historico": { icone: "🕘", descricao: "Todas as movimentações do estoque." },
  "/estoque/relatorios": { icone: "📑", descricao: "Relatórios do estoque em PDF e Excel." },
  "/estoque/crachas": { icone: "🪪", descricao: "Crachás pedidos pelo RH para os novos contratados." },
  "/estoque/fornecedores": { icone: "🏭", descricao: "Cadastro de fornecedores de uniformes." },
  "/estoque/contratos": { icone: "📃", descricao: "Contratos usados nas requisições." },
  "/estoque/kits": { icone: "🎒", descricao: "Kits de uniforme por contrato." },
  "/condominios": { icone: "🏢", descricao: "Condomínios, ambientes e QR Codes." },
  "/usuarios": { icone: "👤", descricao: "Logins, perfis e acessos de cada pessoa." },
  "/veiculos": { icone: "🚙", descricao: "Veículos usados nas rondas." },
  "/clientes-portal": { icone: "🤝", descricao: "Acessos dos clientes ao Portal do Cliente e permissões." },
  "/portal": { icone: "🏢", descricao: "Portal do Cliente." },
  "/material-apoio": { icone: "📚", descricao: "Arquivos e treinamentos para consultar e baixar." },
  "/sugestoes": { icone: "💡", descricao: "Envie ou consulte ideias e sugestões." },
  "/lavacao": { icone: "🫧", descricao: "Programação e cronograma anual das lavações." },
  "/escola": { icone: "🎓", descricao: "Provas dos colaboradores sobre o regimento e as normas, com nota e validação." },
  "/rh/vagas": { icone: "👥", descricao: "Abra vagas e acompanhe as contratações com o RH." },
  "/rh/recrutamento": { icone: "🧲", descricao: "Candidatos, funil de seleção, admissão e números da semana do RH." },
  "/trocar-senha": { icone: "🔑", descricao: "Troque a sua senha de acesso." },
};

export function infoTela(rota: string): InfoTela {
  return TELAS[rota] ?? { icone: "▫️", descricao: "" };
}

// Ícones desenhados de cada tela e de cada grupo do menu (12/2026),
// no lugar dos emojis acima (que continuam aqui só por compatibilidade).

const SIMBOLOS: Record<string, NomeIcone> = {
  "/inicio": "inicio",
  "/confirmacao-posto": "escudo",
  "/confirmacao-posto/historico": "historico",
  "/confirmacao-posto/fechamento": "relatorio",
  "/confirmacao-posto/movimentacoes": "movimentacao",
  "/equipamentos-posto": "ferramenta",
  "/localizacao-equipe": "localizacao",
  "/registrar-visita": "qr",
  "/visitas-operacionais": "visitas",
  "/dashboard-supervisao": "grafico",
  "/pendencias-supervisores": "alerta",
  "/relatorio-visitas": "relatorio",
  "/mapa-ronda": "carro",
  "/mapas-ronda": "mapa",
  "/rotas": "rota",
  "/anotacoes": "nota",
  "/solicitacoes": "mensagem",
  "/dashboard-condominios": "grafico",
  "/relatorios": "relatorio",
  "/estoque/dashboard": "grafico",
  "/estoque/requisicoes": "camisa",
  "/estoque/uniformes": "estoque",
  "/estoque/entradas": "entrada",
  "/estoque/saidas": "saida",
  "/estoque/historico": "historico",
  "/estoque/relatorios": "relatorio",
  "/estoque/crachas": "usuario",
  "/estoque/fornecedores": "fornecedor",
  "/estoque/contratos": "contrato",
  "/estoque/kits": "kit",
  "/condominios": "condominios",
  "/usuarios": "usuario",
  "/veiculos": "carro",
  "/clientes-portal": "cliente",
  "/portal": "condominios",
  "/material-apoio": "pasta",
  "/sugestoes": "ideia",
  "/lavacao": "lavacao",
  "/escola": "escola",
  "/rh/vagas": "maleta",
  "/rh/recrutamento": "usuario",
  "/trocar-senha": "chave",
};

export function simboloTela(rota: string): NomeIcone {
  return SIMBOLOS[rota] ?? "ponto";
}

const SIMBOLOS_GRUPO: Record<string, NomeIcone> = {
  "Postos e equipe": "postos",
  "Visitas e rondas": "visitas",
  "Condomínios": "condominios",
  "Condôminos": "condominios",
  "Estoque de uniformes": "estoque",
  "Apoio": "pasta",
  "Lavação": "lavacao",
  "Portal de RH": "maleta",
  "Escola Ulrik": "escola",
  "Configurações": "configuracoes",
  "Portal do Cliente": "cliente",
};

export function simboloGrupo(titulo: string): NomeIcone {
  return SIMBOLOS_GRUPO[titulo] ?? "pasta";
}
