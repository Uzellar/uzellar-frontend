import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import NavAdmin, { gruposDoUsuario } from "../components/NavAdmin";
import Icone from "../components/Icone";
import { Detalhe, Janela } from "./PendenciasSupervisores";
import { MAX_ATALHOS_PADRAO, PRIORIDADE_ATALHOS, Personalizar, dataDeHoje, lerEscolha, primeiroNome, salvarEscolha, saudacao, type Atalho } from "./Atalhos";
import { carregarAcompanhamento, type Acompanhamento, type Celula, type LinhaSupervisor, type Periodo } from "../lib/acompanhamento";
import { obterPainel, painelEmCache, type Painel } from "../lib/inicio";
import { ROTULO_AREA, ROTULO_TIPO, apiSupervisao, dataBr, situacao, type Pendencia } from "../lib/supervisao";
import { simboloTela } from "../lib/telas";
import { corDoTom, type TomStatus } from "../theme";
import "./InicioMaster.css";

// Painel inicial do Administrador Master (Filipi e Eder) — 12/2026.
// Cinco indicadores, Acompanhamento Operacional por supervisor (detalhes só
// ao expandir), outras pendências e atalhos. Só mostra dados que as telas já
// mostravam; cada número leva para a tela de origem.

const PERIODOS: { v: Periodo; t: string }[] = [
  { v: "hoje", t: "Hoje" },
  { v: "semana", t: "Esta semana" },
  { v: "semanaPassada", t: "Semana passada" },
];

type Filtro = "todos" | "acao" | "emdia";

const variaveis = (tom: TomStatus) => {
  const c = corDoTom(tom);
  return { "--cor": c.forte, "--suave": c.suave, "--texto": c.texto } as React.CSSProperties;
};

function Estado({ rotulo, c }: { rotulo: string; c: Celula }) {
  return (
    <div className="uzi-estado" style={variaveis(c.tom)}>
      <span className="uzi-rotulo">{rotulo}</span>
      <strong>{c.texto}</strong>
      {c.nota && <small>{c.nota}</small>}
    </div>
  );
}

