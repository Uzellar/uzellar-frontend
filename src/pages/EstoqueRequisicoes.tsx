import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import EstoquePagina from "../components/EstoquePagina";
import AvisosCelular from "../components/AvisosCelular";
import { ehAdminMaster, perfilEstaEm } from "../lib/api";
import {
  COR_ETAPA,
  ETAPA_LABEL,
  ETAPA_LABEL_UMA,
  SETOR_LABEL,
  MOTIVO_REQUISICAO_LABEL,
  apiEstoque,
  estiloBotaoPrincipal,
  estiloCampo,
  estiloCartao,
  estiloSelo,
  etapaDe,
  formatarDataHora,
  hojeISO,
  nomeUniforme,
  type EtapaRequisicao,
  type Requisicao,
  type Setor,
} from "../lib/estoque";
import Emoji, { limpo } from "../components/Emoji";
import { destaque } from "../lib/destaque";

// Quadro de requisições de uniforme (11/2026).
// Colunas: Novas → Em separação → Aguardando reposição → Prontas para
// retirar → Entregues (últimos 30 dias). Filtros de setor, supervisor e busca.
// - Supervisor: só as próprias, com o botão "Nova requisição".
// - Master / Responsável pelo estoque: todas, para atender.

const COLUNAS: EtapaRequisicao[] = ["NOVA", "SEPARACAO", "AGUARDANDO", "PRONTA", "ENTREGUE"];
const DIAS_ALERTA = 3; // aberta há mais que isso fica em vermelho

