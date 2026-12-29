import { useEffect, useMemo, useState } from "react";
import EstoquePagina, { Campo } from "../components/EstoquePagina";
import { SeletorPesquisa } from "../components/PesquisaEstoque";
import { ehAdminMaster } from "../lib/api";
import {
  SETOR_LABEL,
  apiEstoque,
  estiloBotaoPequeno,
  estiloBotaoPrincipal,
  estiloCampo,
  estiloCartao,
  estiloSelo,
  formatarMoeda,
  lerNumero,
  type Contrato,
  type ItemKit,
  type KitUniforme,
  type Setor,
} from "../lib/estoque";
import { limpo } from "../components/Emoji";

// Kits por contrato e função (11/2026): o que cada função recebe de
// uniforme, com quantidade e valor — base do desconto em rescisão.
// Público: kit próprio de cada contrato. Privado: kits padrão, que valem
// para todos os contratos privados. Só o Admin Master altera.

const PADRAO_PRIVADO = "__padrao_privado__";

export default function EstoqueKits() {
  const master = ehAdminMaster();
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [kits, setKits] = useState<KitUniforme[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [setor, setSetor] = useState<Setor>("PUBLICO");
  const [escolhido, setEscolhido] = useState("");

  const carregar = async () => {
    setErroCarga(null);
    try {
      const [c, k] = await Promise.all([apiEstoque<Contrato[]>("GET", "/contratos"), apiEstoque<KitUniforme[]>("GET", "/kits")]);
      setContratos(c);
      setKits(k);
    } catch (e: any) {
      setErroCarga(e.message);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  const kitsPorContrato = useMemo(() => {
    const m = new Map<string, KitUniforme[]>();
    for (const k of kits) {
      const chave = k.contratoId ?? (k.setor === "PRIVADO" ? PADRAO_PRIVADO : "");
      if (!chave) continue;
      m.set(chave, [...(m.get(chave) ?? []), k]);
    }
    return m;
  }, [kits]);

  const opcoes = useMemo(() => {
    const lista = contratos
      .filter((c) => c.setor === setor)
      .map((c) => {
        const n = kitsPorContrato.get(c.id)?.length ?? 0;
        return {
          valor: c.id,
          rotulo: c.nome,
          detalhe:
            n > 0 ? (
              <span style={{ color: "#22c55e" }}>{n} {n === 1 ? "função" : "funções"}</span>
            ) : setor === "PRIVADO" ? (
              <span style={{ color: "#8a8a8a" }}>kit padrão do Privado</span>
            ) : (
              <span style={{ color: "#f87171" }}>sem kit</span>
            ),
        };
      });
    if (setor === "PRIVADO") lista.unshift({ valor: PADRAO_PRIVADO, rotulo: "Kit padrão do Privado (todos os contratos)", detalhe: <span style={{ color: "#22c55e" }}>padrão</span> });
    return lista;
  }, [contratos, setor, kitsPorContrato]);

  const contrato = contratos.find((c) => c.id === escolhido) ?? null;
  const proprios = kitsPorContrato.get(escolhido) ?? [];
  const usaPadrao = escolhido !== PADRAO_PRIVADO && contrato?.setor === "PRIVADO" && proprios.length === 0;
  const mostrados = escolhido === "" ? [] : usaPadrao ? kitsPorContrato.get(PADRAO_PRIVADO) ?? [] : proprios;
  const semKit = contratos.filter((c) => c.setor === "PUBLICO" && !kitsPorContrato.has(c.id)).length;

  const trocarKit = (novo: KitUniforme) => setKits((ks) => ks.map((k) => (k.id === novo.id ? novo : k)));

  const novaFuncao = async () => {
    const funcao = window.prompt("Nome da função (ex.: Porteiro, Auxiliar de Limpeza):")?.trim();
    if (!funcao) return;
    try {
      const corpo = escolhido === PADRAO_PRIVADO ? { setor: "PRIVADO", funcao } : { contratoId: escolhido, funcao };
      const k = await apiEstoque<KitUniforme>("POST", "/kits", corpo);
      setKits((ks) => [...ks, k]);
    } catch (e: any) {
      alert(e.message);
    }
  };

  return (
    <EstoquePagina titulo="Kits por contrato" subtitulo="O que cada função recebe de uniforme, com quantidade e valor (base do desconto em rescisão)." largura={900}>
      {carregando ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>Carregando...</p>
      ) : erroCarga ? (
        <p style={{ fontSize: 13, color: "#f87171" }}>{erroCarga}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={estiloCartao}>
            <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
              {(["PUBLICO", "PRIVADO"] as Setor[]).map((s) => {
                const ativo = setor === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSetor(s);
                      setEscolhido(s === "PRIVADO" ? PADRAO_PRIVADO : "");
                    }}
                    style={{
                      padding: "8px 14px",
                      borderRadius: 8,
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: 600,
                      border: ativo ? "1px solid #3B82F6" : "1px solid rgba(255,255,255,0.1)",
                      background: ativo ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
                      color: "#fff",
                    }}
                  >
                    {SETOR_LABEL[s]}
                  </button>
                );
              })}
            </div>
            <SeletorPesquisa
              rotulo="Contrato"
              opcoes={opcoes}
              valor={escolhido}
              onChange={setEscolhido}
              placeholderBusca={limpo("🔍 Pesquisar contrato...")}
              vazio="Nenhum contrato encontrado."
            />
            {setor === "PUBLICO" && semKit > 0 && (
              <p style={{ fontSize: 11, color: "#8a8a8a", margin: "8px 0 0" }}>
                {semKit} contrato{semKit === 1 ? "" : "s"} público{semKit === 1 ? "" : "s"} ainda sem kit.
              </p>
            )}
          </div>

          {escolhido && (
            <>
              {usaPadrao && (
                <p style={{ fontSize: 12, color: "#8a8a8a", margin: 0 }}>
                  Este contrato usa o <b>kit padrão do Privado</b>. Para mudar, altere o kit padrão (vale para todos os contratos privados).
                </p>
              )}
              {mostrados.length === 0 && <p style={{ fontSize: 13, color: "#8a8a8a", margin: 0 }}>Nenhuma função cadastrada para este contrato.</p>}
              {mostrados.map((k) => (
                <CartaoKit key={k.id} kit={k} podeEditar={master && !usaPadrao} onMudou={trocarKit} />
              ))}
              {master && !usaPadrao && (
                <button onClick={novaFuncao} style={{ ...estiloBotaoPequeno, alignSelf: "flex-start" }}>
                  + Nova função neste {escolhido === PADRAO_PRIVADO ? "kit padrão" : "contrato"}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </EstoquePagina>
  );
}

function CartaoKit({ kit, podeEditar, onMudou }: { kit: KitUniforme; podeEditar: boolean; onMudou: (k: KitUniforme) => void }) {
  const [editando, setEditando] = useState<ItemKit | "novo" | null>(null);
  return (
    <div style={estiloCartao}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
        <p style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>{kit.funcao}</p>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <span style={estiloSelo("#60a5fa")}>{kit.totalPecas} peças</span>
          <span style={estiloSelo("#22c55e")}>{formatarMoeda(kit.totalValor)}</span>
          {kit.itensSemValor > 0 && <span style={estiloSelo("#fbbf24")}>{kit.itensSemValor} sem valor</span>}
        </div>
      </div>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
          <thead>
            <tr style={{ color: "#8a8a8a", textAlign: "left" }}>
              <th style={{ padding: "4px 6px", fontWeight: 600 }}>Item</th>
              <th style={{ padding: "4px 6px", fontWeight: 600, textAlign: "right" }}>Qtd.</th>
              <th style={{ padding: "4px 6px", fontWeight: 600, textAlign: "right" }}>Valor unit.</th>
              <th style={{ padding: "4px 6px", fontWeight: 600, textAlign: "right" }}>Subtotal</th>
              {podeEditar && <th />}
            </tr>
          </thead>
          <tbody>
            {kit.itens.map((i) =>
              editando !== "novo" && editando?.id === i.id ? (
                <tr key={i.id}>
                  <td colSpan={5} style={{ padding: "6px 0" }}>
                    <FormItem kitId={kit.id} item={i} onSalvo={(k) => { onMudou(k); setEditando(null); }} onCancelar={() => setEditando(null)} />
                  </td>
                </tr>
              ) : (
                <tr key={i.id} style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                  <td style={{ padding: "6px" }}>
                    {i.item}
                    {i.observacao && <span style={{ display: "block", fontSize: 11, color: "#8a8a8a" }}>{i.observacao}</span>}
                  </td>
                  <td style={{ padding: "6px", textAlign: "right" }}>{i.quantidade}</td>
                  <td style={{ padding: "6px", textAlign: "right", color: i.valorUnitario === null ? "#fbbf24" : undefined }}>
                    {i.valorUnitario === null ? "sem valor" : formatarMoeda(i.valorUnitario)}
                  </td>
                  <td style={{ padding: "6px", textAlign: "right" }}>{formatarMoeda(i.subtotal)}</td>
                  {podeEditar && (
                    <td style={{ padding: "6px", textAlign: "right" }}>
                      <button onClick={() => setEditando(i)} style={estiloBotaoPequeno}>Editar</button>
                    </td>
                  )}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {podeEditar &&
        (editando === "novo" ? (
          <div style={{ marginTop: 8 }}>
            <FormItem kitId={kit.id} onSalvo={(k) => { onMudou(k); setEditando(null); }} onCancelar={() => setEditando(null)} />
          </div>
        ) : (
          <button onClick={() => setEditando("novo")} style={{ ...estiloBotaoPequeno, marginTop: 8 }}>+ Item</button>
        ))}
    </div>
  );
}

function FormItem({ kitId, item, onSalvo, onCancelar }: { kitId: string; item?: ItemKit; onSalvo: (k: KitUniforme) => void; onCancelar: () => void }) {
  const [nome, setNome] = useState(item?.item ?? "");
  const [qtd, setQtd] = useState(String(item?.quantidade ?? 1));
  const [valor, setValor] = useState(item?.valorUnitario === null || item?.valorUnitario === undefined ? "" : String(item.valorUnitario).replace(".", ","));
  const [obs, setObs] = useState(item?.observacao ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setErro(null);
    if (!nome.trim()) return setErro("Informe o item.");
    const q = lerNumero(qtd);
    if (!q || !Number.isInteger(q) || q <= 0) return setErro("Quantidade inteira maior que zero.");
    const v = lerNumero(valor);
    if (Number.isNaN(v) || (v !== undefined && v < 0)) return setErro("Valor inválido.");
    setSalvando(true);
    try {
      const corpo = { item: nome.trim(), quantidade: q, valorUnitario: v === undefined ? null : v, observacao: obs.trim() };
      const k = item
        ? await apiEstoque<KitUniforme>("PATCH", `/kits/itens/${item.id}`, corpo)
        : await apiEstoque<KitUniforme>("POST", `/kits/${kitId}/itens`, corpo);
      onSalvo(k);
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };

  const excluir = async () => {
    if (!item || !window.confirm(`Tirar "${item.item}" deste kit?`)) return;
    setSalvando(true);
    try {
      onSalvo(await apiEstoque<KitUniforme>("DELETE", `/kits/itens/${item.id}`));
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) 70px 100px", gap: 8, alignItems: "end", background: "rgba(255,255,255,0.03)", padding: 10, borderRadius: 8 }}>
      <Campo rotulo="Item">
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={200} style={estiloCampo} />
      </Campo>
      <Campo rotulo="Qtd.">
        <input value={qtd} onChange={(e) => setQtd(e.target.value)} inputMode="numeric" style={estiloCampo} />
      </Campo>
      <Campo rotulo="Valor unit. (R$)">
        <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="sem valor" inputMode="decimal" style={estiloCampo} />
      </Campo>
      <div style={{ gridColumn: "1 / -1" }}>
        <Campo rotulo="Observação (opcional)">
          <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} style={estiloCampo} />
        </Campo>
      </div>
      {erro && <p style={{ gridColumn: "1 / -1", fontSize: 12, color: "#f87171", margin: 0 }}>{erro}</p>}
      <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={salvar} disabled={salvando} style={{ ...estiloBotaoPrincipal, opacity: salvando ? 0.6 : 1 }}>{salvando ? "Salvando..." : "Salvar"}</button>
        <button onClick={onCancelar} style={estiloBotaoPequeno}>Cancelar</button>
        {item && (
          <button onClick={excluir} disabled={salvando} style={{ ...estiloBotaoPequeno, color: "#f87171", marginLeft: "auto" }}>Tirar do kit</button>
        )}
      </div>
    </div>
  );
}