function Detalhes({ l, a, aoTratar, versao }: { l: LinhaSupervisor; a: Acompanhamento; aoTratar: (id: string) => void; versao: number }) {
  const [itens, setItens] = useState<Pendencia[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    let vivo = true;
    setErro(false);
    apiSupervisao<{ itens: Pendencia[] }>(`/pendencias?${new URLSearchParams({ de: a.de, ate: a.ate, supervisorId: l.id, status: "ABERTAS" })}`)
      .then((r) => vivo && setItens(r.itens))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [l.id, a.de, a.ate, versao]);
  const temHoje = l.postosPendentes.length > 0 || l.mapas.length > 0 || l.dias.length > 0;
  return (
    <div className="uzi-detalhes">
      <section>
        <h3>Pendências em aberto</h3>
        {erro && <p>Não foi possível carregar. Atualize a página para tentar de novo.</p>}
        {!erro && !itens && <p>Carregando…</p>}
        {itens?.length === 0 && <p>Nenhuma pendência em aberto.</p>}
        {itens?.slice(0, 5).map((p) => {
          const s = situacao(p.status);
          return (
            <button key={p.id} type="button" className="uzi-pendencia" onClick={() => aoTratar(p.id)}>
              <span>
                <strong>{ROTULO_TIPO[p.tipo]}</strong> · {dataBr(p.data).slice(0, 5)}
                <small>{p.descricao}</small>
              </span>
              <em className="uzi-selo" style={variaveis(s.tom)}>
                {s.curto}
              </em>
              <span className="uzi-link">Tratar</span>
            </button>
          );
        })}
        {itens && itens.length > 5 && (
          <Link className="uzi-link" to={`/pendencias-supervisores?${new URLSearchParams({ de: a.de, ate: a.ate, supervisor: l.id })}`}>
            Ver as {itens.length} pendências
          </Link>
        )}
      </section>
      {temHoje && (
        <section>
          {l.postosPendentes.length > 0 && (
            <>
              <h3>Postos sem confirmação</h3>
              {l.postosPendentes.slice(0, 6).map((p) => (
                <Link key={p.id} className="uzi-posto" to={`/confirmacao-posto?posto=${p.id}&aba=${p.aba}`}>
                  <span>{p.nome}</span>
                  <small>
                    {p.pendentes} {p.pendentes === 1 ? "pessoa" : "pessoas"}
                  </small>
                </Link>
              ))}
              {l.postosPendentes.length > 6 && <p>e mais {l.postosPendentes.length - 6} postos</p>}
            </>
          )}
          {l.dias.length > 0 && (
            <>
              <h3>Visitas por dia</h3>
              <div className="uzi-dias">
                {l.dias.map((d) => (
                  <span key={d.rotulo} style={variaveis(d.tom)}>
                    {d.rotulo}
                    <strong>{d.texto}</strong>
                  </span>
                ))}
              </div>
            </>
          )}
          {l.mapas.length > 0 && (
            <>
              <h3>Mapa de ronda</h3>
              {l.mapas.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function Linha({ l, a, aberta, alternar, aoTratar, versao }: { l: LinhaSupervisor; a: Acompanhamento; aberta: boolean; alternar: () => void; aoTratar: (id: string) => void; versao: number }) {
  const pend: Celula = l.abertas === 0 ? { tom: "concluido", texto: "Nenhuma" } : { tom: l.semTratativa > 0 ? "atencao" : "pendente", texto: `${l.abertas} em aberto`, nota: l.semTratativa > 0 ? `${l.semTratativa} sem tratativa` : "já tratadas" };
  return (
    <li className="uzi-sup" data-aberta={aberta || undefined}>
      <button type="button" className="uzi-linha" aria-expanded={aberta} onClick={alternar}>
        <span className="uzi-nome">
          <strong>{l.nome}</strong>
          <small>
            {l.area ? ROTULO_AREA[l.area] : "Área não definida"} · {l.condominios} {l.condominios === 1 ? "condomínio" : "condomínios"}
          </small>
        </span>
        <Estado rotulo="Meta de visitas" c={l.meta} />
        <Estado rotulo="Confirmação de postos" c={l.postos} />
        <Estado rotulo="Mapa de ronda" c={l.mapa} />
        <Estado rotulo="Pendências" c={pend} />
        <span className="uzi-situacao">
          <em className="uzi-selo" style={variaveis(l.situacao.tom)}>
            {l.situacao.texto}
          </em>
        </span>
        <Icone nome="seta" tamanho={16} cor="#8B8B93" style={{ transform: aberta ? "rotate(90deg)" : "none", transition: "transform .15s" }} />
      </button>
      {aberta && <Detalhes l={l} a={a} aoTratar={aoTratar} versao={versao} />}
    </li>
  );
}

export default function InicioMaster() {
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [dados, setDados] = useState<Acompanhamento | null>(null);
  const [erro, setErro] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [aberta, setAberta] = useState<string | null>(null);
  const [tratando, setTratando] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [painel, setPainel] = useState<Painel | null>(() => painelEmCache());
  const [escolha, setEscolha] = useState<string[] | null>(lerEscolha());
  const [personalizando, setPersonalizando] = useState(false);
  const pedido = useRef(0);

  const disponiveis = useMemo<Atalho[]>(() => gruposDoUsuario().flatMap((g) => g.itens.map((i) => ({ rota: i.rota, rotulo: i.rotulo, grupo: g.titulo }))), []);
  const rotas = useMemo(() => new Set(disponiveis.map((d) => d.rota)), [disponiveis]);

  const carregar = useCallback(
    (silencioso = false) => {
      const n = ++pedido.current;
      if (!silencioso) setCarregando(true);
      return carregarAcompanhamento(periodo)
        .then((d) => {
          if (n !== pedido.current) return;
          setDados(d);
          setErro(false);
        })
        .catch(() => n === pedido.current && !silencioso && setErro(true))
        .finally(() => n === pedido.current && setCarregando(false));
    },
    [periodo],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Atualiza sozinho a cada 3 minutos, com a tela à vista.
  useEffect(() => {
    const t = window.setInterval(() => document.visibilityState === "visible" && carregar(true), 180_000);
    return () => window.clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    const doCache = () => {
      const c = painelEmCache();
      if (c) setPainel(c);
    };
    window.addEventListener("uzellar-painel", doCache);
    obterPainel(rotas).then(setPainel).catch(() => undefined);
    return () => window.removeEventListener("uzellar-painel", doCache);
  }, [rotas]);

  const atualizar = () => {
    carregar();
    setVersao((v) => v + 1);
    obterPainel(rotas, true).then(setPainel).catch(() => undefined);
  };

  const grupos = useMemo(() => {
    const l = dados?.linhas ?? [];
    return { todos: l, acao: l.filter((x) => x.situacao.tom === "atencao" || x.situacao.tom === "pendente"), emdia: l.filter((x) => x.situacao.tom === "concluido") };
  }, [dados]);
  const linhas = grupos[filtro];

  const atalhos = useMemo(() => {
    const porRota = new Map(disponiveis.map((d) => [d.rota, d]));
    const lista = escolha ?? PRIORIDADE_ATALHOS.filter((r) => porRota.has(r)).slice(0, MAX_ATALHOS_PADRAO);
    return lista.map((r) => porRota.get(r)).filter((a): a is Atalho => !!a);
  }, [escolha, disponiveis]);

  // Supervisores e confirmação de posto já estão no acompanhamento acima.
  const outras = (painel?.pendencias ?? []).filter((p) => p.id !== "supervisores" && p.id !== "postos");
  const nome = primeiroNome();

  return (
    <div style={{ background: "#0a0a0a", minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <main className="uzi" style={{ flex: 1 }}>
        <div>
          <header className="uzi-topo">
            <div>
              <h1 className="uz-titulo">
                {saudacao()}
                {nome ? `, ${nome}` : ""}
              </h1>
              <p>
                {dataDeHoje()}
                {dados?.plantaoDeOntem ? " · mostrando o plantão que começou ontem" : ""}
              </p>
            </div>
            <div className="uzi-acoes">
              <div className="uzi-periodo" role="group" aria-label="Período">
                {PERIODOS.map((p) => (
                  <button key={p.v} type="button" aria-pressed={periodo === p.v} onClick={() => setPeriodo(p.v)}>
                    {p.t}
                  </button>
                ))}
              </div>
              <button type="button" className="uzi-neutro" onClick={atualizar} disabled={carregando}>
                {carregando ? "Atualizando…" : "Atualizar"}
              </button>
            </div>
          </header>

          <div className="uzi-indicadores" aria-busy={carregando}>
            {(dados?.indicadores ?? Array.from({ length: 5 }, () => null)).map((i, n) =>
              i ? (
                <Link key={i.id} to={i.rota} style={variaveis(i.tom)}>
                  <span>{i.rotulo}</span>
                  <strong>{i.valor}</strong>
                  <small>{i.nota}</small>
                </Link>
              ) : (
                <div key={n} className="uzi-vazio" />
              ),
            )}
          </div>

          <section className="uzi-bloco" aria-labelledby="t-acomp">
            <div className="uzi-bloco-topo">
              <h2 id="t-acomp">Acompanhamento Operacional</h2>
              <div className="uzi-filtros" role="group" aria-label="Mostrar">
                {(
                  [
                    ["todos", "Todos"],
                    ["acao", "Com pendência"],
                    ["emdia", "Em dia"],
                  ] as [Filtro, string][]
                ).map(([v, t]) => (
                  <button key={v} type="button" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
                    {t} <span>{grupos[v].length}</span>
                  </button>
                ))}
              </div>
            </div>
            {erro && !dados && <p className="uzi-aviso">Não foi possível carregar o acompanhamento. Toque em Atualizar para tentar de novo.</p>}
            {!dados && !erro && <p className="uzi-aviso">Carregando os supervisores…</p>}
            {dados && (
              <>
                <div className="uzi-cabecalho" aria-hidden="true">
                  <span>Supervisor</span>
                  <span>Meta de visitas</span>
                  <span>Confirmação de postos</span>
                  <span>Mapa de ronda</span>
                  <span>Pendências</span>
                  <span>Situação geral</span>
                </div>
                <ul style={{ opacity: carregando ? 0.6 : 1 }}>
                  {linhas.map((l) => (
                    <Linha key={l.id} l={l} a={dados} aberta={aberta === l.id} alternar={() => setAberta((x) => (x === l.id ? null : l.id))} aoTratar={setTratando} versao={versao} />
                  ))}
                </ul>
                {linhas.length === 0 && <p className="uzi-aviso">{dados.linhas.length === 0 ? "Nenhum supervisor do setor Privado ativo." : filtro === "acao" ? "Nenhum supervisor com pendência." : "Nenhum supervisor em dia neste período."}</p>}
                {dados.falhas.length > 0 && <p className="uzi-aviso">Não foi possível consultar agora: {dados.falhas.join(", ")}.</p>}
              </>
            )}
          </section>

          <div className="uzi-duas">
            <section className="uzi-bloco" aria-labelledby="t-outras">
              <div className="uzi-bloco-topo">
                <h2 id="t-outras">Outras pendências</h2>
              </div>
              {!painel && <p className="uzi-aviso">Carregando…</p>}
              {painel && outras.length === 0 && <p className="uzi-aviso">{painel.falhas.length ? `Não foi possível consultar agora: ${painel.falhas.join(", ")}.` : "Nada pendente em condomínios e estoque."}</p>}
              {outras.map((p) => (
                <Link key={`${p.id}-${p.titulo}`} to={p.rota} className="uzi-outra" style={variaveis(p.tom)}>
                  <i aria-hidden="true" />
                  <span>
                    <strong>{p.titulo}</strong>
                    <small>{p.detalhe}</small>
                  </span>
                  <span className="uzi-link">{p.acao}</span>
                </Link>
              ))}
            </section>
            <section className="uzi-bloco" aria-labelledby="t-atalhos">
              <div className="uzi-bloco-topo">
                <h2 id="t-atalhos">Acesso rápido</h2>
                <button type="button" className="uzi-link" onClick={() => setPersonalizando(true)}>
                  Personalizar
                </button>
              </div>
              <div className="uzi-atalhos">
                {atalhos.map((a) => (
                  <Link key={a.rota} to={a.rota}>
                    <Icone nome={simboloTela(a.rota)} tamanho={18} cor="#A1A1AA" />
                    {a.rotulo}
                  </Link>
                ))}
              </div>
              <button type="button" className="uzi-link uzi-todas" onClick={() => window.dispatchEvent(new CustomEvent("uzellar-abrir-busca"))}>
                Ver todas as telas
              </button>
            </section>
          </div>
        </div>
      </main>

      {tratando && (
        <Janela titulo="Pendência" onFechar={() => setTratando(null)}>
          <Detalhe id={tratando} onSalvo={atualizar} />
        </Janela>
      )}
      {personalizando && (
        <Personalizar
          disponiveis={disponiveis}
          escolha={atalhos.map((a) => a.rota)}
          aoFechar={() => setPersonalizando(false)}
          aoSalvar={(r) => {
            salvarEscolha(r);
            setEscolha(r);
            setPersonalizando(false);
          }}
        />
      )}
    </div>
  );
}
