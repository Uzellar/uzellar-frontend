import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import logoUlrik from "../assets/ulrik-logo.png";
import { CORES, FONTES, STATUS, SUPERFICIE } from "../theme";
import Icone, { type NomeIcone } from "./Icone";
import { simboloGrupo, simboloTela } from "../lib/telas";
import { ehAdminMaster, ehSupervisorPublico, perfilEstaEm, limparToken } from "../lib/api";
import { conferirAcessoLavacao, temAcessoLavacao } from "../lib/lavacao";
import { conferirAcessoRh, temAcessoRh } from "../lib/rh";
import { linkSuporte } from "../lib/tema";
import BotaoTema from "./BotaoTema";
import BuscaGeral from "./BuscaGeral";
import SinoPendencias, { temPainel } from "./SinoPendencias";
import CascaMaster from "./CascaMaster";
import { SECOES_MASTER, nomeCompleto } from "../lib/menuMaster";

interface Item {
  rota: string;
  rotulo: string;
}

interface Grupo {
  titulo: string;
  itens: Item[];
}

// Grupos por rotina de trabalho (11/2026). Desde 12/2026 o menu do
// Administrador Master fica em lib/menuMaster.ts; esta lista continua como
// base do menu do Responsável pelo estoque.
const GRUPOS_ADMIN: Grupo[] = [
  {
    titulo: "Postos e equipe",
    itens: [
      { rota: "/confirmacao-posto", rotulo: "Confirmação de posto" },
      { rota: "/confirmacao-posto/historico", rotulo: "Histórico de postos" },
      { rota: "/confirmacao-posto/fechamento", rotulo: "Fechamento de FT" },
      { rota: "/confirmacao-posto/movimentacoes", rotulo: "Movimentações dos postos" },
      { rota: "/equipamentos-posto", rotulo: "Equipamentos do posto" },
      { rota: "/localizacao-equipe", rotulo: "Localização da equipe" },
    ],
  },
  {
    titulo: "Visitas e rondas",
    itens: [
      { rota: "/registrar-visita", rotulo: "Registrar visita" },
      { rota: "/visitas-operacionais", rotulo: "Visita da supervisão" },
      { rota: "/dashboard-supervisao", rotulo: "Dashboard de supervisão" },
      { rota: "/pendencias-supervisores", rotulo: "Pendências dos supervisores" },
      { rota: "/mapa-ronda", rotulo: "Mapa de ronda" },
      { rota: "/mapas-ronda", rotulo: "Controle de mapas de ronda" },
      { rota: "/rotas", rotulo: "Condomínios e rotas" },
    ],
  },
  {
    titulo: "Condomínios",
    itens: [
      { rota: "/anotacoes", rotulo: "Anotações do condomínio" },
      { rota: "/solicitacoes", rotulo: "Solicita Rápido" },
      { rota: "/dashboard-condominios", rotulo: "Dashboard de condôminos" },
      { rota: "/relatorios", rotulo: "Relatórios de condôminos" },
    ],
  },
  {
    titulo: "Estoque de uniformes",
    itens: [
      { rota: "/estoque/dashboard", rotulo: "Dashboard do estoque" },
      { rota: "/estoque/requisicoes", rotulo: "Requisições" },
      { rota: "/estoque/crachas", rotulo: "Crachás" },
      { rota: "/estoque/uniformes", rotulo: "Uniformes, materiais e saldo" },
      { rota: "/estoque/entradas", rotulo: "Entradas" },
      { rota: "/estoque/saidas", rotulo: "Saídas" },
      { rota: "/estoque/historico", rotulo: "Histórico de movimentações" },
      { rota: "/estoque/relatorios", rotulo: "Relatórios do estoque" },
      { rota: "/estoque/fornecedores", rotulo: "Fornecedores" },
      { rota: "/estoque/contratos", rotulo: "Contratos" },
      { rota: "/estoque/kits", rotulo: "Kits por contrato" },
    ],
  },
  {
    titulo: "Configurações",
    itens: [
      { rota: "/condominios", rotulo: "Cadastro de condomínios" },
      { rota: "/usuarios", rotulo: "Configuração de usuários" },
      { rota: "/clientes-portal", rotulo: "Clientes do portal" },
      { rota: "/veiculos", rotulo: "Veículos" },
      { rota: "/material-apoio", rotulo: "Material de apoio" },
      { rota: "/sugestoes", rotulo: "Sugestões recebidas" },
    ],
  },
];

