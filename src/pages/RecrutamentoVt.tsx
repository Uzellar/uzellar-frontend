import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { authHeaders } from "../lib/api";
import { BASE_RH, apiRh, hojeBrasilia, json } from "../lib/rh";

// Portal de RH — Solicitação de VT (28/12/2026).
// Ficha: foto da solicitação e "Iniciou / Não iniciou". Aba: conferir os
// dados olhando a foto, com as contas prontas, e baixar a planilha.

type JanelaT = ComponentType<{ children: ReactNode; aoFechar: () => void; tipo?: "dr" | "md" | "mdw" | "xl" }>;

type EscalaVt = "12X36" | "SEG_SEX" | "SEG_SAB" | "TODOS";
interface Trajeto {
  tipo: string;
  operadora: string;
  linha: string;
  centavos: number;
}
interface Formulario {
  nome: string;
  cpf: string;
  celular: string;
  endereco: string;
  bairroCidade: string;
  cep: string;
  querVt: boolean;
  ida?: Trajeto;
  volta?: Trajeto;
  temCartao?: boolean | null;
  nomeCartao?: string | null;
  pixTipo?: string;
  pixChave?: string;
}

export interface ItemVt {
  id: string;
  status: "AGUARDANDO" | "INICIOU" | "NAO_INICIOU" | "ENVIADA";
  etapa: string;
  querVt: boolean;
  nome: string;
  cpf: string | null;
  pixChave: string | null;
  pixTipo: string | null;
  idaCentavos: number | null;
  voltaCentavos: number | null;
  diarias: number | null;
  centroCusto: string | null;
  centroSugerido: boolean;
  telefone: string;
  cargo: string;
  posto: string;
  escala: string;
  escalaChave: EscalaVt | null;
  corte: string | null;
  contagem: Record<EscalaVt, number> | null;
  linkEm: string | null;
  formularioEm: string | null;
  formulario: Formulario | null;
  assinaturaUrl: string | null;
  inicio: string | null;
  admissaoEnviada: boolean;
  confirmadoPorNome: string | null;
  planilhaEm: string | null;
  planilhaPorNome: string | null;
  temFoto: boolean;
  fotoUrl: string | null;
  faltam: string[];
  totalCentavos: number;
}
interface ListaVt {
  itens: ItemVt[];
  semFormulario: ItemVt[];
  modelo: { nome: string; porNome: string; em: string; centros: number } | null;
  anteriores: { nome: string; porNome: string; em: string }[];
  centros: string[];
  extras: string[];
}

const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dmy = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const so = (t: string) => t.replace(/\D/g, "");
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const paraCentavos = (t: string) => Math.round(Number(t.replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) * 100) || 0;
const deCentavos = (c: number | null) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
const mascaraCpf = (t: string) => {
  const d = so(t).slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
};

const ESCALAS: [EscalaVt, string][] = [
  ["12X36", "12x36 (dia sim, dia não)"],
  ["SEG_SEX", "Segunda a sexta"],
  ["SEG_SAB", "Segunda a sábado"],
  ["TODOS", "Todos os dias"],
];

async function enviarArquivo<T>(caminho: string, arquivo: File) {
  const fd = new FormData();
  fd.append("arquivo", arquivo);
  return apiRh<T>(caminho, { method: "POST", body: fd });
}

function BotaoArquivo({ rotulo, aceita, ocupado, aoEscolher, principal = false }: { rotulo: string; aceita: string; ocupado: boolean; aoEscolher: (f: File) => void; principal?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept={aceita}
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) aoEscolher(f);
        }}
      />
      <button type="button" className={`btn ${principal ? "p" : ""}`} disabled={ocupado} onClick={() => ref.current?.click()}>
        {rotulo}
      </button>
    </>
  );
}

