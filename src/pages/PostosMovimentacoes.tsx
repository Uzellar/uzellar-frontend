import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import NavAdmin from "../components/NavAdmin";
import { CORES, FONTES, STATUS } from "../theme";
import { authHeaders } from "../lib/api";
import { mensagemErro } from "../lib/mapaRonda";
import { BASE_POSTOS, ROTULO_AREA, apiPostos, dataBr, dataHoraBr, hojeBrasilia, somarDias } from "../lib/postos";
import { normalizarBusca } from "../components/SeletorCondominio";
import { limpo } from "../components/Emoji";

// Histórico de movimentações da Confirmação de posto (11/2026) — só Admin
// Master. Tudo o que foi marcado, alterado ou desmarcado (com motivo), os
// eventos do posto (recolhimento, demissão, iniciante, remanejamento) e os
// apoios extras, pela data e hora em que aconteceram. Baixa em Excel.

interface Movimentacao {
  quando: string;
  dia: string;
  posto: string;
  colaborador: string;
  area: string | null;
  tipo: "MARCACAO" | "EVENTO" | "APOIO";
  acao: string;
  antes: string | null;
  depois: string | null;
  motivo: string | null;
  observacao: string | null;
  usuario: string;
  perfil: string | null;
}

const campo = "h-10 rounded-lg bg-white/5 border border-white/15 px-3 text-sm text-white";

const FILTROS: { id: string; rotulo: string; teste: (m: Movimentacao) => boolean }[] = [
  { id: "todos", rotulo: "Tudo", teste: () => true },
  { id: "alteracoes", rotulo: "Alterações", teste: (m) => m.acao === "Alterou" || m.acao === "Desmarcou" },
  { id: "marcacoes", rotulo: "Marcações", teste: (m) => m.tipo === "MARCACAO" },
  { id: "eventos", rotulo: "Eventos do posto", teste: (m) => m.tipo === "EVENTO" },
  { id: "apoios", rotulo: "Apoio extra", teste: (m) => m.tipo === "APOIO" },
];

function corDaAcao(acao: string) {
  if (acao === "Desmarcou") return "#f87171";
  if (acao === "Alterou") return "#fbbf24";
  if (acao === "Marcou") return "#34d399";
  return "#93c5fd";
}