// Supervisor: mesmos grupos por rotina, só com as telas liberadas para ele
// (sem QR Code, telefones, cadastros ou relatórios de condôminos).
const GRUPOS_SUPERVISOR: Grupo[] = [
  {
    titulo: "Postos e equipe",
    itens: [
      { rota: "/confirmacao-posto", rotulo: "Confirmação de posto" },
      { rota: "/confirmacao-posto/historico", rotulo: "Histórico de postos" },
      { rota: "/equipamentos-posto", rotulo: "Equipamentos do posto" },
    ],
  },
  {
    titulo: "Visitas e rondas",
    itens: [
      { rota: "/registrar-visita", rotulo: "Registrar visita" },
      { rota: "/dashboard-supervisao", rotulo: "Meu dashboard" },
      { rota: "/relatorio-visitas", rotulo: "Relatório de visitas" },
      { rota: "/mapa-ronda", rotulo: "Mapa de ronda" },
      { rota: "/rotas", rotulo: "Condomínios e rotas" },
    ],
  },
  {
    titulo: "Condomínios",
    itens: [
      { rota: "/anotacoes", rotulo: "Anotações do condomínio" },
      { rota: "/solicitacoes", rotulo: "Solicita Rápido" },
      { rota: "/dashboard-condominios", rotulo: "Dashboard de condôminos" },
    ],
  },
  {
    titulo: "Apoio",
    itens: [
      { rota: "/material-apoio", rotulo: "Material de apoio" },
      { rota: "/estoque/requisicoes", rotulo: "Requisições de uniforme" },
      { rota: "/sugestoes", rotulo: "Caixa de sugestões" },
    ],
  },
];

// Responsável pelo estoque: só o módulo de Estoque de uniformes.
const GRUPOS_ESTOQUE: Grupo[] = GRUPOS_ADMIN.filter((g) => g.titulo === "Estoque de uniformes");

// Perfis antigos (Admin do Condomínio, Funcionário, Visualizador).
const GRUPOS_BASICOS: Grupo[] = [
  {
    titulo: "Condôminos",
    itens: [
      { rota: "/dashboard-condominios", rotulo: "Dashboard de condôminos" },
      { rota: "/solicitacoes", rotulo: "Solicita Rápido" },
    ],
  },
];

// Supervisor do setor público: só as requisições de uniforme (11/2026).
const GRUPOS_SUPERVISOR_PUBLICO: Grupo[] = [
  { titulo: "Estoque de uniformes", itens: [{ rota: "/estoque/requisicoes", rotulo: "Requisições de uniforme" }] },
];

// Lavação (12/2026): menu exclusivo para quem tem "Acesso à Lavação"
// (Monica) e para o Admin Master.
const GRUPO_LAVACAO: Grupo = { titulo: "Lavação", itens: [{ rota: "/lavacao", rotulo: "Lavação" }] };

// Portal de RH (12/2026): perfil RH (só este menu), Admin Master e
// supervisores com "Acesso ao Portal de RH".
// Recrutamento (Ulrik Talentos, 12/2026): só perfil RH e Admin Master —
// supervisores com acesso ao Portal de RH veem só a Gestão de vagas.
function grupoRh(): Grupo {
  const itens = [{ rota: "/rh/vagas", rotulo: "Gestão de vagas" }];
  if (ehAdminMaster() || perfilEstaEm("RH")) itens.push({ rota: "/rh/recrutamento", rotulo: "Recrutamento" });
  return { titulo: "Portal de RH", itens };
}

// Escola Ulrik / ZellarHub (12/2026): Admin Master (questões, QR Codes e
// avaliações) e Supervisor do setor privado (avaliações dos condomínios dele).
const GRUPO_ESCOLA: Grupo = { titulo: "Escola Ulrik", itens: [{ rota: "/escola", rotulo: "Provas e avaliações" }] };

function inserirAntesDeConfiguracoes(base: Grupo[], grupo: Grupo): Grupo[] {
  // Admin Master: antes de "Configurações"; demais: no fim.
  const i = base.findIndex((g) => g.titulo === "Configurações");
  return i >= 0 ? [...base.slice(0, i), grupo, ...base.slice(i)] : [...base, grupo];
}

