import { useEffect } from "react";
import { HashRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { API_URL, authHeaders, getToken, getPerfil, getSetor, setSetor, ehAdminMaster, ehCliente, ehSupervisorPublico, perfilEstaEm, guardarRetorno } from "./lib/api";
import Login from "./pages/Login";
import SolicitacaoForm from "./pages/SolicitacaoForm";
import VtFormulario from "./pages/VtFormulario";
import Dashboard from "./pages/Dashboard";
import DashboardSupervisao from "./pages/DashboardSupervisao";
import TrocarSenha from "./pages/TrocarSenha";
import GestaoUsuarios from "./pages/GestaoUsuarios";
import Condominios from "./pages/Condominios";
import VisitasOperacionaisAdmin from "./pages/VisitasOperacionaisAdmin";
import Solicitacoes from "./pages/Solicitacoes";
import Relatorios from "./pages/Relatorios";
import RelatorioVisitas from "./pages/RelatorioVisitas";
import VisitaForm from "./pages/VisitaForm";
import LerQrVisita from "./pages/LerQrVisita";
import CondominiosRotas from "./pages/CondominiosRotas";
import EstoqueUniformes from "./pages/EstoqueUniformes";
import EstoqueMovimentar from "./pages/EstoqueMovimentar";
import EstoqueHistorico from "./pages/EstoqueHistorico";
import EstoqueCadastros from "./pages/EstoqueCadastros";
import EstoqueKits from "./pages/EstoqueKits";
import EstoqueRequisicoes from "./pages/EstoqueRequisicoes";
import EstoqueRequisicaoNova from "./pages/EstoqueRequisicaoNova";
import EstoqueRequisicaoDetalhe from "./pages/EstoqueRequisicaoDetalhe";
import EstoqueDashboard from "./pages/EstoqueDashboard";
import EstoqueRelatorios from "./pages/EstoqueRelatorios";
import EstoqueCrachas from "./pages/EstoqueCrachas";
import MapaRonda from "./pages/MapaRonda";
import MaterialApoio from "./pages/MaterialApoio";
import Sugestoes from "./pages/Sugestoes";
import MapasRondaAdmin from "./pages/MapasRondaAdmin";
import PendenciasSupervisores from "./pages/PendenciasSupervisores";
import Veiculos from "./pages/Veiculos";
import LocalizacaoEquipe from "./pages/LocalizacaoEquipe";
import ConfirmacaoPosto from "./pages/ConfirmacaoPosto";
import PostosHistorico from "./pages/PostosHistorico";
import PostosFechamento from "./pages/PostosFechamento";
import PostosMovimentacoes from "./pages/PostosMovimentacoes";
import EquipamentosPosto from "./pages/EquipamentosPosto";
import Anotacoes from "./pages/Anotacoes";
import Lavacao from "./pages/Lavacao";
import PortalRh from "./pages/PortalRh";
import EscolaProva from "./pages/EscolaProva";
import EscolaUlrik from "./pages/EscolaUlrik";
import Atalhos from "./pages/Atalhos";
import InicioMaster from "./pages/InicioMaster";
import PortalCliente from "./pages/PortalCliente";
import ClientesPortal from "./pages/ClientesPortal";
import Recrutamento from "./pages/Recrutamento";
import RastreioLocalizacao from "./components/RastreioLocalizacao";
import { TELAS } from "./lib/telas";
import { registrarRecente } from "./lib/inicio";

// Rotas protegidas (painel administrativo) exigem login — se não
// houver token salvo, manda de volta para a tela de login.
function RotaProtegida({ children }: { children: JSX.Element }) {
  return getToken() ? children : <Navigate to="/login" replace />;
}

// Além de exigir login, exige também que o perfil seja Admin Master
// — usado nas telas que os demais perfis (Supervisor, Funcionário
// etc.) não devem acessar, mesmo digitando o endereço direto na
// barra do navegador (a aba já fica escondida do menu, mas isso
// sozinho não impede alguém de tentar acessar direto pela URL).
// Tela inicial por perfil: Master e Supervisor abrem no dashboard de
// visitas; Responsável pelo estoque no estoque; os demais no dashboard
// dos condôminos.
// Desde 12/2026 todos abrem na tela de Atalhos (guia de navegação),
// menos o Supervisor do setor público, que só tem as requisições.
function TelaInicial() {
  if (ehCliente()) return <Navigate to="/portal" replace />;
  if (ehSupervisorPublico()) return <Navigate to="/estoque/requisicoes" replace />;
  return <Navigate to="/inicio" replace />;
}

function RotaAdminMaster({ children }: { children: JSX.Element }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  if (!ehAdminMaster()) return <Navigate to="/dashboard" replace />;
  return children;
}

// Mesma ideia da RotaAdminMaster, só que aceita mais de um perfil —
// usado no Relatório de Visitas, que Admin Master e Supervisor podem
// acessar (os demais perfis, não).
function RotaComPerfil({ perfis, children }: { perfis: string[]; children: JSX.Element }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  if (!perfilEstaEm(...perfis)) return <Navigate to="/dashboard" replace />;
  return children;
}

// Visita da supervisão (10/11/2026): exige login. Quem abre o QR Code
// impresso sem estar logado vai para o login e depois volta para cá.
function RotaVisita({ children }: { children: JSX.Element }) {
  const { pathname } = useLocation();
  if (!getToken()) {
    guardarRetorno(pathname);
    return <Navigate to="/login" replace />;
  }
  if (!perfilEstaEm("ADMIN_MASTER", "SUPERVISOR")) return <Navigate to="/dashboard" replace />;
  return children;
}

// Supervisor do setor PÚBLICO (11/2026): só as requisições de uniforme.
// Qualquer outra tela leva para as requisições (o servidor também recusa).
// Também confere o setor atual no servidor ao abrir o app (o Master pode
// ter mudado o setor depois do login) e recarrega se mudou.
const ROTAS_SUPERVISOR_PUBLICO = ["/estoque/requisicoes", "/trocar-senha", "/login", "/atender/", "/escola/"];
function TravaSetorPublico() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!getToken() || getPerfil() !== "SUPERVISOR") return;
    fetch(`${API_URL}/api/estoque/requisicoes/catalogo`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!c) return;
        const atual = c.meuSetor ?? "";
        if (atual !== (getSetor() ?? "")) {
          setSetor(atual);
          window.location.reload();
        }
      })
      .catch(() => undefined);
  }, []);
  if (ehSupervisorPublico() && !ROTAS_SUPERVISOR_PUBLICO.some((r) => pathname.startsWith(r))) {
    return <Navigate to="/estoque/requisicoes" replace />;
  }
  return null;
}