function diasDesde(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function dataMenos(dias: number) {
  const d = new Date(`${hojeISO()}T12:00:00`);
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export default function EstoqueRequisicoes() {
  const navigate = useNavigate();
  const equipe = perfilEstaEm("ADMIN_MASTER", "ESTOQUE");
  const podePedir = perfilEstaEm("ADMIN_MASTER", "SUPERVISOR");
  const [lista, setLista] = useState<Requisicao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [setor, setSetor] = useState<Setor | "">("");
  const [supervisor, setSupervisor] = useState("");
  const [busca, setBusca] = useState("");
  const [modo, setModo] = useState<"QUADRO" | "LISTA">("QUADRO");
  const [verCanceladas, setVerCanceladas] = useState(false);

  // Abertas (todas) + tudo que foi pedido nos últimos 30 dias.
  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    Promise.all([
      apiEstoque<Requisicao[]>("GET", "/requisicoes?abertas=1&limite=1000"),
      apiEstoque<Requisicao[]>("GET", `/requisicoes?de=${dataMenos(30)}&limite=1000`),
    ])
      .then(([abertas, recentes]) => {
        if (!ativo) return;
        const mapa = new Map<string, Requisicao>();
        for (const r of [...recentes, ...abertas]) mapa.set(r.id, r);
        setLista([...mapa.values()].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)));
      })
      .catch((e) => ativo && setErro(e.message))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, []);

  const supervisores = useMemo(
    () => [...new Map(lista.map((r) => [r.solicitante.id, r.solicitante.nome])).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR")),
    [lista],
  );

  const filtradas = useMemo(() => {
    const b = semAcento(busca.trim());
    return lista.filter((r) => {
      if (setor && r.setor !== setor) return false;
      if (supervisor && r.solicitante.id !== supervisor) return false;
      if (!b) return true;
      const alvo = semAcento(`${r.numero} ${r.contrato.nome} ${r.colaboradorNome ?? ""} ${r.solicitante.nome}`);
      return alvo.includes(b);
    });
  }, [lista, setor, supervisor, busca]);

  const porEtapa = useMemo(() => {
    const m = new Map<EtapaRequisicao, Requisicao[]>();
    for (const r of filtradas) {
      const e = etapaDe(r);
      m.set(e, [...(m.get(e) ?? []), r]);
    }
    return m;
  }, [filtradas]);

  const abertasPorSetor = (s: Setor) =>
    lista.filter((r) => r.setor === s && !["ENTREGUE", "CANCELADA"].includes(etapaDe(r))).length;

  const botaoFiltro = (ativo: boolean): React.CSSProperties => ({
    fontSize: 12,
    padding: "6px 12px",
    borderRadius: 999,
    cursor: "pointer",
    border: ativo ? `1px solid ${destaque().forte}` : "1px solid rgba(255,255,255,0.08)",
    background: ativo ? (ehAdminMaster() ? destaque().suave : "rgba(255,59,59,0.12)") : "transparent",
    color: ativo ? "#fff" : "#aaa",
    fontWeight: ativo ? 600 : 500,
  });

  return (
    <EstoquePagina
      titulo={equipe ? "Requisições de uniforme" : "Minhas requisições"}
      subtitulo={
        equipe
          ? "Acompanhe cada pedido: novo, em separação, aguardando reposição, pronto para retirar e entregue."
          : "Peça uniformes para um contrato e acompanhe até a retirada no estoque."
      }
      largura={1200}
      acoes={
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <AvisosCelular />
          {podePedir && (
            <button onClick={() => navigate("/estoque/requisicoes/nova")} style={estiloBotaoPrincipal}>
              + Nova requisição
            </button>
          )}
        </div>
      }
    >
      {/* Resumo por setor */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {(["PUBLICO", "PRIVADO"] as Setor[]).map((s) => (
          <span key={s} style={{ ...estiloCartao, padding: "8px 14px", fontSize: 12 }}>
            <b style={{ color: s === "PUBLICO" ? "#60a5fa" : "#22c55e" }}>{SETOR_LABEL[s]}</b> · {abertasPorSetor(s)} em aberto
          </span>
        ))}
      </div>

      {/* Filtros */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        {(["", "PUBLICO", "PRIVADO"] as (Setor | "")[]).map((s) => (
          <button key={s || "todos"} onClick={() => setSetor(s)} style={botaoFiltro(setor === s)}>
            {s ? SETOR_LABEL[s] : "Todos os setores"}
          </button>
        ))}
        {equipe && supervisores.length > 1 && (
          <select value={supervisor} onChange={(e) => setSupervisor(e.target.value)} style={{ ...estiloCampo, width: "auto", height: 32, fontSize: 12 }}>
            <option value="">Todos os supervisores</option>
            {supervisores.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        )}
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder={limpo("🔍 Nº, contrato, colaborador...")}
          style={{ ...estiloCampo, width: 220, height: 32, fontSize: 12 }}
        />
        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <button onClick={() => setModo("QUADRO")} style={botaoFiltro(modo === "QUADRO")}>Quadro</button>
          <button onClick={() => setModo("LISTA")} style={botaoFiltro(modo === "LISTA")}>Lista</button>
        </span>
      </div>

      {carregando ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>Carregando...</p>
      ) : erro ? (
        <p style={{ fontSize: 13, color: "#f87171" }}>{erro}</p>
      ) : modo === "QUADRO" ? (
        <>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 8, alignItems: "flex-start" }}>
            {COLUNAS.map((etapa) => {
              const itens = porEtapa.get(etapa) ?? [];
              return (
                <div key={etapa} style={{ flex: "1 0 220px", minWidth: 220, background: "rgba(255,255,255,0.02)", borderRadius: 12, padding: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 6px 8px" }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: COR_ETAPA[etapa] }}>{ETAPA_LABEL[etapa]}</span>
                    <span style={estiloSelo(COR_ETAPA[etapa])}>{itens.length}</span>
                  </div>
                  {etapa === "ENTREGUE" && <p style={{ fontSize: 10, color: "#666", margin: "0 6px 6px" }}>pedidas nos últimos 30 dias</p>}
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {itens.length === 0 && <p style={{ fontSize: 11, color: "#555", margin: "4px 6px" }}>Nada aqui.</p>}
                    {itens.map((r) => (
                      <CartaoRequisicao key={r.id} r={r} equipe={equipe} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          {(porEtapa.get("CANCELADA")?.length ?? 0) > 0 && (
            <div style={{ marginTop: 10 }}>
              <button onClick={() => setVerCanceladas(!verCanceladas)} style={botaoFiltro(verCanceladas)}>
                {verCanceladas ? "Esconder" : "Ver"} canceladas ({porEtapa.get("CANCELADA")!.length})
              </button>
              {verCanceladas && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 6, marginTop: 8 }}>
                  {porEtapa.get("CANCELADA")!.map((r) => (
                    <CartaoRequisicao key={r.id} r={r} equipe={equipe} />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      ) : filtradas.length === 0 ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>Nenhuma requisição neste filtro.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filtradas.map((r) => (
            <LinhaRequisicao key={r.id} r={r} equipe={equipe} />
          ))}
        </div>
      )}
    </EstoquePagina>
  );
}

function Idade({ r }: { r: Requisicao }) {
  const etapa = etapaDe(r);
  if (etapa === "ENTREGUE" || etapa === "CANCELADA") return null;
  if (etapa === "PRONTA" && r.prontaEm) {
    const d = diasDesde(r.prontaEm);
    return <span style={{ fontSize: 11, color: d > DIAS_ALERTA ? "#f87171" : "#22c55e" }}>pronta {d === 0 ? "hoje" : `há ${d} dia${d === 1 ? "" : "s"}`}</span>;
  }
  const d = diasDesde(r.criadoEm);
  return <span style={{ fontSize: 11, color: d > DIAS_ALERTA ? "#f87171" : "#8a8a8a", fontWeight: d > DIAS_ALERTA ? 700 : 400 }}>{d === 0 ? "hoje" : `há ${d} dia${d === 1 ? "" : "s"}`}</span>;
}

function CartaoRequisicao({ r, equipe }: { r: Requisicao; equipe: boolean }) {
  const pecas = r.itens.reduce((t, i) => t + i.qtdSolicitada, 0);
  return (
    <Link to={`/estoque/requisicoes/${r.id}`} style={{ ...estiloCartao, padding: "10px 12px", textDecoration: "none", color: "#fff", display: "block", background: "rgba(255,255,255,0.05)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <b style={{ fontSize: 13 }}>Nº {r.numero}</b>
        <span style={{ ...estiloSelo(r.setor === "PUBLICO" ? "#60a5fa" : "#22c55e"), fontSize: 10, padding: "1px 7px" }}>{SETOR_LABEL[r.setor]}</span>
        <span style={{ marginLeft: "auto" }}>
          <Idade r={r} />
        </span>
      </div>
      <p style={{ fontSize: 12, margin: "4px 0 0", overflowWrap: "anywhere" }}>{r.contrato.nome}</p>
      {r.colaboradorNome && <p style={{ fontSize: 11, color: "#aaa", margin: "2px 0 0" }}><Emoji>👤 </Emoji>{r.colaboradorNome}</p>}
      <p style={{ fontSize: 11, color: "#8a8a8a", margin: "2px 0 0" }}>
        {pecas} peça{pecas === 1 ? "" : "s"}
        {r.totalEntregue > 0 && r.status !== "CONCLUIDA" ? ` · entregue ${r.totalEntregue}/${r.totalSolicitado}` : ""}
        {equipe ? ` · ${r.solicitante.nome}` : ""}
      </p>
      {r.retiradoPorNome && r.status === "CONCLUIDA" && <p style={{ fontSize: 11, color: "#8a8a8a", margin: "2px 0 0" }}>Retirado por {r.retiradoPorNome}</p>}
      {equipe && r.podeEntregarAgora && etapaDe(r) === "AGUARDANDO" && (
        <p style={{ fontSize: 11, color: "#22c55e", margin: "2px 0 0" }}>Chegou estoque para entregar</p>
      )}
    </Link>
  );
}

function LinhaRequisicao({ r, equipe }: { r: Requisicao; equipe: boolean }) {
  const etapa = etapaDe(r);
  return (
    <Link to={`/estoque/requisicoes/${r.id}`} style={{ ...estiloCartao, padding: "12px 14px", textDecoration: "none", color: "#fff", display: "block" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <b style={{ fontSize: 14 }}>Nº {r.numero}</b>
        <span style={estiloSelo(COR_ETAPA[etapa])}>{ETAPA_LABEL_UMA[etapa]}</span>
        <Idade r={r} />
        <span style={{ fontSize: 12, color: "#8a8a8a", marginLeft: "auto" }}>{formatarDataHora(r.criadoEm)}</span>
      </div>
      <p style={{ fontSize: 13, margin: "6px 0 0" }}>
        {r.contrato.nome} · {SETOR_LABEL[r.setor]}
        {r.motivo && ` · ${MOTIVO_REQUISICAO_LABEL[r.motivo]}`}
        {r.colaboradorNome && ` · para ${r.colaboradorNome}`}
        {equipe && <span style={{ color: "#8a8a8a" }}> · pedido por {r.solicitante.nome}</span>}
      </p>
      <p style={{ fontSize: 12, color: "#aaa", margin: "4px 0 0" }}>
        {r.itens.map((i) => `${i.qtdSolicitada} × ${nomeUniforme(i.uniforme)}`).join(" · ")}
      </p>
    </Link>
  );
}