// Grupos do menu para quem está logado (também usados na tela de Atalhos).
export function gruposDoUsuario(): Grupo[] {
  // Administrador Master (12/2026): mesmas telas, agrupadas nas seções novas.
  if (ehAdminMaster()) return SECOES_MASTER.map((g) => ({ titulo: g.titulo, itens: g.telas.map((t) => ({ rota: t.rota, rotulo: nomeCompleto(t) })) }));
  // Cliente da Ulrik (12/2026): só o Portal do Cliente.
  if (perfilEstaEm("CLIENTE")) return [{ titulo: "Portal do Cliente", itens: [{ rota: "/portal", rotulo: "Portal do Cliente" }] }];
  let base = gruposPorPerfil();
  if (perfilEstaEm("RH") || ehSupervisorPublico()) return base;
  if (temAcessoLavacao()) base = inserirAntesDeConfiguracoes(base, GRUPO_LAVACAO);
  if (temAcessoRh()) base = inserirAntesDeConfiguracoes(base, grupoRh());
  if (ehAdminMaster() || perfilEstaEm("SUPERVISOR")) base = inserirAntesDeConfiguracoes(base, GRUPO_ESCOLA);
  return base;
}

function gruposPorPerfil(): Grupo[] {
  if (ehAdminMaster()) return GRUPOS_ADMIN;
  if (ehSupervisorPublico()) return GRUPOS_SUPERVISOR_PUBLICO;
  if (perfilEstaEm("SUPERVISOR")) return GRUPOS_SUPERVISOR;
  if (perfilEstaEm("ESTOQUE")) return GRUPOS_ESTOQUE;
  if (perfilEstaEm("RH")) return [grupoRh()];
  return GRUPOS_BASICOS;
}

// Rota do menu que corresponde à tela atual: a mais específica
// (ex.: "Histórico de postos" e não "Confirmação de posto").
function rotaAtiva(grupos: Grupo[], pathname: string): string | null {
  let melhor: string | null = null;
  for (const g of grupos) {
    for (const i of g.itens) {
      if (pathname === i.rota || pathname.startsWith(i.rota + "/")) {
        if (!melhor || i.rota.length > melhor.length) melhor = i.rota;
      }
    }
  }
  return melhor;
}

function LinkMenu({ item, ativo, recuo, icone }: { item: Item; ativo: boolean; recuo?: boolean; icone?: NomeIcone }) {
  return (
    <Link
      to={item.rota}
      aria-current={ativo ? "page" : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontSize: 14,
        textDecoration: "none",
        color: ativo ? "#fff" : "#C4C4CC",
        fontWeight: ativo ? 700 : 500,
        padding: recuo ? "9px 12px 9px 40px" : "10px 12px",
        minHeight: 40,
        boxSizing: "border-box",
        borderRadius: 10,
        background: ativo ? STATUS.acaoSuave : "transparent",
        fontFamily: FONTES.corpo,
      }}
    >
      {icone && <Icone nome={icone} tamanho={18} cor={ativo ? STATUS.acaoClaro : "currentColor"} />}
      {item.rotulo}
    </Link>
  );
}

// Celular / tela estreita: o menu lateral vira uma barra no topo com
// um botão de menu que abre o menu por cima da tela, e uma barra
// inferior com as funções mais usadas (12/2026).
const LARGURA_CELULAR = "(max-width: 768px)";
function useTelaEstreita() {
  const [estreita, setEstreita] = useState(() => typeof window !== "undefined" && window.matchMedia(LARGURA_CELULAR).matches);
  useEffect(() => {
    const mq = window.matchMedia(LARGURA_CELULAR);
    const aoMudar = () => setEstreita(mq.matches);
    mq.addEventListener("change", aoMudar);
    return () => mq.removeEventListener("change", aoMudar);
  }, []);
  return estreita;
}

const ALTURA_BARRA = 56;
const ALTURA_BARRA_INFERIOR = 64;

