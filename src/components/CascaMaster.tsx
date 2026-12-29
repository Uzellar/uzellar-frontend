import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import logoUlrik from "../assets/ulrik-logo.png";
import Icone, { type NomeIcone } from "./Icone";
import BotaoTema from "./BotaoTema";
import BuscaGeral from "./BuscaGeral";
import SinoPendencias from "./SinoPendencias";
import { limparToken } from "../lib/api";
import { SECOES_MASTER, localizar, type SecaoMenu } from "../lib/menuMaster";
import { simboloTela } from "../lib/telas";
import { linkSuporte } from "../lib/tema";
import { STATUS } from "../theme";
import "./CascaMaster.css";

// Moldura das telas do Administrador Master (Filipi e Eder) — 12/2026.
// Computador: menu lateral só com as seções + barra no topo (abas da seção,
// busca, pendências e conta). Tablet: menu lateral estreito. Celular: barra
// no topo, abas deslizáveis, barra inferior e menu completo.
// Os outros perfis usam o menu de sempre (NavAdmin.tsx).

const ROTAS = new Set(SECOES_MASTER.flatMap((s) => s.telas.map((t) => t.rota)));
const BLOCOS = ["Operação", "Recursos", "Sistema"] as const;

const BARRA_INFERIOR: { rota: string; rotulo: string; icone: NomeIcone; secao?: string }[] = [
  { rota: "/inicio", rotulo: "Início", icone: "inicio" },
  { rota: "/pendencias-supervisores", rotulo: "Supervisores", icone: "postos", secao: "supervisores" },
  { rota: "/confirmacao-posto", rotulo: "Postos", icone: "escudo", secao: "postos" },
  { rota: "/solicitacoes", rotulo: "Condomínios", icone: "condominios", secao: "condominios" },
];

function useMidia(consulta: string) {
  const [ativo, setAtivo] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const aoMudar = () => setAtivo(mq.matches);
    aoMudar();
    mq.addEventListener("change", aoMudar);
    return () => mq.removeEventListener("change", aoMudar);
  }, [consulta]);
  return ativo;
}

function nomeUsuario() {
  try {
    return (localStorage.getItem("uzellar_nome") ?? "").trim();
  } catch {
    return "";
  }
}

// Janelinha que abre abaixo de um botão ("Mais" e conta). Fecha ao clicar
// fora, com Esc ou ao trocar de tela.
function useAbrir(pathname: string) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setAberto(false), [pathname]);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("mousedown", fora);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      window.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return { aberto, setAberto, ref };
}