export default function PostosMovimentacoes() {
  const hoje = hojeBrasilia();
  const [de, setDe] = useState(somarDias(hoje, -6));
  const [ate, setAte] = useState(hoje);
  const [dados, setDados] = useState<Movimentacao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("todos");
  const [busca, setBusca] = useState("");
  const [baixando, setBaixando] = useState(false);

  const carregar = useCallback(async () => {
    if (!de || !ate) return;
    setDados(null);
    try {
      setDados(await apiPostos<Movimentacao[]>(`/movimentos?de=${de}&ate=${ate}`, {}, "Não foi possível carregar as movimentações."));
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
      setDados([]);
    }
  }, [de, ate]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const visiveis = useMemo(() => {
    const f = FILTROS.find((x) => x.id === filtro) ?? FILTROS[0];
    const termo = normalizarBusca(busca);
    return (dados ?? []).filter(
      (m) => f.teste(m) && (!termo || normalizarBusca(`${m.posto} ${m.colaborador} ${m.usuario} ${m.motivo ?? ""}`).includes(termo)),
    );
  }, [dados, filtro, busca]);

  const baixar = async () => {
    setBaixando(true);
    try {
      const r = await fetch(`${BASE_POSTOS}/movimentos/excel?de=${de}&ate=${ate}`, { headers: authHeaders() });
      if (!r.ok) throw new Error(await mensagemErro(r, "Não foi possível gerar o Excel."));
      const blob = await r.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `Movimentações postos ${dataBr(de).replace(/\//g, "-")} a ${dataBr(ate).replace(/\//g, "-")}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBaixando(false);
    }
  };

  const contagem = (id: string) => (dados ?? []).filter((FILTROS.find((x) => x.id === id) ?? FILTROS[0]).teste).length;

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "1.5rem 1rem 4rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1000, margin: "0 auto" }} className="uz-estoque">
          <Link to="/confirmacao-posto" className="uz-voltar text-xs text-white/60">
            ← Confirmação de posto
          </Link>
          <p className="uz-titulo" style={{ fontSize: 22, fontWeight: 900, color: CORES.texto, margin: "6px 0 0", fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>
            Movimentações dos postos
          </p>
          <p style={{ fontSize: 12, color: "#8a8a8a", margin: "4px 0 16px" }}>
            Tudo o que foi marcado, alterado ou desmarcado na Confirmação de posto, com quem fez, quando e o motivo. Só o Administrador Master vê esta tela.
          </p>

          <div className="flex flex-wrap items-end gap-2 mb-3">
            <label className="text-[11px] text-white/50 flex flex-col gap-1">
              De
              <input type="date" value={de} max={ate} onChange={(e) => setDe(e.target.value)} className={campo} style={{ colorScheme: "dark" }} />
            </label>
            <label className="text-[11px] text-white/50 flex flex-col gap-1">
              Até
              <input type="date" value={ate} min={de} max={hoje} onChange={(e) => setAte(e.target.value)} className={campo} style={{ colorScheme: "dark" }} />
            </label>
            <button
              type="button"
              disabled={baixando || !dados}
              onClick={baixar}
              className="h-10 px-4 rounded-full text-white text-sm font-semibold disabled:opacity-40 ml-auto"
              style={{ background: STATUS.acao }}
            >
              {baixando ? "Gerando..." : limpo("⬇ Baixar planilha (Excel)")}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 mb-3">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                className={`h-9 px-4 rounded-full text-xs font-semibold border ${filtro === f.id ? "bg-white/15 border-white/50 text-white" : "border-white/15 text-white/70"}`}
              >
                {f.rotulo} ({contagem(f.id)})
              </button>
            ))}
          </div>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={limpo("🔎 Posto, colaborador, quem fez ou motivo")} className={`${campo} w-full mb-3`} />

          {erro && <p className="text-sm text-red-400">{erro}</p>}
          {dados === null && !erro && <p className="text-sm text-white/50">Carregando...</p>}
          {dados && visiveis.length === 0 && !erro && <p className="text-sm text-white/50">Nenhuma movimentação neste período.</p>}

          <div className="flex flex-col gap-2">
            {visiveis.map((m, i) => (
              <div key={`${m.quando}-${i}`} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold rounded-full px-2 py-0.5" style={{ color: corDaAcao(m.acao), border: `1px solid ${corDaAcao(m.acao)}55` }}>
                    {m.acao}
                  </span>
                  <span className="text-sm text-white font-semibold">{m.colaborador || "—"}</span>
                  <span className="text-xs text-white/50">
                    {m.posto}
                    {m.area ? ` · ${ROTULO_AREA[m.area] ?? m.area}` : ""} · dia {dataBr(m.dia)}
                  </span>
                </div>
                {(m.antes || m.depois) && (
                  <p className="text-xs text-white/75 m-0 mt-1">
                    {m.antes ? (
                      <>
                        <span className="text-white/45 line-through">{m.antes}</span>
                        {m.depois ? " → " : ""}
                      </>
                    ) : null}
                    {m.depois}
                  </p>
                )}
                {m.motivo && (
                  <p className="text-xs m-0 mt-1" style={{ color: "#fbbf24" }}>
                    Motivo: {m.motivo}
                  </p>
                )}
                {m.observacao && <p className="text-xs text-white/50 m-0 mt-1">Obs.: {m.observacao}</p>}
                <p className="text-[11px] text-white/40 m-0 mt-1">
                  {dataHoraBr(m.quando)} · {m.usuario || "—"}
                  {m.perfil === "ADMIN_MASTER" ? " (Admin Master)" : m.perfil === "SUPERVISOR" ? " (Supervisor)" : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