// Portal do Cliente (12/2026): o cliente (perfil CLIENTE) só usa o portal
// e a troca de senha. Qualquer outra tela leva para o portal (o servidor
// também recusa as rotas internas para esse perfil).
const ROTAS_CLIENTE = ["/portal", "/trocar-senha", "/login", "/atender/", "/escola/"];
function TravaCliente() {
  const { pathname } = useLocation();
  if (ehCliente() && !ROTAS_CLIENTE.some((r) => pathname.startsWith(r))) {
    return <Navigate to="/portal" replace />;
  }
  return null;
}

const PERFIS_ESTOQUE = ["ADMIN_MASTER", "ESTOQUE"];
// Requisições: o Supervisor também acessa (só as próprias).
const PERFIS_REQUISICOES = ["ADMIN_MASTER", "ESTOQUE", "SUPERVISOR"];

// Últimas telas abertas (12/2026): guarda neste aparelho as telas do
// menu que a pessoa abriu, para a seção "Últimas telas abertas" do Início.
function RegistroRecentes() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!getToken() || pathname === "/inicio") return;
    if (TELAS[pathname]) registrarRecente(pathname);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <HashRouter>
      {/* Localização da equipe: envia a posição do supervisor com o app aberto */}
      <RastreioLocalizacao />
      <TravaSetorPublico />
      <TravaCliente />
      <RegistroRecentes />
      <Routes>
        {/* Pública — sem login, é o que o morador usa */}
        <Route path="/atender/:condominioId" element={<SolicitacaoForm />} />
        {/* Formulário de VT do colaborador: abre pelo link do WhatsApp, sem login. */}
        <Route path="/vt/:token" element={<VtFormulario />} />
        {/* Escola Ulrik (12/2026): prova do colaborador pelo QR Code — sem login */}
        <Route path="/escola/:condominioId" element={<EscolaProva />} />
        <Route
          path="/escola"
          element={
            <RotaProtegida>
              <EscolaUlrik />
            </RotaProtegida>
          }
        />

        {/* Visita da supervisão — exige login (Supervisor do setor Privado ou Admin Master) */}
        <Route
          path="/visita/:condominioId"
          element={
            <RotaVisita>
              <VisitaForm />
            </RotaVisita>
          }
        />
        <Route
          path="/rotas"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <CondominiosRotas />
            </RotaComPerfil>
          }
        />
        <Route
          path="/registrar-visita"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <LerQrVisita />
            </RotaComPerfil>
          }
        />

        {/* Confirmação de posto (11/2026) — Master e Supervisor */}
        <Route
          path="/confirmacao-posto"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <ConfirmacaoPosto />
            </RotaComPerfil>
          }
        />
        <Route
          path="/confirmacao-posto/historico"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <PostosHistorico />
            </RotaComPerfil>
          }
        />

        {/* Equipamentos do posto (11/2026) — Master e Supervisor (exclusão só Master, no servidor) */}
        {/* Lavação (12/2026): quem pode usar é conferido pelo servidor (Admin
            Master ou "Acesso à Lavação"); sem acesso, a tela avisa. */}
        <Route
          path="/lavacao"
          element={
            <RotaProtegida>
              <Lavacao />
            </RotaProtegida>
          }
        />
        {/* Tela inicial de Atalhos (12/2026): cada perfil vê os seus atalhos. */}
        <Route
          path="/inicio"
          element={
            <RotaProtegida>
              {ehAdminMaster() ? <InicioMaster /> : <Atalhos />}
            </RotaProtegida>
          }
        />
        {/* Portal de RH (12/2026): Master, perfil RH e supervisores liberados
            (conferido pelo servidor; sem acesso, a tela avisa). */}
        <Route
          path="/rh/vagas"
          element={
            <RotaProtegida>
              <PortalRh />
            </RotaProtegida>
          }
        />
        {/* Portal de RH — Recrutamento (Ulrik Talentos, 12/2026): só RH e
            Admin Master (o servidor também recusa os demais perfis). */}
        <Route
          path="/rh/recrutamento"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "RH"]}>
              <Recrutamento />
            </RotaComPerfil>
          }
        />
        <Route
          path="/equipamentos-posto"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <EquipamentosPosto />
            </RotaComPerfil>
          }
        />

        {/* Anotações do condomínio (11/2026) — Master e Supervisor */}
        <Route
          path="/anotacoes"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <Anotacoes />
            </RotaComPerfil>
          }
        />

        {/* Caixa de sugestões (11/2026) — anônima; supervisor envia, Master lê */}
        <Route
          path="/sugestoes"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <Sugestoes />
            </RotaComPerfil>
          }
        />

        {/* Material de apoio (11/2026) — Master gerencia, supervisor vê as pastas liberadas */}
        <Route
          path="/material-apoio"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <MaterialApoio />
            </RotaComPerfil>
          }
        />

        {/* Mapa de ronda (11/2026) — supervisor do setor Privado (conferido no servidor) */}
        <Route
          path="/mapa-ronda"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <MapaRonda />
            </RotaComPerfil>
          }
        />
        <Route
          path="/mapas-ronda"
          element={
            <RotaAdminMaster>
              <MapasRondaAdmin />
            </RotaAdminMaster>
          }
        />
        {/* Pendências dos supervisores (12/2026) — só Administrador Master */}
        <Route
          path="/pendencias-supervisores"
          element={
            <RotaAdminMaster>
              <PendenciasSupervisores />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/confirmacao-posto/movimentacoes"
          element={
            <RotaAdminMaster>
              <PostosMovimentacoes />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/confirmacao-posto/fechamento"
          element={
            <RotaAdminMaster>
              <PostosFechamento />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/localizacao-equipe"
          element={
            <RotaAdminMaster>
              <LocalizacaoEquipe />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/veiculos"
          element={
            <RotaAdminMaster>
              <Veiculos />
            </RotaAdminMaster>
          }
        />

        {/* Painel administrativo */}
        <Route path="/login" element={<Login />} />
        {/* Portal do Cliente (12/2026) */}
        <Route
          path="/portal"
          element={
            <RotaComPerfil perfis={["CLIENTE"]}>
              <PortalCliente />
            </RotaComPerfil>
          }
        />
        <Route
          path="/clientes-portal"
          element={
            <RotaAdminMaster>
              <ClientesPortal />
            </RotaAdminMaster>
          }
        />
        {/* "/dashboard" é a entrada do app (login, ícone instalado): manda
            cada perfil para a sua tela inicial (12/11/2026). */}
        <Route
          path="/dashboard"
          element={
            <RotaProtegida>
              <TelaInicial />
            </RotaProtegida>
          }
        />
        <Route
          path="/dashboard-condominios"
          element={
            <RotaProtegida>
              <Dashboard />
            </RotaProtegida>
          }
        />
        <Route
          path="/dashboard-supervisao"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <DashboardSupervisao />
            </RotaComPerfil>
          }
        />
        <Route
          path="/trocar-senha"
          element={
            <RotaProtegida>
              <TrocarSenha />
            </RotaProtegida>
          }
        />
        <Route
          path="/usuarios"
          element={
            <RotaAdminMaster>
              <GestaoUsuarios />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/condominios"
          element={
            <RotaAdminMaster>
              <Condominios />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/visitas-operacionais"
          element={
            <RotaAdminMaster>
              <VisitasOperacionaisAdmin />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/solicitacoes"
          element={
            <RotaProtegida>
              <Solicitacoes />
            </RotaProtegida>
          }
        />
        <Route
          path="/relatorios"
          element={
            <RotaAdminMaster>
              <Relatorios />
            </RotaAdminMaster>
          }
        />
        <Route
          path="/relatorio-visitas"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <RelatorioVisitas />
            </RotaComPerfil>
          }
        />

        {/* Estoque de uniformes — Admin Master e Responsável pelo estoque */}
        <Route
          path="/estoque/dashboard"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueDashboard />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/crachas"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueCrachas />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/relatorios"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueRelatorios />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/kits"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueKits />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/uniformes"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueUniformes />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/entradas"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueMovimentar key="ENTRADA" tipo="ENTRADA" />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/saidas"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueMovimentar key="SAIDA" tipo="SAIDA" />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/historico"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueHistorico />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/fornecedores"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueCadastros key="fornecedores" tipo="fornecedores" />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/contratos"
          element={
            <RotaComPerfil perfis={PERFIS_ESTOQUE}>
              <EstoqueCadastros key="contratos" tipo="contratos" />
            </RotaComPerfil>
          }
        />

        {/* Requisições de uniforme (Fase 2) — "nova" antes de ":id" */}
        <Route
          path="/estoque/requisicoes"
          element={
            <RotaComPerfil perfis={PERFIS_REQUISICOES}>
              <EstoqueRequisicoes />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/requisicoes/nova"
          element={
            <RotaComPerfil perfis={["ADMIN_MASTER", "SUPERVISOR"]}>
              <EstoqueRequisicaoNova />
            </RotaComPerfil>
          }
        />
        <Route
          path="/estoque/requisicoes/:id"
          element={
            <RotaComPerfil perfis={PERFIS_REQUISICOES}>
              <EstoqueRequisicaoDetalhe />
            </RotaComPerfil>
          }
        />

        {/* Qualquer outro endereço cai na tela de login */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </HashRouter>
  );
}
