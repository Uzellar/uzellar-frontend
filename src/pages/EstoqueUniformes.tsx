import { useEffect, useMemo, useState } from "react";
import EstoquePagina, { Campo } from "../components/EstoquePagina";
import AbasLinhaEstoque, { TEXTOS_LINHA, useLinhaEstoque, type LinhaEstoque } from "../components/AbasLinhaEstoque";
import {
  apiEstoque,
  estiloAreaTexto,
  estiloBotaoPequeno,
  estiloBotaoPrincipal,
  estiloCampo,
  estiloCartao,
  estiloGrade,
  estiloRotulo,
  estiloSelo,
  formatarMoeda,
  lerNumero,
  type Fornecedor,
  type Uniforme,
} from "../lib/estoque";

// Cadastro de uniformes (um registro por tipo + tamanho) e saldo atual.
// O saldo não é editável aqui: só muda por entrada, saída ou estorno.

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function EstoqueUniformes() {
  const [uniformes, setUniformes] = useState<Uniforme[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [soBaixo, setSoBaixo] = useState(false);
  const [verInativos, setVerInativos] = useState(false);
  const [editando, setEditando] = useState<Uniforme | "novo" | null>(null);
  // Uniformes ou Materiais (12/2026) — mesmo cadastro, uma linha por vez.
  const [linha, setLinha] = useLinhaEstoque();
  const txt = TEXTOS_LINHA[linha];
  const material = linha === "MATERIAL";

  const carregar = async () => {
    setErroCarga(null);
    try {
      const [u, f] = await Promise.all([
        apiEstoque<Uniforme[]>("GET", `/uniformes?linha=${linha}${verInativos ? "&inativos=1" : ""}`),
        apiEstoque<Fornecedor[]>("GET", "/fornecedores"),
      ]);
      setUniformes(u);
      setFornecedores(f);
    } catch (e: any) {
      setErroCarga(e.message);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    setCarregando(true);
    setEditando(null);
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verInativos, linha]);

  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    return uniformes.filter(
      (u) =>
        (!soBaixo || u.estoqueBaixo) &&
        (!termo || semAcento(`${u.nome} ${u.tipo} ${u.tamanho} ${u.categoria ?? ""} ${u.fornecedor?.nome ?? ""}`).includes(termo)),
    );
  }, [uniformes, busca, soBaixo]);

  const ativos = uniformes.filter((u) => u.ativo);
  const totalPecas = ativos.reduce((s, u) => s + u.saldo, 0);
  const baixos = ativos.filter((u) => u.estoqueBaixo).length;

  return (
    <EstoquePagina
      titulo={material ? "Materiais e saldo" : "Uniformes e saldo"}
      subtitulo={
        material
          ? "Produtos de limpeza, EPIs, ferramentas e outros. Cada material tem um cadastro por unidade/embalagem. O saldo muda só com entradas e saídas."
          : "Cada uniforme tem um cadastro por tamanho. O saldo muda só com entradas e saídas."
      }
      acoes={
        <button onClick={() => setEditando(editando === "novo" ? null : "novo")} style={{ ...estiloBotaoPrincipal, borderRadius: 9999 }}>
          {editando === "novo" ? "Cancelar" : `+ Novo ${txt.item}`}
        </button>
      }
    >
      <AbasLinhaEstoque linha={linha} onChange={setLinha} />
      <div style={{ ...estiloGrade, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", marginBottom: 16 }}>
        <Indicador rotulo="Itens cadastrados" valor={ativos.length} />
        <Indicador rotulo={material ? "Unidades em estoque" : "Peças em estoque"} valor={totalPecas} />
        <Indicador rotulo="Estoque baixo" valor={baixos} destaque={baixos > 0} />
      </div>

      {editando === "novo" && (
        <FormUniforme linha={linha} fornecedores={fornecedores} existentes={uniformes} aoSalvar={async () => { setEditando(null); await carregar(); }} aoCancelar={() => setEditando(null)} />
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "16px 0 12px" }}>
        <input placeholder={material ? "Pesquisar material, tipo, embalagem ou fornecedor" : "Pesquisar uniforme, tipo, tamanho ou fornecedor"} value={busca} onChange={(e) => setBusca(e.target.value)} style={{ ...estiloCampo, flex: "1 1 240px", width: "auto" }} />
        <label style={{ fontSize: 12, color: "#aaa", display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={soBaixo} onChange={(e) => setSoBaixo(e.target.checked)} /> Só estoque baixo
        </label>
        <label style={{ fontSize: 12, color: "#aaa", display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={verInativos} onChange={(e) => setVerInativos(e.target.checked)} /> Mostrar desativados
        </label>
      </div>

      {carregando ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>Carregando...</p>
      ) : erroCarga ? (
        <p style={{ fontSize: 13, color: "#f87171" }}>{erroCarga}</p>
      ) : filtrados.length === 0 ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>{uniformes.length === 0 ? `Nenhum ${txt.item} cadastrado ainda.` : `Nenhum ${txt.item} encontrado.`}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {filtrados.map((u) =>
            editando !== "novo" && editando?.id === u.id ? (
              <FormUniforme key={u.id} linha={linha} uniforme={u} fornecedores={fornecedores} aoSalvar={async () => { setEditando(null); await carregar(); }} aoCancelar={() => setEditando(null)} />
            ) : (
              <div key={u.id} style={{ ...estiloCartao, padding: "12px 16px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", opacity: u.ativo ? 1 : 0.55 }}>
                <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                  <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>
                    {u.nome} <span style={{ color: "#aaa", fontWeight: 500 }}>· {u.tamanho}</span>{" "}
                    {!u.ativo && <span style={{ fontSize: 11, color: "#f87171" }}>(desativado)</span>}
                  </p>
                  <p style={{ fontSize: 12, color: "#8a8a8a", margin: "2px 0 0" }}>
                    {[u.tipo, u.categoria, u.fornecedor?.nome, u.valorUnitario !== null ? formatarMoeda(u.valorUnitario) : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontSize: 20, fontWeight: 800, margin: 0, color: u.estoqueBaixo ? "#f87171" : "#fff" }}>{u.saldo}</p>
                  <p style={{ fontSize: 11, color: "#8a8a8a", margin: 0 }}>mínimo {u.estoqueMinimo}</p>
                </div>
                {u.estoqueBaixo && <span style={estiloSelo("#f87171")}>Repor</span>}
                <button onClick={() => setEditando(u)} style={estiloBotaoPequeno}>Editar</button>
              </div>
            ),
          )}
        </div>
      )}
    </EstoquePagina>
  );
}

function Indicador({ rotulo, valor, destaque }: { rotulo: string; valor: number; destaque?: boolean }) {
  return (
    <div style={{ ...estiloCartao, padding: "14px 16px" }}>
      <p style={{ fontSize: 12, color: "#8a8a8a", margin: 0 }}>{rotulo}</p>
      <p style={{ fontSize: 24, fontWeight: 800, margin: "4px 0 0", color: destaque ? "#f87171" : "#fff" }}>{valor.toLocaleString("pt-BR")}</p>
    </div>
  );
}

// Cadastro novo (11/2026): vários tamanhos de uma vez, no formato
// "G 14, GG 05" — tamanho e quantidade já em estoque, separados por
// vírgula. Tamanho sem número entra com quantidade 0. Cada tamanho vira
// um cadastro próprio, como antes.
interface TamanhoQtd {
  tamanho: string;
  quantidade: number;
}
function lerTamanhos(texto: string): { itens: TamanhoQtd[]; erro: string | null } {
  const partes = texto.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean);
  const itens: TamanhoQtd[] = [];
  for (const parte of partes) {
    const achado = parte.match(/^(.+?)\s*[-:=x×]?\s+(\d+)$/i) ?? parte.match(/^(\S+?)\s*[-:=x×]\s*(\d+)$/i);
    const tamanho = (achado ? achado[1] : parte).trim();
    const quantidade = achado ? Number(achado[2]) : 0;
    if (!tamanho) return { itens, erro: `Não entendi "${parte}". Use, por exemplo: G 14, GG 05` };
    if (tamanho.length > 20) return { itens, erro: `O tamanho "${tamanho}" é longo demais (máximo 20 letras).` };
    if (itens.some((i) => i.tamanho.toLowerCase() === tamanho.toLowerCase())) {
      return { itens, erro: `O tamanho ${tamanho} aparece mais de uma vez.` };
    }
    itens.push({ tamanho, quantidade });
  }
  return { itens, erro: null };
}

function FormUniforme({
  linha,
  uniforme,
  fornecedores,
  existentes = [],
  aoSalvar,
  aoCancelar,
}: {
  linha: LinhaEstoque;
  uniforme?: Uniforme;
  fornecedores: Fornecedor[];
  existentes?: Uniforme[];
  aoSalvar: () => Promise<void>;
  aoCancelar: () => void;
}) {
  const novo = !uniforme;
  const material = linha === "MATERIAL";
  const txt = TEXTOS_LINHA[linha];
  const [nome, setNome] = useState(uniforme?.nome ?? "");
  const [tipo, setTipo] = useState(uniforme?.tipo ?? "");
  const [categoria, setCategoria] = useState(uniforme?.categoria ?? "");
  const [descricao, setDescricao] = useState(uniforme?.descricao ?? "");
  const [tamanho, setTamanho] = useState(uniforme?.tamanho ?? "");
  const [fornecedorId, setFornecedorId] = useState(uniforme?.fornecedorId ?? "");
  const [valor, setValor] = useState(uniforme?.valorUnitario != null ? String(uniforme.valorUnitario).replace(".", ",") : "");
  const [minimo, setMinimo] = useState(String(uniforme?.estoqueMinimo ?? 0));
  const [saldoInicial, setSaldoInicial] = useState("");
  const [tamanhosTexto, setTamanhosTexto] = useState("");
  const tamanhosLidos = lerTamanhos(tamanhosTexto);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async (extra?: { ativo: boolean }) => {
    const valorNum = lerNumero(valor);
    const minimoNum = lerNumero(minimo) ?? 0;
    const saldoNum = lerNumero(saldoInicial);
    if (!extra && novo) {
      if (!nome.trim() || !tipo.trim()) return setErro("Preencha nome e tipo.");
      if (tamanhosLidos.erro) return setErro(tamanhosLidos.erro);
      if (tamanhosLidos.itens.length === 0) return setErro(material ? "Informe a unidade/embalagem. Ex.: Galão 5 L 10" : "Informe os tamanhos. Ex.: G 14, GG 05");
      if (Number.isNaN(valorNum) || (valorNum !== undefined && valorNum < 0)) return setErro("Valor unitário inválido.");
      if (!Number.isInteger(minimoNum) || minimoNum < 0) return setErro("A quantidade mínima precisa ser um número inteiro.");
      const repetido = tamanhosLidos.itens.find((t) =>
        existentes.some((u) => u.nome.trim().toLowerCase() === nome.trim().toLowerCase() && u.tamanho.trim().toLowerCase() === t.tamanho.toLowerCase()),
      );
      if (repetido) return setErro(`Já existe "${nome.trim()}" ${material ? "em" : "no tamanho"} ${repetido.tamanho}. Tire ${material ? "essa embalagem" : "esse tamanho"} da lista (para somar quantidade, use Entradas).`);
      setSalvando(true);
      setErro(null);
      // Um cadastro por tamanho. Se algum falhar, os anteriores já ficaram
      // salvos — a mensagem diz quais entraram e qual deu erro.
      const feitos: string[] = [];
      for (const t of tamanhosLidos.itens) {
        try {
          await apiEstoque("POST", "/uniformes", {
            nome: nome.trim(),
            tipo: tipo.trim(),
            categoria: categoria.trim() || undefined,
            descricao: descricao.trim() || undefined,
            tamanho: t.tamanho,
            fornecedorId: fornecedorId || undefined,
            valorUnitario: valorNum,
            estoqueMinimo: minimoNum,
            saldoInicial: t.quantidade || undefined,
            linha,
          });
          feitos.push(t.tamanho);
        } catch (e: any) {
          setErro(
            (feitos.length ? `Cadastrados: ${feitos.join(", ")}. ` : "") +
              `Erro ${material ? "em" : "no tamanho"} ${t.tamanho}: ${e.message}` +
              (feitos.length ? " Tire da lista os tamanhos já cadastrados antes de tentar de novo." : ""),
          );
          if (feitos.length) setTamanhosTexto(tamanhosLidos.itens.filter((x) => !feitos.includes(x.tamanho)).map((x) => `${x.tamanho} ${x.quantidade}`).join(", "));
          setSalvando(false);
          return;
        }
      }
      setSalvando(false);
      await aoSalvar();
      return;
    }
    if (!extra) {
      if (!nome.trim() || !tipo.trim() || !tamanho.trim()) return setErro(`Preencha nome, tipo e ${txt.tamanho}.`);
      if (Number.isNaN(valorNum) || (valorNum !== undefined && valorNum < 0)) return setErro("Valor unitário inválido.");
      if (!Number.isInteger(minimoNum) || minimoNum < 0) return setErro("A quantidade mínima precisa ser um número inteiro.");
      if (saldoNum !== undefined && (!Number.isInteger(saldoNum) || saldoNum < 0)) return setErro("A quantidade inicial precisa ser um número inteiro.");
    }
    setSalvando(true);
    setErro(null);
    try {
      if (extra) {
        await apiEstoque("PATCH", `/uniformes/${uniforme!.id}`, extra);
      } else if (novo) {
        await apiEstoque("POST", "/uniformes", {
          nome: nome.trim(),
          tipo: tipo.trim(),
          categoria: categoria.trim() || undefined,
          descricao: descricao.trim() || undefined,
          tamanho: tamanho.trim(),
          fornecedorId: fornecedorId || undefined,
          valorUnitario: valorNum,
          estoqueMinimo: minimoNum,
          saldoInicial: saldoNum,
          linha,
        });
      } else {
        await apiEstoque("PATCH", `/uniformes/${uniforme!.id}`, {
          nome: nome.trim(),
          tipo: tipo.trim(),
          categoria: categoria.trim(),
          descricao: descricao.trim(),
          tamanho: tamanho.trim(),
          fornecedorId,
          valorUnitario: valorNum === undefined ? null : valorNum,
          estoqueMinimo: minimoNum,
        });
      }
      await aoSalvar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div style={{ ...estiloCartao, border: "1px solid rgba(59,130,246,0.3)", marginBottom: 8 }}>
      <p style={{ fontSize: 14, fontWeight: 700, margin: "0 0 12px" }}>{novo ? `Novo ${txt.item}` : `Editar ${uniforme!.nome} · ${uniforme!.tamanho}`}</p>
      <div style={estiloGrade}>
        <Campo rotulo="Nome *"><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={material ? "Ex.: Desinfetante, Luva de látex" : "Ex.: Camisa operacional"} style={estiloCampo} /></Campo>
        <Campo rotulo="Tipo *"><input value={tipo} onChange={(e) => setTipo(e.target.value)} placeholder={material ? "Ex.: Produto de limpeza, EPI, Ferramenta" : "Ex.: Camisa, Calça, Jaqueta"} style={estiloCampo} /></Campo>
        {novo ? (
          <Campo rotulo={material ? "Unidade/embalagem e quantidade *" : "Tamanhos e quantidades *"}>
            <input
              value={tamanhosTexto}
              onChange={(e) => setTamanhosTexto(e.target.value)}
              placeholder={material ? "Ex.: Galão 5 L 10, Frasco 1 L 24" : "Ex.: P 10, M 08, G 14, GG 05"}
              style={estiloCampo}
            />
          </Campo>
        ) : (
          <Campo rotulo={material ? "Unidade/embalagem *" : "Tamanho *"}><input value={tamanho} onChange={(e) => setTamanho(e.target.value)} placeholder={material ? "Ex.: Galão 5 L, Unidade, Par" : "Ex.: P, M, G, 42"} style={estiloCampo} /></Campo>
        )}
        <Campo rotulo="Categoria"><input value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex.: Portaria, Limpeza" style={estiloCampo} /></Campo>
        <Campo rotulo="Fornecedor">
          <select value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} style={estiloCampo}>
            <option value="">— nenhum —</option>
            {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Valor unitário (R$)"><input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 39,90" inputMode="decimal" style={estiloCampo} /></Campo>
        <Campo rotulo="Quantidade mínima (alerta)"><input value={minimo} onChange={(e) => setMinimo(e.target.value)} inputMode="numeric" style={estiloCampo} /></Campo>
        {!novo && (
          <Campo rotulo="Saldo atual"><div style={{ ...estiloCampo, display: "flex", alignItems: "center", color: "#aaa" }}>{uniforme!.saldo} (muda só por entrada/saída)</div></Campo>
        )}
      </div>
      <div style={{ marginTop: 10 }}>
        <Campo rotulo="Descrição"><textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} style={estiloAreaTexto} /></Campo>
      </div>
      {novo && tamanhosTexto.trim() && (
        <div style={{ fontSize: 12, color: "#8a8a8a", margin: "8px 0 0" }}>
          {tamanhosLidos.erro ? (
            <span style={{ color: "#fbbf24" }}>{tamanhosLidos.erro}</span>
          ) : (
            <>
              Vai cadastrar {tamanhosLidos.itens.length} {material ? (tamanhosLidos.itens.length === 1 ? "embalagem" : "embalagens") : tamanhosLidos.itens.length === 1 ? "tamanho" : "tamanhos"}:{" "}
              <b style={{ color: "#fff" }}>{tamanhosLidos.itens.map((t) => `${t.tamanho} (${t.quantidade})`).join(" · ")}</b>.
              {" "}As quantidades ficam registradas como entrada ("Saldo inicial") no histórico.
            </>
          )}
        </div>
      )}
      {erro && <p style={{ fontSize: 12, color: "#f87171", margin: "10px 0 0" }}>{erro}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button onClick={() => salvar()} disabled={salvando} style={{ ...estiloBotaoPrincipal, opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Salvando..." : novo ? (tamanhosLidos.itens.length > 1 ? `Cadastrar ${tamanhosLidos.itens.length} ${material ? "embalagens" : "tamanhos"}` : `Cadastrar ${txt.item}`) : "Salvar alterações"}
        </button>
        <button onClick={aoCancelar} disabled={salvando} style={estiloBotaoPequeno}>Cancelar</button>
        <span style={{ flex: 1 }} />
        {!novo && (
          <button onClick={() => salvar({ ativo: !uniforme!.ativo })} disabled={salvando} style={estiloBotaoPequeno}>
            {uniforme!.ativo ? "Desativar" : "Reativar"}
          </button>
        )}
      </div>
    </div>
  );
}