// Funções da barra inferior do celular, na ordem de prioridade. Só
// entram as telas que já estão no menu da pessoa (mesmas permissões).
const PRIORIDADE_BARRA: { rota: string; rotulo: string }[] = [
  { rota: "/confirmacao-posto", rotulo: "Postos" },
  { rota: "/registrar-visita", rotulo: "Visita" },
  { rota: "/solicitacoes", rotulo: "Solicitações" },
  { rota: "/anotacoes", rotulo: "Anotações" },
  { rota: "/estoque/requisicoes", rotulo: "Uniformes" },
  { rota: "/estoque/uniformes", rotulo: "Estoque" },
  { rota: "/dashboard-condominios", rotulo: "Painel" },
];

// Barra lateral fixa do painel administrativo — logo da Ulrik em
// cima, nome do produto embaixo, e as opções de navegação em grupos
// que abrem e fecham. No celular, vira barra no topo + menu + barra
// inferior.
// Administrador Master (Filipi e Eder) usa a moldura nova (CascaMaster,
// 12/2026); os demais perfis continuam com o menu abaixo.
export default function NavAdmin() {
  return ehAdminMaster() ? <CascaMaster /> : <NavPadrao />;
}

function NavPadrao() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [, setVersaoMenu] = useState(0);
  const grupos = gruposDoUsuario();
  // Confere no servidor se o acesso à Lavação / Portal de RH mudou (redesenha o menu).
  useEffect(() => {
    conferirAcessoLavacao(() => setVersaoMenu((v) => v + 1));
    conferirAcessoRh(() => setVersaoMenu((v) => v + 1));
  }, []);
  // Só o grupo da tela atual começa aberto; os outros abrem com um toque.
  const [abertos, setAbertos] = useState<string[]>([]);
  const ativa = rotaAtiva(grupos, pathname);
  const estreita = useTelaEstreita();
  const [menuAberto, setMenuAberto] = useState(false);

  // Fecha o menu do celular ao trocar de tela.
  useEffect(() => setMenuAberto(false), [pathname]);

  const alternarGrupo = (titulo: string) => {
    setAbertos((atual) => (atual.includes(titulo) ? atual.filter((t) => t !== titulo) : [...atual, titulo]));
  };

  const sair = () => {
    limparToken();
    navigate("/login");
  };

  const mostraInicio = !ehSupervisorPublico();

  // Busca geral e central de pendências (12/2026). Não aparecem para o
  // supervisor do setor público (só usa as requisições de uniforme).
  const rotasMenu = new Set(grupos.flatMap((g) => g.itens.map((i) => i.rota)));
  const mostraBusca = !ehSupervisorPublico() && !perfilEstaEm("RH", "CLIENTE");
  const mostraSino = mostraBusca && temPainel(rotasMenu);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    if (!mostraBusca) return;
    const abrirBusca = () => setBuscando(true);
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscando(true);
      }
    };
    window.addEventListener("uzellar-abrir-busca", abrirBusca);
    window.addEventListener("keydown", atalho);
    return () => {
      window.removeEventListener("uzellar-abrir-busca", abrirBusca);
      window.removeEventListener("keydown", atalho);
    };
  }, [mostraBusca]);
  const janelaBusca = buscando ? <BuscaGeral rotas={rotasMenu} onFechar={() => setBuscando(false)} /> : null;

  const logo = (
    <div>
      <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 30, width: "auto", marginBottom: 10 }} />
      <p style={{ fontSize: 16, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>
        Uzellar
      </p>
    </div>
  );

  const botaoRodape = {
    display: "flex",
    alignItems: "center",
    gap: 10,
    fontSize: 14,
    fontWeight: 500,
    color: "#C4C4CC",
    background: "transparent",
    border: "none",
    textAlign: "left" as const,
    textDecoration: "none",
    padding: "10px 12px",
    minHeight: 40,
    boxSizing: "border-box" as const,
    borderRadius: 10,
    cursor: "pointer",
    fontFamily: FONTES.corpo,
  };

  const navegacao = (
    <>
      <nav aria-label="Menu principal" style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
        {mostraInicio && <LinkMenu item={{ rota: "/inicio", rotulo: "Início" }} ativo={pathname === "/inicio"} icone="inicio" />}

        {grupos.map((grupo) => {
          // O grupo da tela atual fica sempre aberto — pra pessoa não
          // "perder" onde está. Os outros ficam recolhidos.
          const temAtivo = grupo.itens.some((i) => i.rota === ativa);
          const aberto = temAtivo || abertos.includes(grupo.titulo);
          return (
            <div key={grupo.titulo}>
              <button
                onClick={() => alternarGrupo(grupo.titulo)}
                aria-expanded={aberto}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: "10px 12px",
                  minHeight: 40,
                  borderRadius: 10,
                  fontSize: 14,
                  fontWeight: temAtivo ? 700 : 600,
                  color: temAtivo ? "#fff" : "#C4C4CC",
                  fontFamily: FONTES.corpo,
                  textAlign: "left",
                }}
              >
                <Icone nome={simboloGrupo(grupo.titulo)} tamanho={18} cor={temAtivo ? STATUS.acaoClaro : "currentColor"} />
                <span style={{ flex: 1 }}>{grupo.titulo}</span>
                <span aria-hidden="true" style={{ display: "flex", color: CORES.textoMuted, transform: aberto ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 0.15s" }}>
                  <Icone nome="seta" tamanho={14} />
                </span>
              </button>
              {aberto && (
                <div style={{ display: "flex", flexDirection: "column", gap: 2, margin: "2px 0 6px" }}>
                  {grupo.itens.map((item) => (
                    <LinkMenu key={item.rota} item={item} ativo={item.rota === ativa} recuo />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div style={{ display: "flex", flexDirection: "column", gap: 2, borderTop: `1px solid ${SUPERFICIE.linha}`, paddingTop: 12 }}>
        <div style={{ padding: "4px 12px 8px" }}>
          <BotaoTema compacto />
        </div>
        <a href={linkSuporte()} target="_blank" rel="noreferrer" style={botaoRodape}>
          <Icone nome="whatsapp" tamanho={18} cor={STATUS.concluido} />
          Suporte no WhatsApp
        </a>
        <Link to="/trocar-senha" style={{ ...botaoRodape, color: pathname === "/trocar-senha" ? "#fff" : botaoRodape.color, background: pathname === "/trocar-senha" ? STATUS.acaoSuave : "transparent" }}>
          <Icone nome="chave" tamanho={18} />
          Trocar senha
        </Link>
        <button onClick={sair} style={botaoRodape}>
          <Icone nome="sair" tamanho={18} />
          Sair
        </button>
      </div>
    </>
  );

  if (estreita) {
    // Barra inferior: Início + até 3 funções do menu da pessoa + Menu.
    // Não aparece nas telas do Portal de RH (ficam exatamente como estão).
    const rotasDaPessoa = new Set(grupos.flatMap((g) => g.itens.map((i) => i.rota)));
    const atalhosBarra = PRIORIDADE_BARRA.filter((a) => rotasDaPessoa.has(a.rota)).slice(0, 3);
    const mostraBarraInferior = !pathname.startsWith("/rh") && (mostraInicio || atalhosBarra.length > 0);
    const itemBarra = (rota: string, rotulo: string, icone: NomeIcone) => {
      const ativo = rota === "/inicio" ? pathname === "/inicio" : rota === ativa;
      return (
        <Link
          key={rota}
          to={rota}
          aria-current={ativo ? "page" : undefined}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            minHeight: 52,
            textDecoration: "none",
            fontSize: 11,
            fontWeight: 700,
            fontFamily: FONTES.corpo,
            color: ativo ? "#fff" : "#A1A1AA",
          }}
        >
          <Icone nome={icone} tamanho={22} cor={ativo ? STATUS.acaoClaro : "currentColor"} />
          {rotulo}
        </Link>
      );
    };
    return (
      <>
        {/* Empurra o conteúdo da página pra baixo da barra fixa e empilha
            na vertical (as telas usam display:flex em linha). */}
        <style>{`#root > div { flex-direction: column; padding-top: calc(${ALTURA_BARRA}px + env(safe-area-inset-top)); ${mostraBarraInferior ? `padding-bottom: calc(${ALTURA_BARRA_INFERIOR}px + env(safe-area-inset-bottom));` : ""} }`}</style>
        <header
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            height: ALTURA_BARRA,
            boxSizing: "content-box",
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "env(safe-area-inset-top) 16px 0",
            background: "#0A0A0B",
            borderBottom: `1px solid ${SUPERFICIE.linha}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 22, width: "auto" }} />
            <span style={{ fontSize: 15, fontWeight: 900, color: CORES.texto, fontFamily: FONTES.titulo }}>Uzellar</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {mostraBusca && (
              <button
                type="button"
                onClick={() => setBuscando(true)}
                aria-label="Buscar"
                style={{ width: 44, height: 44, borderRadius: 12, background: SUPERFICIE.cartaoElevado, border: "none", color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <Icone nome="busca" tamanho={20} />
              </button>
            )}
            {mostraSino && <SinoPendencias rotas={rotasMenu} tamanho={44} />}
            <button
              onClick={() => setMenuAberto(true)}
              aria-label="Abrir menu"
              style={{ width: 44, height: 44, borderRadius: 12, background: SUPERFICIE.cartaoElevado, border: "none", color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <Icone nome="menu" tamanho={22} />
            </button>
          </div>
        </header>
        {janelaBusca}

        {mostraBarraInferior && (
          <nav
            aria-label="Acesso rápido"
            style={{
              position: "fixed",
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 50,
              height: ALTURA_BARRA_INFERIOR,
              boxSizing: "content-box",
              background: "#0A0A0B",
              borderTop: `1px solid ${SUPERFICIE.linha}`,
              display: "flex",
              alignItems: "center",
              padding: "0 6px env(safe-area-inset-bottom)",
            }}
          >
            {mostraInicio && itemBarra("/inicio", "Início", "inicio")}
            {atalhosBarra.map((a) => itemBarra(a.rota, a.rotulo, simboloTela(a.rota)))}
            <button
              onClick={() => setMenuAberto(true)}
              aria-label="Abrir menu completo"
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, minHeight: 52, background: "transparent", border: "none", color: "#A1A1AA", fontSize: 11, fontWeight: 700, fontFamily: FONTES.corpo, cursor: "pointer" }}
            >
              <Icone nome="menu" tamanho={22} />
              Menu
            </button>
          </nav>
        )}

        {menuAberto && (
          <div style={{ position: "fixed", inset: 0, zIndex: 60 }}>
            <div onClick={() => setMenuAberto(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
            <aside
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: 290,
                maxWidth: "86vw",
                background: "#0E0E10",
                padding: "calc(1.25rem + env(safe-area-inset-top)) 1rem calc(1.25rem + env(safe-area-inset-bottom))",
                display: "flex",
                flexDirection: "column",
                gap: 20,
                boxSizing: "border-box",
                overflowY: "auto",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "0 4px" }}>
                {logo}
                <button
                  onClick={() => setMenuAberto(false)}
                  aria-label="Fechar menu"
                  style={{ width: 44, height: 44, borderRadius: 12, background: SUPERFICIE.cartaoElevado, border: "none", color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                >
                  <Icone nome="fechar" tamanho={20} />
                </button>
              </div>
              {navegacao}
            </aside>
          </div>
        )}
      </>
    );
  }

  return (
    <aside
      style={{
        width: 250,
        minWidth: 250,
        minHeight: "100vh",
        borderRight: `1px solid ${SUPERFICIE.linha}`,
        background: "#0A0A0B",
        padding: "1.5rem 0.9rem",
        display: "flex",
        flexDirection: "column",
        gap: 24,
        boxSizing: "border-box",
      }}
    >
      <div style={{ padding: "0 8px" }}>{logo}</div>
      {mostraBusca && (
        <div style={{ display: "flex", gap: 8, padding: "0 4px" }}>
          <button
            type="button"
            onClick={() => setBuscando(true)}
            style={{ flex: 1, minWidth: 0, minHeight: 40, display: "flex", alignItems: "center", gap: 8, padding: "0 12px", borderRadius: 12, border: "none", background: SUPERFICIE.cartaoElevado, color: "#A1A1AA", fontSize: 13.5, cursor: "pointer", fontFamily: FONTES.corpo }}
          >
            <Icone nome="busca" tamanho={17} />
            <span style={{ flex: 1, textAlign: "left" }}>Buscar</span>
            <span style={{ fontSize: 10.5, padding: "2px 6px", borderRadius: 6, border: "1px solid rgba(255,255,255,0.14)" }}>Ctrl K</span>
          </button>
          {mostraSino && <SinoPendencias rotas={rotasMenu} />}
        </div>
      )}
      {janelaBusca}
      {navegacao}
    </aside>
  );
}