// Gera o link do formulário e abre o WhatsApp do colaborador com a mensagem
// pronta; é só tocar em enviar.
function EnviarFormulario({ v, aoErro, aoEnviar, principal = true }: { v: Pick<ItemVt, "id" | "linkEm" | "formularioEm">; aoErro: (t: string | null) => void; aoEnviar: () => void; principal?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const gerar = async () => {
    const r = await apiRh<{ token: string; telefone: string; nome: string; dias: number }>(`/vt/${v.id}/link`, json("POST", {}));
    const url = `${window.location.origin}${window.location.pathname}#/vt/${r.token}`;
    const primeiro = r.nome.trim().split(/\s+/)[0] ?? "";
    const texto = `Olá, ${primeiro.charAt(0).toUpperCase()}${primeiro.slice(1).toLowerCase()}! Aqui é do RH da Ulrik.\n\nPara liberar o seu vale-transporte, preencha este formulário pelo celular. Leva uns 3 minutos. Tenha em mãos o CPF, a chave Pix e a linha que você usa:\n${url}\n\nO link é só seu e vale por ${r.dias} dias.`;
    return { tel: so(r.telefone), texto };
  };
  const fazer = async (whats: boolean) => {
    // Abre a janela já no toque, senão o celular bloqueia.
    const w = whats ? window.open("about:blank", "_blank") : null;
    setOcupado(true);
    aoErro(null);
    try {
      const { tel, texto } = await gerar();
      if (whats && tel.length >= 10) {
        const u = `https://wa.me/${tel.length <= 11 ? `55${tel}` : tel}?text=${encodeURIComponent(texto)}`;
        if (w) w.location.href = u;
        else window.location.href = u;
      } else {
        w?.close();
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        if (whats) aoErro("Sem telefone na ficha: a mensagem foi copiada, é só colar na conversa.");
      }
      aoEnviar();
    } catch (e: any) {
      w?.close();
      aoErro(e.message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="bar">
      <button className={`btn ${principal ? "p" : ""}`} disabled={ocupado} onClick={() => fazer(true)}>
        {v.formularioEm ? "Pedir de novo" : v.linkEm ? "Reenviar no WhatsApp" : "Enviar no WhatsApp"}
      </button>
      <button className="btn" disabled={ocupado} onClick={() => fazer(false)}>
        {copiado ? "Copiado ✓" : "Copiar mensagem"}
      </button>
    </div>
  );
}

async function baixarPdf(id: string, nome: string) {
  const r = await fetch(`${BASE_RH}/vt/${id}/pdf`, { headers: authHeaders() });
  if (!r.ok) throw new Error("Não foi possível gerar o PDF.");
  salvarBlob(await r.blob(), `Solicitacao de VT - ${nome.normalize("NFD").replace(/[^\w\s.-]/g, "")}.pdf`);
}
function salvarBlob(b: Blob, nome: string) {
  const u = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = u;
  a.download = nome;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(u), 10_000);
}

// Respostas do formulário (no lugar da foto).
function Respostas({ v }: { v: ItemVt }) {
  const f = v.formulario!;
  const t = (x?: Trajeto) => (x ? `${x.tipo} · ${x.operadora} · linha ${x.linha} · ${reais(x.centavos)}` : "—");
  const L: [string, string][] = [
    ["Nome", f.nome],
    ["CPF", mascaraCpf(f.cpf)],
    ["Celular", f.celular],
    ["Endereço", `${f.endereco}, ${f.bairroCidade} · CEP ${f.cep}`],
    ["Quer VT?", f.querVt ? "Sim" : "NÃO quer receber"],
    ...(f.querVt
      ? ([
          ["Ida", t(f.ida)],
          ["Volta", t(f.volta)],
          ["Cartão", f.temCartao == null ? "—" : f.temCartao ? `Sim${f.nomeCartao ? ` (${f.nomeCartao})` : ""}` : "Não"],
          ["Pix", `${f.pixTipo}: ${f.pixChave}`],
        ] as [string, string][])
      : []),
  ];
  return (
    <div style={{ padding: 16 }}>
      <b>Preenchido pelo colaborador em {new Date(v.formularioEm!).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</b>
      <dl className="resp">
        {L.map(([a, b]) => (
          <div key={a}>
            <dt>{a}</dt>
            <dd>{b}</dd>
          </div>
        ))}
      </dl>
      {v.assinaturaUrl && <img src={v.assinaturaUrl} alt="Assinatura do colaborador" className="uz-manter-cor" style={{ maxWidth: "100%", height: 90, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 6 }} />}
    </div>
  );
}

// ---------------------------------------------------------------- Ficha
export function VtFicha({ id, versao, aoMudar }: { id: string; versao: string; aoMudar: () => void }) {
  const [v, setV] = useState<ItemVt | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    apiRh<ItemVt>(`/vt/${id}`)
      .then(setV)
      .catch((e) => setErro(e.message));
  }, [id, versao]);
  const fazer = async (f: () => Promise<ItemVt>) => {
    setOcupado(true);
    setErro(null);
    try {
      setV(await f());
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };
  if (!v) return erro ? <p className="erro">{erro}</p> : null;
  const confirmado = v.status === "INICIOU" || v.status === "ENVIADA";
  const podeIniciar = v.etapa === "ADMISSAO" || v.etapa === "CONTRATADO";
  const inicio = (iniciou: boolean) => fazer(() => apiRh<ItemVt>(`/vt/${id}/inicio`, json("POST", { iniciou })));
  return (
    <div className="panel" style={{ margin: "14px 0", opacity: ocupado ? 0.6 : 1 }}>
      <h2>Solicitação de VT</h2>
      <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
        {v.formularioEm ? (
          <>
            <b style={{ color: "var(--ok)" }}>
              Formulário recebido em {new Date(v.formularioEm).toLocaleDateString("pt-BR")}
              {v.querVt ? "" : " · NÃO quer receber VT"}
            </b>
            <div className="bar">
              <button className="btn" onClick={() => baixarPdf(id, v.nome).catch((e) => setErro(e.message))}>
                Baixar PDF assinado
              </button>
            </div>
          </>
        ) : (
          <small className="mut">{v.linkEm ? `Link enviado em ${new Date(v.linkEm).toLocaleDateString("pt-BR")}. Aguardando o colaborador preencher.` : "O colaborador preenche e assina pelo celular. Os dados caem prontos na aba Solicitação de VT."}</small>
        )}
        {v.status !== "ENVIADA" && <EnviarFormulario v={v} aoErro={setErro} aoEnviar={() => apiRh<ItemVt>(`/vt/${id}`).then(setV).catch(() => undefined)} principal={!v.formularioEm} />}
      </div>
      {!v.formularioEm && <details style={{ marginBottom: 12 }} open={v.temFoto}>
        <summary className="mut" style={{ cursor: "pointer", fontSize: 13 }}>Recebeu em papel? Enviar foto</summary>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
        {v.fotoUrl ? (
          <a href={v.fotoUrl} target="_blank" rel="noreferrer">
            <img src={v.fotoUrl} alt="Solicitação de VT" className="uz-manter-cor" style={{ width: 66, height: 92, objectFit: "cover", borderRadius: 8, border: "1px solid var(--ln)" }} />
          </a>
        ) : (
          <div className="mut" style={{ width: 66, height: 92, borderRadius: 8, border: "1px dashed var(--ln)", display: "grid", placeItems: "center", fontSize: 11, textAlign: "center" }}>
            sem foto
          </div>
        )}
        <div style={{ display: "grid", gap: 6 }}>
          <b>Foto da solicitação de VT</b>
          <div className="bar">
            <BotaoArquivo rotulo={v.temFoto ? "Trocar foto" : "Enviar foto"} aceita="image/*" ocupado={ocupado} aoEscolher={(f) => fazer(() => enviarArquivo<ItemVt>(`/vt/${id}/foto`, f))} />
            {v.temFoto && (
              <button className="lnk" style={{ color: "var(--rd)", fontSize: 13 }} disabled={ocupado} onClick={() => fazer(() => apiRh<ItemVt>(`/vt/${id}/foto`, { method: "DELETE" }))}>
                Remover
              </button>
            )}
          </div>
        </div>
      </div>
      </details>}
      {!podeIniciar ? null : confirmado ? (
        <p style={{ margin: 0, color: "var(--ok)", fontWeight: 700 }}>
          Iniciou{v.confirmadoPorNome ? ` · confirmado por ${v.confirmadoPorNome}` : ""}.{" "}
          <span className="mut" style={{ fontWeight: 400 }}>{v.status === "ENVIADA" ? `VT na planilha em ${new Date(v.planilhaEm!).toLocaleDateString("pt-BR")}.` : "Está na aba Solicitação de VT."}</span>
        </p>
      ) : (
        <>
          <b>A pessoa iniciou?</b>
          {!v.admissaoEnviada && <small className="mut" style={{ display: "block" }}>Libera depois de enviar a admissão ao DP.</small>}
          {v.status === "NAO_INICIOU" && <small style={{ display: "block", color: "var(--rd)", fontWeight: 700 }}>Marcado como não iniciou{v.confirmadoPorNome ? ` por ${v.confirmadoPorNome}` : ""}.</small>}
          <div className="bar" style={{ marginTop: 8 }}>
            <button className="btn p" disabled={ocupado || !v.admissaoEnviada} onClick={() => inicio(true)}>
              Iniciou
            </button>
            <button className="btn" disabled={ocupado || !v.admissaoEnviada || v.status === "NAO_INICIOU"} onClick={() => inicio(false)}>
              Não iniciou
            </button>
          </div>
          {v.admissaoEnviada && v.etapa === "ADMISSAO" && (
            <small className="mut" style={{ display: "block", marginTop: 6 }}>
              “Iniciou” também passa a pessoa para Contratado, avisa o supervisor e manda o VT para a aba Solicitação de VT.
            </small>
          )}
        </>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- Conferir (foto ao lado dos campos)
function Conferir({ v, centros, posicao, Janela, aoFechar, aoSalvar }: { v: ItemVt; centros: string[]; posicao: string; Janela: JanelaT; aoFechar: () => void; aoSalvar: (v: ItemVt, proximo: boolean) => void }) {
  const [f, setF] = useState({
    nome: v.nome,
    cpf: mascaraCpf(v.cpf ?? ""),
    pixTipo: v.pixTipo ?? "",
    pixChave: v.pixChave ?? "",
    ida: deCentavos(v.idaCentavos),
    volta: deCentavos(v.voltaCentavos),
    diarias: v.diarias ? String(v.diarias) : "",
    centro: v.centroCusto ?? "",
    querVt: v.querVt,
  });
  const [escala, setEscala] = useState<EscalaVt | "">(v.escalaChave ?? "");
  const [zoom, setZoom] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [foto, setFoto] = useState(v.fotoUrl);
  const ida = paraCentavos(f.ida);
  const volta = paraCentavos(f.volta);
  const total = (ida + volta) * (parseInt(f.diarias, 10) || 0);
  const calc = v.contagem && escala ? v.contagem[escala] : 0;

  const avisos: string[] = [];
  if (ida && volta && ida !== volta) avisos.push("Ida e volta com valores diferentes. Confira na foto.");
  if (f.pixTipo === "CPF/CNPJ" && so(f.pixChave).length === 11 && so(f.cpf).length === 11 && so(f.pixChave) !== so(f.cpf)) avisos.push("A chave Pix é um CPF diferente do CPF da pessoa.");

  const salvar = async (proximo: boolean) => {
    setOcupado(true);
    setErro(null);
    try {
      const r = await apiRh<ItemVt>(
        `/vt/${v.id}`,
        json("PATCH", { nome: f.nome, cpf: so(f.cpf), pixTipo: f.pixTipo, pixChave: f.pixChave, idaCentavos: ida, voltaCentavos: volta, diarias: parseInt(f.diarias, 10) || 0, centroCusto: f.centro, querVt: f.querVt }),
      );
      aoSalvar(r, proximo);
    } catch (e: any) {
      setErro(e.message);
      setOcupado(false);
    }
  };
  const trocarFoto = async (a: File) => {
    setOcupado(true);
    try {
      setFoto((await enviarArquivo<ItemVt>(`/vt/${v.id}/foto`, a)).fotoUrl);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Janela aoFechar={aoFechar} tipo="xl">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
        <div>
          <h1 style={{ fontSize: 20 }}>{v.nome}</h1>
          <span className="mut">
            {v.cargo} · {v.posto} · início {dmy(v.inicio)}
            {v.escala ? ` · ${v.escala}` : ""} · {posicao}
          </span>
        </div>
        <button className="btn" onClick={aoFechar} aria-label="Fechar" style={{ alignSelf: "flex-start" }}>
          ✕
        </button>
      </div>
      <div className="vt2">
        <div className="vtfoto">
          {v.formulario && v.formularioEm ? (
            <Respostas v={v} />
          ) : foto ? (
            <img src={foto} alt="Solicitação de VT" className="uz-manter-cor" onClick={() => setZoom(!zoom)} title={zoom ? "Tocar para diminuir" : "Tocar para aumentar"} style={{ width: zoom ? "200%" : "100%", cursor: zoom ? "zoom-out" : "zoom-in", display: "block" }} />
          ) : (
            <div style={{ padding: 30, textAlign: "center" }}>
              <p className="mut">Sem formulário e sem foto. Mande o formulário pelo WhatsApp na ficha, ou envie a foto do papel.</p>
              <BotaoArquivo rotulo="Enviar foto" aceita="image/*" ocupado={ocupado} aoEscolher={trocarFoto} principal />
            </div>
          )}
        </div>
        <div className="fl" style={{ alignContent: "start", opacity: ocupado ? 0.6 : 1 }}>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={!f.querVt} onChange={(e) => setF({ ...f, querVt: !e.target.checked })} />
            Marcou que NÃO quer receber VT
          </label>
          {f.querVt && (
            <>
              <label>
                Nome do favorecido
                <input value={f.nome} maxLength={120} onChange={(e) => setF({ ...f, nome: e.target.value })} />
              </label>
              <label>
                CPF
                <input value={f.cpf} inputMode="numeric" onChange={(e) => setF({ ...f, cpf: mascaraCpf(e.target.value) })} />
              </label>
              <div className="dois">
                <label>
                  Tipo da chave Pix
                  <select
                    value={f.pixTipo}
                    onChange={(e) => {
                      const t = e.target.value;
                      const chave = f.pixChave || (t === "CPF/CNPJ" ? so(f.cpf) : t === "CELULAR" ? v.telefone : "");
                      setF({ ...f, pixTipo: t, pixChave: chave });
                    }}
                  >
                    <option value="">Escolha...</option>
                    {["CPF/CNPJ", "CELULAR", "E-MAIL", "ALEATÓRIA"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Chave Pix
                  <input value={f.pixChave} maxLength={160} onChange={(e) => setF({ ...f, pixChave: e.target.value })} />
                </label>
              </div>
              <div className="dois">
                <label>
                  Total da ida (R$)
                  <input value={f.ida} inputMode="decimal" placeholder="5,95" onChange={(e) => setF({ ...f, ida: e.target.value })} onBlur={() => !f.volta && setF((x) => ({ ...x, volta: x.ida }))} />
                </label>
                <label>
                  Total da volta (R$)
                  <input value={f.volta} inputMode="decimal" placeholder="5,95" onChange={(e) => setF({ ...f, volta: e.target.value })} />
                </label>
              </div>
              <div className="vtdias">
                <b>Diárias</b>
                <div className="dois">
                  <label>
                    Escala
                    <select
                      value={escala}
                      onChange={(e) => {
                        const x = e.target.value as EscalaVt;
                        setEscala(x);
                        if (v.contagem && x) setF({ ...f, diarias: String(v.contagem[x]) });
                      }}
                    >
                      {!escala && <option value="">Escolha...</option>}
                      {ESCALAS.map(([x, n]) => (
                        <option key={x} value={x}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Quantidade
                    <input value={f.diarias} inputMode="numeric" maxLength={2} onChange={(e) => setF({ ...f, diarias: so(e.target.value) })} />
                  </label>
                </div>
                <small className="mut">
                  {v.corte ? `Contadas do início (${dmy(v.inicio).slice(0, 5)}) até o 5º dia útil (${dmy(v.corte).slice(0, 5)})${calc ? `: ${calc}` : ""}.` : "Falta a data de início na ficha."}
                  {calc > 0 && Number(f.diarias) !== calc ? " Você mudou a quantidade." : ""}
                </small>
              </div>
              <label>
                Centro de custo{v.centroSugerido && f.centro === v.centroCusto ? " (sugerido pelo condomínio da vaga)" : ""}
                <select value={f.centro} onChange={(e) => setF({ ...f, centro: e.target.value })}>
                  <option value="">Escolha...</option>
                  {f.centro && !centros.includes(f.centro) && <option>{f.centro}</option>}
                  {centros.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <div className="vttotal">
                <span className="mut">
                  ({deCentavos(ida) || "0,00"} + {deCentavos(volta) || "0,00"}) × {f.diarias || 0}
                </span>
                <b>{reais(total)}</b>
              </div>
              {avisos.map((a) => (
                <div key={a} className="note w" style={{ margin: 0 }}>
                  ⚠️ {a}
                </div>
              ))}
            </>
          )}
          {erro && <p className="erro">{erro}</p>}
          <div className="bar">
            <button className="btn p" disabled={ocupado} onClick={() => salvar(true)}>
              Salvar e ir para a próxima
            </button>
            <button className="btn" disabled={ocupado} onClick={() => salvar(false)}>
              Salvar
            </button>
          </div>
        </div>
      </div>
    </Janela>
  );
}

// ---------------------------------------------------------------- Aba
export function TelaVt({ Janela, aoAbrirFicha }: { Janela: JanelaT; aoAbrirFicha: (id: string) => void }) {
  const [d, setD] = useState<ListaVt | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [aba, setAba] = useState<"FORM" | "FAZER" | "ENVIADA" | "SEM">("FAZER");
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [editar, setEditar] = useState<string | null>(null);
  const [emissao, setEmissao] = useState(hojeBrasilia());
  const [vencimento, setVencimento] = useState(hojeBrasilia());
  const [novoCentro, setNovoCentro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const carregar = useCallback(
    () =>
      apiRh<ListaVt>("/vt")
        .then(setD)
        .catch((e) => setErro(e.message)),
    [],
  );
  useEffect(() => {
    carregar();
  }, [carregar]);
  if (!d) return <p className={erro ? "erro" : "mut"}>{erro ?? "Carregando..."}</p>;

  const fazer = d.itens.filter((x) => x.status === "INICIOU" && x.querVt);
  const enviadas = d.itens.filter((x) => x.status === "ENVIADA");
  const sem = d.itens.filter((x) => x.status === "INICIOU" && !x.querVt);
  const t = semAcento(q.trim());
  const L = (aba === "FORM" ? d.semFormulario : aba === "FAZER" ? fazer : aba === "ENVIADA" ? enviadas : sem).filter((x) => !t || semAcento(`${x.nome} ${x.posto} ${x.centroCusto ?? ""}`).includes(t));
  const prontos = fazer.filter((x) => !x.faltam.length);
  const escolhidos = prontos.filter((x) => !fora.has(x.id));
  const total = escolhidos.reduce((a, x) => a + x.totalCentavos, 0);
  const item = d.itens.find((x) => x.id === editar) ?? null;

  const acao = async (f: () => Promise<string | null>) => {
    setOcupado(true);
    setErro(null);
    setAviso(null);
    try {
      setAviso(await f());
      await carregar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };
  const trocarModelo = (f: File) =>
    acao(async () => {
      const r = await enviarArquivo<{ entraram: string[]; sairam: string[]; total: number; colunasNovas: string[] }>("/vt/modelo", f);
      return [
        `Planilha guardada com ${r.total} centros de custo.`,
        r.entraram.length ? `Entraram: ${r.entraram.join(", ")}.` : "",
        r.sairam.length ? `Saíram: ${r.sairam.join(", ")}.` : "",
        r.colunasNovas.length ? `Atenção: a planilha tem colunas que o sistema não preenche: ${r.colunasNovas.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
    });
  const baixar = () =>
    acao(async () => {
      const r = await fetch(`${BASE_RH}/vt/planilha`, { method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ ids: escolhidos.map((x) => x.id), emissao, vencimento }) });
      if (!r.ok) {
        const e = await r.json().catch(() => ({}));
        throw new Error((Array.isArray(e.message) ? e.message[0] : e.message) ?? "Não foi possível gerar a planilha.");
      }
      salvarBlob(await r.blob(), `Controle de VT - ${emissao.slice(8, 10)}${emissao.slice(5, 7)}.xlsx`);
      return `Planilha baixada com ${escolhidos.length} pessoa(s), total ${reais(total)}. Elas foram para “Já na planilha”.`;
    });

  return (
    <>
      <div className="top">
        <div>
          <h1>Solicitação de VT</h1>
          <span className="mut">Quem o RH confirmou que iniciou entra aqui sozinho, com os dados do formulário. Confira e baixe a planilha.</span>
        </div>
        <div className="bar">
          <input placeholder="Buscar nome ou condomínio" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" style={{ minWidth: 220 }} />
        </div>
      </div>
      {erro && <div className="note w">{erro}</div>}
      {aviso && <div className="note" style={{ background: "var(--oks)", color: "var(--ok)", fontWeight: 700 }}>{aviso}</div>}

      <div className="panel" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <b>Planilha modelo</b>
          <br />
          {d.modelo ? (
            <small className="mut">
              {d.modelo.nome} · {d.centros.length} centros de custo · por {d.modelo.porNome} em {new Date(d.modelo.em).toLocaleDateString("pt-BR")}
            </small>
          ) : (
            <small style={{ color: "var(--rd)", fontWeight: 700 }}>Suba a planilha de VT uma vez para começar.</small>
          )}
        </div>
        {novoCentro === null ? (
          <button className="btn" disabled={!d.modelo} onClick={() => setNovoCentro("")}>
            + Centro de custo
          </button>
        ) : (
          <div className="bar">
            <input autoFocus placeholder="Ex.: 03.221 - COND. NOVO" value={novoCentro} maxLength={120} onChange={(e) => setNovoCentro(e.target.value)} aria-label="Novo centro de custo" style={{ minWidth: 230 }} />
            <button
              className="btn p"
              disabled={!novoCentro.trim() || ocupado}
              onClick={() =>
                acao(async () => {
                  const r = await apiRh<{ nome: string }>("/vt/centros", json("POST", { nome: novoCentro }));
                  setNovoCentro(null);
                  return `${r.nome} entrou na lista e sai nas próximas planilhas.`;
                })
              }
            >
              Adicionar
            </button>
            <button className="btn" onClick={() => setNovoCentro(null)}>
              Cancelar
            </button>
          </div>
        )}
        <BotaoArquivo rotulo={d.modelo ? "Substituir planilha" : "Subir planilha"} aceita=".xlsx" ocupado={ocupado} aoEscolher={trocarModelo} principal={!d.modelo} />
      </div>

      <div className="bar" style={{ marginBottom: 12 }}>
        {(
          [
            ["FORM", "Falta o formulário", d.semFormulario.length],
            ["FAZER", "Para a planilha", fazer.length],
            ["ENVIADA", "Já na planilha", enviadas.length],
            ["SEM", "Não quer VT", sem.length],
          ] as const
        ).map(([k, n, c]) => (
          <button key={k} className={`chip ${aba === k ? "on" : ""}`} aria-pressed={aba === k} onClick={() => setAba(k)}>
            {n} <b>{c}</b>
          </button>
        ))}
      </div>

      {aba === "FORM" ? (
        <div className="panel scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Colaborador</th>
                <th>Etapa</th>
                <th>Formulário</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <button className="lnk" style={{ color: "var(--ink)", fontSize: 14, fontWeight: 800, padding: 0 }} onClick={() => aoAbrirFicha(x.id)}>
                        {x.nome}
                      </button>
                      <small className="mut">
                        {x.posto}
                        {x.inicio ? ` · início ${dmy(x.inicio)}` : ""}
                      </small>
                    </td>
                    <td>{x.etapa === "PROPOSTA" ? "Proposta" : x.etapa === "ADMISSAO" ? "Admissão" : "Contratado"}</td>
                    <td>{x.linkEm ? <span className="mut">Enviado em {new Date(x.linkEm).toLocaleDateString("pt-BR")}, sem resposta</span> : <span style={{ color: "var(--wn)", fontWeight: 700 }}>Não enviado</span>}</td>
                    <td>
                      <EnviarFormulario v={x} aoErro={setErro} aoEnviar={carregar} principal={!x.linkEm} />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="mut">
                    {t ? "Ninguém encontrado com essa busca." : "Todos já mandaram o formulário."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="panel scroll">
        <table className="tbl">
          <thead>
            <tr>
              {aba === "FAZER" && <th style={{ width: 34 }} aria-label="Escolher" />}
              <th>Colaborador</th>
              <th>Centro de custo</th>
              <th>Ida + volta</th>
              <th>Diárias</th>
              <th>Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {L.length ? (
              L.map((x) => (
                <tr key={x.id}>
                  {aba === "FAZER" && (
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Incluir ${x.nome}`}
                        disabled={!!x.faltam.length}
                        checked={!x.faltam.length && !fora.has(x.id)}
                        onChange={(e) => {
                          const n = new Set(fora);
                          if (e.target.checked) n.delete(x.id);
                          else n.add(x.id);
                          setFora(n);
                        }}
                      />
                    </td>
                  )}
                  <td>
                    <button className="lnk" style={{ color: "var(--ink)", fontSize: 14, fontWeight: 800, padding: 0 }} onClick={() => aoAbrirFicha(x.id)}>
                      {x.nome}
                    </button>
                    <small className="mut">
                      {x.posto} · início {dmy(x.inicio)}
                    </small>
                    {aba === "FAZER" && x.faltam.length > 0 && (
                      <small style={{ display: "block", color: "var(--wn)", fontWeight: 700 }}>Falta: {x.faltam.join(", ")}</small>
                    )}
                    {!x.temFoto && !x.formularioEm && <small style={{ display: "block", color: "var(--rd)", fontWeight: 700 }}>Sem formulário</small>}
                  </td>
                  <td>{x.centroCusto || "—"}</td>
                  <td>{(x.idaCentavos ?? 0) + (x.voltaCentavos ?? 0) ? reais((x.idaCentavos ?? 0) + (x.voltaCentavos ?? 0)) : "—"}</td>
                  <td>{x.diarias ?? "—"}</td>
                  <td>
                    <b>{x.totalCentavos ? reais(x.totalCentavos) : "—"}</b>
                  </td>
                  <td>
                    {x.status === "ENVIADA" ? (
                      <button
                        className="btn"
                        disabled={ocupado}
                        onClick={() =>
                          acao(async () => {
                            await apiRh(`/vt/${x.id}`, json("PATCH", { reabrir: true }));
                            return `${x.nome} voltou para a lista.`;
                          })
                        }
                      >
                        Voltar para a lista
                      </button>
                    ) : (
                      <button className={`btn ${x.faltam.length && x.querVt ? "p" : ""}`} onClick={() => setEditar(x.id)}>
                        {x.faltam.length && x.querVt ? "Preencher" : "Conferir"}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="mut">
                  {t ? "Ninguém encontrado com essa busca." : aba === "FAZER" ? "Ninguém esperando. Quando o RH clicar em “Iniciou” na ficha, a pessoa aparece aqui." : "Ninguém aqui."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {aba === "FAZER" && fazer.length > 0 && (
        <div className="panel" style={{ display: "flex", gap: 14, alignItems: "end", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <span className="mut">{escolhidos.length} pessoa(s) na planilha</span>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{reais(total)}</div>
          </div>
          <div className="fl" style={{ gridAutoFlow: "column" }}>
            <label>
              Emissão
              <input type="date" value={emissao} onChange={(e) => setEmissao(e.target.value)} />
            </label>
            <label>
              Vencimento
              <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
            </label>
          </div>
          <button className="btn p" disabled={!d.modelo || !escolhidos.length || ocupado} onClick={baixar}>
            Baixar planilha
          </button>
        </div>
      )}

      {item && (
        <Conferir
          key={item.id}
          v={item}
          centros={d.centros}
          posicao={`${fazer.findIndex((x) => x.id === item.id) + 1} de ${fazer.length}`}
          Janela={Janela}
          aoFechar={() => {
            setEditar(null);
            carregar();
          }}
          aoSalvar={(_, proximo) => {
            const i = fazer.findIndex((x) => x.id === item.id);
            const prox = [...fazer.slice(i + 1), ...fazer.slice(0, Math.max(i, 0))].find((x) => x.faltam.length);
            setEditar(proximo && prox ? prox.id : null);
            carregar();
          }}
        />
      )}
    </>
  );
}
