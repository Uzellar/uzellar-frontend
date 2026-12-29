import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import EstoquePagina, { Campo } from "../components/EstoquePagina";
import { CampoContrato, SeletorPesquisa } from "../components/PesquisaEstoque";
import {
  MOTIVO_REQUISICAO_LABEL,
  SETOR_LABEL,
  apiEstoque,
  estiloAreaTexto,
  estiloBotaoPequeno,
  estiloBotaoPrincipal,
  estiloCampo,
  estiloCartao,
  lerNumero,
  formatarMoeda,
  type CatalogoRequisicao,
  type KitsDoContrato,
  type MotivoRequisicao,
  type RequisicaoDetalhe,
  type Setor,
} from "../lib/estoque";
import { limpo } from "../components/Emoji";

// Nova requisição de uniformes (Supervisor e Admin Master).
// Desde 11/2026: quem pede DIGITA o nome do contrato (não precisa estar
// cadastrado; o sistema cria se for novo), escolhe o setor (Público ou
// Privado) e o motivo, e monta a lista: uniforme → tamanho → quantidade.
// O supervisor só vê se cada tamanho está disponível ou em falta.

interface Linha {
  chave: number;
  nome: string;
  uniformeId: string;
  quantidade: string;
  dica?: string; // item do kit do contrato que originou a linha (11/2026)
}

let proximaChave = 1;
const novaLinha = (): Linha => ({ chave: proximaChave++, nome: "", uniformeId: "", quantidade: "1" });

// Kit do contrato (11/2026): liga o item do kit (ex.: "Camiseta Pólo Branca")
// a um uniforme do estoque só quando a correspondência é clara: todas as
// palavras do nome mais curto aparecem no outro (pelo menos 2) e não há
// empate. Se não for claro, a linha fica para o supervisor escolher.
const IGNORAR = new Set(["de", "da", "do", "em", "com", "c", "e", "ou", "a", "o"]);
function palavras(t: string) {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((p) => p && !IGNORAR.has(p))
    .map((p) => (p.startsWith("masc") ? "masc" : p.startsWith("fem") ? "fem" : CORES_KIT[p] ?? p));
}
// Cores no masculino; a cor do uniforme do estoque precisa constar no item do kit.
const CORES_KIT: Record<string, string> = { preta: "preto", branca: "branco", vermelha: "vermelho" };
const COR = new Set(["preto", "branco", "vermelho", "verde", "cinza", "azul", "marrom"]);
function uniformeDoKit(item: string, nomes: string[]): string {
  const a = new Set(palavras(item));
  let melhor = "";
  let melhorNota = -1;
  let empate = false;
  for (const nome of nomes) {
    const b = new Set(palavras(nome));
    const comuns = [...a].filter((p) => b.has(p)).length;
    if (comuns < Math.min(2, a.size, b.size) || comuns < Math.min(a.size, b.size)) continue;
    if ([...b].some((p) => COR.has(p) && !a.has(p))) continue;
    const nota = comuns / Math.max(a.size, b.size);
    if (nota > melhorNota) {
      melhor = nome;
      melhorNota = nota;
      empate = false;
    } else if (nota === melhorNota) empate = true;
  }
  return empate ? "" : melhor;
}

// Ordem natural dos tamanhos: PP, P, M, G, GG... e números em ordem crescente.
const ORDEM_TAMANHOS = ["PP", "P", "M", "G", "GG", "XG", "XGG", "EG", "EGG", "G1", "G2", "G3", "U", "UNICO", "ÚNICO"];
function compararTamanho(a: string, b: string) {
  const na = Number(a.replace(",", ".")), nb = Number(b.replace(",", "."));
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  const ia = ORDEM_TAMANHOS.indexOf(a.trim().toUpperCase()), ib = ORDEM_TAMANHOS.indexOf(b.trim().toUpperCase());
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b, "pt-BR", { numeric: true });
}

