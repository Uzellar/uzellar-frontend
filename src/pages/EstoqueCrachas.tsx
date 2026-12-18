import { useCallback, useEffect, useState } from "react";
import EstoquePagina from "../components/EstoquePagina";
import { apiEstoque, estiloBotaoPequeno, estiloBotaoPrincipal, estiloCartao } from "../lib/estoque";
import type { PedidoCracha } from "../lib/recrutamento";

// Crachás (12/2026): pedidos que chegam do Portal de RH quando o candidato
// vai para Contratado no recrutamento — nome, cargo, área, posto, início e a
// foto do colaborador. A equipe do estoque (Renata) faz o crachá e marca
// como feito. Admin Master e Responsável pelo estoque.

type Filtro = "PENDENTE" | "FEITO" | "";

function dataHora(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

async function baixarFoto(p: PedidoCracha) {
  if (!p.fotoUrl) return;
  try {
    const r = await fetch(p.fotoUrl);
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `cracha-${p.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").toLowerCase()}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch {
    window.open(p.fotoUrl, "_blank", "noopener");
  }
}

export default function EstoqueCrachas() {
  const [filtro, setFiltro] = useState<Filtro>("PENDENTE");
  const [lista, setLista] = useState<PedidoCracha[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const carregar = useCallback(() => {
    apiEstoque<PedidoCracha[]>("GET", `/crachas${filtro ? `?status=${filtro}` : ""}`)
      .then((l) => {
        setLista(l);
        setErro(null);
      })
      .catch((e) => setErro(e.message));
  }, [filtro]);
  useEffect(carregar, [carregar]);

  const marcar = async (p: PedidoCracha, feito: boolean) => {
    setOcupado(p.id);
    try {
      await apiEstoque("PATCH", `/crachas/${p.id}`, { feito });
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const abas: [Filtro, string][] = [
    ["PENDENTE", "Pendentes"],
    ["FEITO", "Feitos"],
    ["", "Todos"],
  ];

  return (
    <EstoquePagina titulo="Crachás" subtitulo="Pedidos do RH: cada contratado chega aqui com cargo, posto e foto para fazer o crachá." largura={1000}>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }} role="tablist">
        {abas.map(([v, nome]) => (
          <button
            key={nome}
            role="tab"
            aria-selected={filtro === v}
            onClick={() => setFiltro(v)}
            style={filtro === v ? { ...estiloBotaoPrincipal, height: 34 } : { ...estiloBotaoPequeno, height: 34 }}
          >
            {nome}
          </button>
        ))}
      </div>
      {erro && <p style={{ color: "#f87171", fontSize: 13 }}>{erro}</p>}
      {!lista ? (
        <p style={{ color: "#8a8a8a" }}>Carregando...</p>
      ) : !lista.length ? (
        <div style={{ ...estiloCartao, color: "#8a8a8a" }}>{filtro === "PENDENTE" ? "Nenhum crachá pendente." : "Nenhum pedido."}</div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {lista.map((p) => (
            <div key={p.id} style={{ ...estiloCartao, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", opacity: ocupado === p.id ? 0.6 : 1 }}>
              {p.fotoUrl ? (
                <a href={p.fotoUrl} target="_blank" rel="noreferrer" title="Abrir a foto">
                  <img src={p.fotoUrl} alt={`Foto de ${p.nome}`} className="uz-manter-cor" style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 10 }} />
                </a>
              ) : (
                <div style={{ width: 88, height: 88, borderRadius: 10, border: "1px dashed rgba(255,255,255,0.2)", display: "grid", placeItems: "center", fontSize: 12, color: "#f59e0b", textAlign: "center" }}>
                  sem foto
                  <br />
                  ainda
                </div>
              )}
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{p.nome}</div>
                <div style={{ fontSize: 13, color: "#cfcfcf", marginTop: 2 }}>
                  <b>{p.cargo || "—"}</b>
                  {p.area ? ` · ${p.area}` : ""}
                </div>
                <div style={{ fontSize: 13, color: "#cfcfcf" }}>
                  Posto: {p.postoNome || "—"}
                  {p.escala ? ` · ${p.escala}` : ""}
                  {p.inicioBr ? ` · início ${p.inicioBr}` : ""}
                </div>
                <div style={{ fontSize: 12, color: "#8a8a8a", marginTop: 4 }}>
                  Pedido em {dataHora(p.criadoEm)}
                  {p.solicitadoPorNome ? ` por ${p.solicitadoPorNome}` : ""}
                  {p.status === "FEITO" ? ` · feito em ${dataHora(p.feitoEm)}${p.feitoPorNome ? ` por ${p.feitoPorNome}` : ""}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: p.status === "FEITO" ? "#22c55e" : "#f59e0b", textAlign: "center" }}>{p.status === "FEITO" ? "✓ Feito" : "Pendente"}</span>
                {p.fotoUrl && (
                  <button style={estiloBotaoPequeno} onClick={() => baixarFoto(p)}>
                    Baixar foto
                  </button>
                )}
                {p.status === "PENDENTE" ? (
                  <button style={estiloBotaoPrincipal} disabled={ocupado === p.id} onClick={() => marcar(p, true)}>
                    Marcar como feito
                  </button>
                ) : (
                  <button style={estiloBotaoPequeno} disabled={ocupado === p.id} onClick={() => marcar(p, false)}>
                    Reabrir
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </EstoquePagina>
  );
}
