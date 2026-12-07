import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import logoUlrik from "../assets/ulrik-logo.png";
import { CORES, FONTES } from "../theme";
import { ehAdminMaster, ehSupervisorPublico, perfilEstaEm, limparToken } from "../lib/api";
import { conferirAcessoLavacao, temAcessoLavacao } from "../lib/lavacao";
import { conferirAcessoRh, temAcessoRh } from "../lib/rh";
import { linkSuporte } from "../lib/tema";
import BotaoTema from "./BotaoTema";

interface Item {
  rota: string;
  rotulo: string;
}

interface Grupo {
  titulo: string;
  itens: Item[];
}

// Menu do Administrador Master — grupos por rotina de trabalho (11/2026).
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
      { rota: "/estoque/uniformes", rotulo: "Uniformes e saldo" },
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

function LinkMenu({ item, ativo, recuo }: { item: Item; ativo: boolean; recuo?: boolean }) {
  return (
    <Link
      to={item.rota}
      style={{
        display: "block",
        fontSize: 13,
        textDecoration: "none",
        color: ativo ? CORES.texto : CORES.textoMuted,
        fontWeight: ativo ? 600 : 500,
        padding: recuo ? "8px 12px 8px 22px" : "9px 12px",
        borderRadius: 8,
        background: ativo ? "rgba(255,59,59,0.10)" : "transparent",
        borderLeft: ativo ? `2px solid ${CORES.vermelho}` : "2px solid transparent",
      }}
    >
      {item.rotulo}
    </Link>
  );
}

// Celular / tela estreita: o menu lateral vira uma barra no topo com
// um botão "☰" que abre o menu por cima da tela.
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

// Barra lateral fixa do painel administrativo — logo da Ulrik em
// cima, nome do produto embaixo, e as opções de navegação em grupos
// que abrem e fecham. No celular, vira barra no topo + menu "☰".
export default function NavAdmin() {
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

  const logo = (
    <div>
      <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 30, width: "auto", marginBottom: 10 }} />
      <p style={{ fontSize: 16, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>
        Uzellar
      </p>
    </div>
  );

  const navegacao = (
    <>
      <nav style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
        {!ehSupervisorPublico() && <LinkMenu item={{ rota: "/inicio", rotulo: "🏠 Início" }} ativo={pathname === "/inicio"} />}

        {grupos.map((grupo) => {
          // O grupo da tela atual fica sempre aberto — pra pessoa não
          // "perder" onde está. Os outros ficam recolhidos.
          const temAtivo = grupo.itens.some((i) => i.rota === ativa);
          const aberto = temAtivo || abertos.includes(grupo.titulo);
          return (
            <div key={grupo.titulo} style={{ marginTop: 10 }}>
              <button
                onClick={() => alternarGrupo(grupo.titulo)}
                aria-expanded={aberto}
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: "6px 12px",
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: CORES.textoSecundario,
                  fontFamily: FONTES.corpo,
                }}
              >
                {grupo.titulo}
                <span style={{ fontSize: 10, transform: aberto ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform 0.15s" }}>▾</span>
              </button>
              {aberto && (
                <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 2 }}>
                  {grupo.itens.map((item) => (
                    <LinkMenu key={item.rota} item={item} ativo={item.rota === ativa} recuo />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div style={{ display: "flex", flexDirection: "column", gap: 2, borderTop: `1px solid ${CORES.borda}`, paddingTop: 12 }}>
        <div style={{ padding: "4px 12px 8px" }}>
          <BotaoTema compacto />
        </div>
        <a
          href={linkSuporte()}
          target="_blank"
          rel="noreferrer"
          style={{ display: "block", fontSize: 13, textDecoration: "none", color: "#22c55e", fontWeight: 600, padding: "9px 12px", borderRadius: 8 }}
        >
          💬 Suporte no WhatsApp
        </a>
        <LinkMenu item={{ rota: "/trocar-senha", rotulo: "Trocar senha" }} ativo={pathname === "/trocar-senha"} />
        <button
          onClick={sair}
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: CORES.textoMuted,
            background: "transparent",
            border: "none",
            textAlign: "left",
            padding: "9px 12px",
            borderRadius: 8,
            cursor: "pointer",
          }}
        >
          Sair
        </button>
      </div>
    </>
  );

  if (estreita) {
    return (
      <>
        {/* Empurra o conteúdo da página pra baixo da barra fixa e empilha
            na vertical (as telas usam display:flex em linha). */}
        <style>{`#root > div { flex-direction: column; padding-top: calc(${ALTURA_BARRA}px + env(safe-area-inset-top)); }`}</style>
        <header
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            height: ALTURA_BARRA,
            paddingTop: "env(safe-area-inset-top)",
            boxSizing: "content-box",
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "env(safe-area-inset-top) 16px 0",
            background: "rgba(10,10,10,0.92)",
            backdropFilter: "blur(18px)",
            borderBottom: `1px solid ${CORES.borda}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 22, width: "auto" }} />
            <span style={{ fontSize: 15, fontWeight: 900, color: CORES.texto, fontFamily: FONTES.titulo }}>Uzellar</span>
          </div>
          <button
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            style={{ width: 40, height: 40, borderRadius: 10, background: "rgba(255,255,255,0.04)", border: `1px solid ${CORES.borda}`, color: CORES.texto, fontSize: 18, cursor: "pointer" }}
          >
            ☰
          </button>
        </header>

        {menuAberto && (
          <div style={{ position: "fixed", inset: 0, zIndex: 60 }}>
            <div onClick={() => setMenuAberto(false)} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.6)" }} />
            <aside
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                width: 270,
                maxWidth: "85vw",
                background: CORES.superficie,
                borderRight: `1px solid ${CORES.borda}`,
                padding: "calc(1.25rem + env(safe-area-inset-top)) 1.25rem calc(1.25rem + env(safe-area-inset-bottom))",
                display: "flex",
                flexDirection: "column",
                gap: 24,
                boxSizing: "border-box",
                overflowY: "auto",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                {logo}
                <button
                  onClick={() => setMenuAberto(false)}
                  aria-label="Fechar menu"
                  style={{ width: 36, height: 36, borderRadius: 10, background: "transparent", border: `1px solid ${CORES.borda}`, color: CORES.texto, fontSize: 16, cursor: "pointer" }}
                >
                  ✕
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
        width: 230,
        minWidth: 230,
        minHeight: "100vh",
        borderRight: `1px solid ${CORES.borda}`,
        background: "rgba(255,255,255,0.02)",
        backdropFilter: "blur(18px)",
        padding: "1.75rem 1.25rem",
        display: "flex",
        flexDirection: "column",
        gap: 28,
        boxSizing: "border-box",
      }}
    >
      {logo}
      {navegacao}
    </aside>
  );
}