export default function EstoqueRequisicaoNova() {
  const navigate = useNavigate();
  const [catalogo, setCatalogo] = useState<CatalogoRequisicao | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [contratoNome, setContratoNome] = useState("");
  const [colaboradorNome, setColaboradorNome] = useState("");
  const [setor, setSetor] = useState<Setor | "">("");
  const [motivo, setMotivo] = useState<MotivoRequisicao | "">("");
  const [linhas, setLinhas] = useState<Linha[]>([novaLinha()]);
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [kits, setKits] = useState<KitsDoContrato | null>(null);
  const [funcaoKit, setFuncaoKit] = useState("");

  useEffect(() => {
    apiEstoque<CatalogoRequisicao>("GET", "/requisicoes/catalogo")
      .then(setCatalogo)
      .catch((e) => setErroCarga(e.message));
  }, []);

  // Nomes de uniforme (cada um com seus tamanhos).
  const porNome = useMemo(() => {
    const mapa = new Map<string, CatalogoRequisicao["uniformes"]>();
    for (const u of catalogo?.uniformes ?? []) mapa.set(u.nome, [...(mapa.get(u.nome) ?? []), u]);
    for (const lista of mapa.values()) lista.sort((x, y) => compararTamanho(x.tamanho, y.tamanho));
    return mapa;
  }, [catalogo]);

  // Opções do campo "Uniforme" (com pesquisa): nome + quantos tamanhos têm estoque.
  const opcoesUniforme = useMemo(
    () =>
      [...porNome.entries()].map(([nome, lista]) => {
        const comEstoque = lista.filter((t) => t.disponivel).length;
        return {
          valor: nome,
          rotulo: nome,
          detalhe: (
            <span style={{ color: comEstoque ? "#22c55e" : "#f87171" }}>
              {comEstoque ? `${comEstoque} de ${lista.length} tam. disponíve${comEstoque === 1 ? "l" : "is"}` : "em falta"}
            </span>
          ),
        };
      }),
    [porNome],
  );

  // Contrato já cadastrado (nome igual): busca o kit por função dele (11/2026).
  const contratoExistente = catalogo?.contratos.find((c) => c.nome.trim().toLowerCase() === contratoNome.trim().toLowerCase()) ?? null;
  const contratoKitId = contratoExistente?.id ?? "";
  useEffect(() => {
    setKits(null);
    setFuncaoKit("");
    if (!contratoKitId) return;
    let ativo = true;
    apiEstoque<KitsDoContrato>("GET", `/kits?contratoId=${encodeURIComponent(contratoKitId)}`)
      .then((k) => ativo && setKits(k))
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [contratoKitId]);

  const usarKit = (kitId: string) => {
    const kit = kits?.kits.find((k) => k.id === kitId);
    if (!kit) return;
    const temItens = linhas.some((l) => l.nome || l.uniformeId);
    if (temItens && !window.confirm("Trocar os uniformes já escolhidos pelos itens do kit desta função?")) return;
    const nomes = [...porNome.keys()];
    setFuncaoKit(kitId);
    setLinhas(
      kit.itens.map((i) => {
        const nome = uniformeDoKit(i.item, nomes);
        const lista = porNome.get(nome) ?? [];
        return { ...novaLinha(), nome, uniformeId: lista.length === 1 ? lista[0].id : "", quantidade: String(i.quantidade), dica: i.item };
      }),
    );
  };

  // Ao digitar o nome de um contrato que já existe, já sugere o setor dele.
  const escolherContrato = (nome: string) => {
    setContratoNome(nome);
    const existente = catalogo?.contratos.find((c) => c.nome.trim().toLowerCase() === nome.trim().toLowerCase());
    if (existente && !setor) setSetor(existente.setor);
  };

  const mudar = (chave: number, campos: Partial<Linha>) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...campos } : l)));

  const enviar = async () => {
    if (salvando) return;
    setErro(null);
    if (!contratoNome.trim()) return setErro("Informe o nome do contrato.");
    if (!colaboradorNome.trim()) return setErro("Informe o nome do colaborador.");
    if (!setor) return setErro("Escolha o setor: Público ou Privado.");
    if (!motivo) return setErro("Escolha o motivo da requisição.");
    const preenchidas = linhas.filter((l) => l.nome || l.uniformeId || l.dica);
    if (preenchidas.length === 0) return setErro("Adicione pelo menos um uniforme.");
    const itens: { uniformeId: string; quantidade: number }[] = [];
    for (const l of preenchidas) {
      if (!l.nome) return setErro(`Escolha o uniforme do item do kit "${l.dica ?? ""}" ou remova a linha.`);
      if (!l.uniformeId) return setErro(`Escolha o tamanho de "${l.nome}".`);
      const q = lerNumero(l.quantidade);
      if (!q || !Number.isInteger(q) || q <= 0) return setErro("Cada item precisa de uma quantidade inteira maior que zero.");
      if (q > 1000) return setErro("Quantidade máxima por item: 1000.");
      itens.push({ uniformeId: l.uniformeId, quantidade: q });
    }
    if (new Set(itens.map((i) => i.uniformeId)).size !== itens.length) {
      return setErro("O mesmo uniforme e tamanho aparece duas vezes. Junte numa linha só.");
    }
    setSalvando(true);
    try {
      const r = await apiEstoque<RequisicaoDetalhe>("POST", "/requisicoes", {
        contratoNome: contratoNome.trim(),
        colaboradorNome: colaboradorNome.trim(),
        setor,
        motivo,
        itens,
        observacao: observacao.trim() || undefined,
      });
      navigate(`/estoque/requisicoes/${r.id}`, { replace: true });
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };

  return (
    <EstoquePagina titulo="Nova requisição" subtitulo="Peça os uniformes de que o contrato precisa. O estoque separa e registra a entrega." largura={760}>
      {erroCarga ? (
        <p style={{ fontSize: 13, color: "#f87171" }}>{erroCarga}</p>
      ) : !catalogo ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>Carregando...</p>
      ) : catalogo.uniformes.length === 0 ? (
        <p style={{ fontSize: 13, color: "#8a8a8a" }}>
          Ainda não há uniformes cadastrados no estoque. Fale com o responsável pelo estoque.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={estiloCartao}>
            <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 10px" }}>1. Contrato, colaborador, setor e motivo</p>
            <CampoContrato rotulo="Nome do contrato" valor={contratoNome} onChange={escolherContrato} contratos={catalogo.contratos} />

            {kits && kits.kits.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <p style={{ fontSize: 12, color: "#8a8a8a", margin: "0 0 6px" }}>
                  Kit do contrato por função{kits.padrao ? " (padrão do Privado)" : ""} — escolha para preencher os uniformes
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {kits.kits.map((k) => {
                    const ativo = funcaoKit === k.id;
                    return (
                      <button key={k.id} type="button" onClick={() => usarKit(k.id)} style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        cursor: "pointer",
                        fontSize: 12,
                        fontWeight: 600,
                        textAlign: "left",
                        border: ativo ? "1px solid #3B82F6" : "1px solid rgba(255,255,255,0.1)",
                        background: ativo ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
                        color: "#fff",
                      }}>
                        {k.funcao}
                        <span style={{ display: "block", fontSize: 10, fontWeight: 500, color: "#8a8a8a" }}>
                          {k.totalPecas} peças · {formatarMoeda(k.totalValor)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ marginTop: 12 }}>
              <Campo rotulo="Nome do colaborador">
                <input
                  value={colaboradorNome}
                  onChange={(e) => setColaboradorNome(e.target.value)}
                  placeholder="Quem vai receber os uniformes"
                  maxLength={150}
                  style={estiloCampo}
                />
              </Campo>
            </div>

            <p style={{ fontSize: 12, color: "#8a8a8a", margin: "12px 0 6px" }}>Setor</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {(["PUBLICO", "PRIVADO"] as Setor[]).map((s) => {
                const ativo = setor === s;
                return (
                  <button key={s} type="button" onClick={() => setSetor(s)} style={{
                    minWidth: 52,
                    padding: "8px 12px",
                    borderRadius: 8,
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 600,
                    border: ativo ? "1px solid #3B82F6" : "1px solid rgba(255,255,255,0.1)",
                    background: ativo ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
                    color: "#fff",
                  }}>
                    {SETOR_LABEL[s]}
                  </button>
                );
              })}
            </div>

            <p style={{ fontSize: 12, color: "#8a8a8a", margin: "12px 0 6px" }}>Motivo</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {(Object.keys(MOTIVO_REQUISICAO_LABEL) as MotivoRequisicao[]).map((m) => {
                const ativo = motivo === m;
                return (
                  <button key={m} type="button" onClick={() => setMotivo(m)} style={{
                    minWidth: 52,
                    padding: "8px 12px",
                    borderRadius: 8,
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 600,
                    border: ativo ? "1px solid #3B82F6" : "1px solid rgba(255,255,255,0.1)",
                    background: ativo ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
                    color: "#fff",
                  }}>
                    {MOTIVO_REQUISICAO_LABEL[m]}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={estiloCartao}>
            <p style={{ fontSize: 13, fontWeight: 700, margin: "0 0 10px" }}>2. Uniformes</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {linhas.map((l, idx) => {
                const tamanhos = porNome.get(l.nome) ?? [];
                const escolhido = tamanhos.find((t) => t.id === l.uniformeId);
                return (
                  <div key={l.chave} style={{ borderTop: idx ? "1px solid rgba(255,255,255,0.06)" : "none", paddingTop: idx ? 12 : 0 }}>
                    {l.dica && (
                      <p style={{ fontSize: 11, color: l.nome ? "#8a8a8a" : "#fbbf24", margin: "0 0 6px" }}>
                        Kit: {l.dica}
                        {!l.nome && " — escolha o uniforme correspondente no estoque"}
                      </p>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 90px auto", gap: 8, alignItems: "end" }}>
                      <SeletorPesquisa
                        rotulo="Uniforme"
                        opcoes={opcoesUniforme}
                        valor={l.nome}
                        onChange={(nome) => {
                          const lista = porNome.get(nome) ?? [];
                          mudar(l.chave, { nome, uniformeId: lista.length === 1 ? lista[0].id : "" });
                        }}
                        placeholderBusca={limpo("🔍 Pesquisar uniforme...")}
                        vazio="Nenhum uniforme encontrado."
                      />
                      <Campo rotulo="Qtd.">
                        <input value={l.quantidade} onChange={(e) => mudar(l.chave, { quantidade: e.target.value })} inputMode="numeric" style={estiloCampo} />
                      </Campo>
                      <button
                        onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((x) => x.chave !== l.chave) : [novaLinha()]))}
                        title="Remover"
                        style={{ ...estiloBotaoPequeno, height: 38 }}
                      >
                        ✕
                      </button>
                    </div>
                    {l.nome && (
                      <div style={{ marginTop: 8 }}>
                        <span style={{ fontSize: 12, color: "#8a8a8a" }}>Tamanho:</span>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                          {tamanhos.map((t) => {
                            const ativo = t.id === l.uniformeId;
                            return (
                              <button
                                key={t.id}
                                onClick={() => mudar(l.chave, { uniformeId: t.id })}
                                style={{
                                  minWidth: 52,
                                  padding: "6px 10px",
                                  borderRadius: 8,
                                  cursor: "pointer",
                                  fontSize: 13,
                                  fontWeight: 600,
                                  border: ativo ? "1px solid #3B82F6" : "1px solid rgba(255,255,255,0.1)",
                                  background: ativo ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
                                  color: "#fff",
                                }}
                              >
                                {t.tamanho}
                                <span style={{ display: "block", fontSize: 10, fontWeight: 500, color: t.disponivel ? "#22c55e" : "#f87171" }}>
                                  {t.saldo !== undefined ? `saldo ${t.saldo}` : t.disponivel ? "disponível" : "em falta"}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        {escolhido && !escolhido.disponivel && (
                          <p style={{ fontSize: 12, color: "#fbbf24", margin: "6px 0 0" }}>
                            Este tamanho está em falta agora. Você pode pedir assim mesmo: ele fica aguardando reposição.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <button onClick={() => setLinhas((ls) => [...ls, novaLinha()])} style={{ ...estiloBotaoPequeno, marginTop: 12 }}>
              + Adicionar outro uniforme
            </button>
          </div>

          <div style={estiloCartao}>
            <Campo rotulo="Observações (opcional)">
              <textarea value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: novo colaborador no posto" style={estiloAreaTexto} />
            </Campo>
            {erro && <p style={{ fontSize: 12, color: "#f87171", margin: "10px 0 0" }}>{erro}</p>}
            <button onClick={enviar} disabled={salvando} style={{ ...estiloBotaoPrincipal, marginTop: 12, width: "100%", opacity: salvando ? 0.6 : 1 }}>
              {salvando ? "Enviando..." : "Enviar requisição"}
            </button>
          </div>
        </div>
      )}
    </EstoquePagina>
  );
}