function Abas({ secao, rotaAtiva, pathname }: { secao: SecaoMenu; rotaAtiva: string; pathname: string }) {
  const { aberto, setAberto, ref } = useAbrir(pathname);
  const faixa = useRef<HTMLDivElement>(null);
  const celular = useMidia("(max-width: 768px)");
  // No celular as abas deslizam: a aba atual fica sempre à vista.
  useEffect(() => {
    const el = faixa.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && faixa.current) faixa.current.scrollLeft = el.offsetLeft - 16;
  }, [rotaAtiva, celular]);
  const principais = secao.telas.filter((t) => celular || !t.secundaria);
  const demais = celular ? [] : secao.telas.filter((t) => t.secundaria);
  const emDemais = demais.find((t) => t.rota === rotaAtiva);
  return (
    <nav className="uzm-abas" aria-label={`Telas de ${secao.titulo}`}>
      <div className="uzm-abas-faixa" ref={faixa}>
        {principais.map((t) => (
          <Link key={t.rota} to={t.rota} className="uzm-aba" aria-current={t.rota === rotaAtiva ? "page" : undefined}>
            {t.rotulo}
          </Link>
        ))}
      </div>
      {demais.length > 0 && (
        <div ref={ref} className="uzm-mais">
          <button type="button" className="uzm-aba" aria-expanded={aberto} aria-current={emDemais ? "page" : undefined} onClick={() => setAberto((v) => !v)}>
            {emDemais ? emDemais.rotulo : "Mais"}
            <Icone nome="seta" tamanho={12} style={{ transform: "rotate(90deg)" }} />
          </button>
          {aberto && (
            <div className="uzm-janela">
              {demais.map((t) => (
                <Link key={t.rota} to={t.rota} className="uzm-opcao" aria-current={t.rota === rotaAtiva ? "page" : undefined}>
                  <Icone nome={simboloTela(t.rota)} tamanho={17} />
                  {t.rotulo}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}

function Conta({ sair, pathname }: { sair: () => void; pathname: string }) {
  const { aberto, setAberto, ref } = useAbrir(pathname);
  const nome = nomeUsuario() || "Minha conta";
  const iniciais = nome
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className="uzm-conta" aria-expanded={aberto} aria-label="Minha conta" onClick={() => setAberto((v) => !v)}>
        <span className="uzm-iniciais">{iniciais}</span>
      </button>
      {aberto && (
        <div className="uzm-janela uzm-janela-direita">
          <div className="uzm-quem">
            <strong>{nome}</strong>
            <span>Administrador Master</span>
          </div>
          <div className="uzm-opcao uzm-opcao-tema">
            Aparência
            <BotaoTema compacto />
          </div>
          <Link to="/trocar-senha" className="uzm-opcao">
            <Icone nome="chave" tamanho={17} /> Trocar senha
          </Link>
          <a href={linkSuporte()} target="_blank" rel="noreferrer" className="uzm-opcao">
            <Icone nome="whatsapp" tamanho={17} /> Suporte no WhatsApp
          </a>
          <button type="button" onClick={sair} className="uzm-opcao">
            <Icone nome="sair" tamanho={17} /> Sair
          </button>
        </div>
      )}
    </div>
  );
}

export default function CascaMaster() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const celular = useMidia("(max-width: 768px)");
  const atual = localizar(pathname);
  const secaoAtiva = atual?.secao.id ?? null;
  const temAbas = !!atual && atual.secao.telas.length > 1;
  const [buscando, setBuscando] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [expandida, setExpandida] = useState<string | null>(secaoAtiva);

  // Marca a página: o CascaMaster.css padroniza margens, largura e título
  // das telas. As telas do Portal de RH ficam de fora (uz-rh).
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.classList.add("uz-master");
    raiz.classList.toggle("uz-com-abas", temAbas);
    raiz.classList.toggle("uz-rh", pathname.startsWith("/rh"));
    return () => raiz.classList.remove("uz-master", "uz-com-abas", "uz-rh");
  }, [temAbas, pathname]);

  useEffect(() => {
    setMenuAberto(false);
    setExpandida(secaoAtiva);
  }, [pathname, secaoAtiva]);

  useEffect(() => {
    const abrirBusca = () => setBuscando(true);
    const teclado = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscando(true);
      }
    };
    window.addEventListener("uzellar-abrir-busca", abrirBusca);
    window.addEventListener("keydown", teclado);
    return () => {
      window.removeEventListener("uzellar-abrir-busca", abrirBusca);
      window.removeEventListener("keydown", teclado);
    };
  }, []);

  useEffect(() => {
    if (!menuAberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuAberto(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menuAberto]);

  const sair = () => {
    limparToken();
    navigate("/login");
  };

  const busca = buscando ? <BuscaGeral rotas={ROTAS} secoes={SECOES_MASTER} onFechar={() => setBuscando(false)} /> : null;
  const abas = temAbas && atual ? <Abas key={atual.secao.id} secao={atual.secao} rotaAtiva={atual.tela.rota} pathname={pathname} /> : null;
  const tituloBarra = atual?.secao.titulo ?? (pathname === "/trocar-senha" ? "Minha conta" : "Início");

  if (celular) {
    return (
      <div className="uzm-casca">
        <header className="uzm-topo">
          <Link to="/inicio" className="uzm-marca" aria-label="Uzellar — Início">
            <img className="uz-logo" src={logoUlrik} alt="Ulrik" />
            <span>{tituloBarra === "Início" ? "Uzellar" : tituloBarra}</span>
          </Link>
          <button type="button" className="uzm-icone" aria-label="Buscar" onClick={() => setBuscando(true)}>
            <Icone nome="busca" tamanho={20} />
          </button>
          <SinoPendencias rotas={ROTAS} tamanho={44} />
          <Conta sair={sair} pathname={pathname} />
          {abas}
        </header>
        {/* No Portal de RH a barra inferior não aparece (como já era). */}
        {!pathname.startsWith("/rh") && (
          <nav className="uzm-rodape" aria-label="Acesso rápido">
            {BARRA_INFERIOR.map((b) => (
              <Link key={b.rota} to={b.rota} aria-current={(b.secao ? b.secao === secaoAtiva : pathname === b.rota) ? "page" : undefined}>
                <Icone nome={b.icone} tamanho={21} />
                {b.rotulo}
              </Link>
            ))}
            <button type="button" onClick={() => setMenuAberto(true)} aria-label="Abrir menu completo">
              <Icone nome="menu" tamanho={21} />
              Menu
            </button>
          </nav>
        )}
        {pathname.startsWith("/rh") && (
          <button type="button" className="uzm-menu-rh" onClick={() => setMenuAberto(true)} aria-label="Abrir menu completo">
            <Icone nome="menu" tamanho={22} />
          </button>
        )}
        {menuAberto && (
          <div className="uzm-gaveta" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="uzm-fundo" onClick={() => setMenuAberto(false)} />
            <aside>
              <div className="uzm-gaveta-topo">
                <strong>Menu</strong>
                <button type="button" className="uzm-icone" aria-label="Fechar menu" onClick={() => setMenuAberto(false)}>
                  <Icone nome="fechar" tamanho={20} />
                </button>
              </div>
              <Link to="/inicio" className="uzm-secao" aria-current={pathname === "/inicio" ? "page" : undefined}>
                <Icone nome="inicio" tamanho={19} /> Início
              </Link>
              {SECOES_MASTER.map((s) => {
                const aberta = expandida === s.id;
                return (
                  <div key={s.id}>
                    <button type="button" className="uzm-secao" aria-expanded={aberta} data-ativa={s.id === secaoAtiva || undefined} onClick={() => setExpandida(aberta ? null : s.id)}>
                      <Icone nome={s.icone} tamanho={19} />
                      <span style={{ flex: 1 }}>{s.titulo}</span>
                      <Icone nome="seta" tamanho={14} style={{ transform: aberta ? "rotate(90deg)" : "none" }} />
                    </button>
                    {aberta &&
                      s.telas.map((t) => (
                        <Link key={t.rota} to={t.rota} className="uzm-sub" aria-current={t.rota === atual?.tela.rota ? "page" : undefined}>
                          {t.rotulo}
                        </Link>
                      ))}
                  </div>
                );
              })}
            </aside>
          </div>
        )}
        {busca}
      </div>
    );
  }

  return (
    <div className="uzm-casca">
      <aside className="uzm-lateral">
        <Link to="/inicio" className="uzm-marca" aria-label="Uzellar — Início">
          <img className="uz-logo" src={logoUlrik} alt="Ulrik" />
          <span>Uzellar</span>
        </Link>
        <nav aria-label="Menu principal">
          <Link to="/inicio" className="uzm-secao" aria-current={pathname === "/inicio" ? "page" : undefined}>
            <Icone nome="inicio" tamanho={19} />
            <span>Início</span>
          </Link>
          {BLOCOS.map((bloco) => (
            <div key={bloco} className="uzm-bloco">
              <p>{bloco}</p>
              {SECOES_MASTER.filter((s) => s.bloco === bloco).map((s) => (
                <Link key={s.id} to={s.telas[0].rota} className="uzm-secao" title={s.telas.map((t) => t.rotulo).join(" · ")} aria-current={s.id === secaoAtiva ? "page" : undefined}>
                  <Icone nome={s.icone} tamanho={19} />
                  <span className="uzm-longo">{s.titulo}</span>
                  <span className="uzm-curto">{s.curto ?? s.titulo}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <a href={linkSuporte()} target="_blank" rel="noreferrer" className="uzm-secao uzm-suporte" title="Suporte no WhatsApp">
          <Icone nome="whatsapp" tamanho={19} cor={STATUS.concluido} />
          <span>Suporte</span>
        </a>
      </aside>
      <header className="uzm-topo">
        {abas ?? <span className="uzm-titulo-barra">{tituloBarra}</span>}
        <button type="button" className="uzm-busca" onClick={() => setBuscando(true)}>
          <Icone nome="busca" tamanho={17} />
          <span>Buscar tela, posto, pessoa…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <SinoPendencias rotas={ROTAS} />
        <Conta sair={sair} pathname={pathname} />
      </header>
      {busca}
    </div>
  );
}
