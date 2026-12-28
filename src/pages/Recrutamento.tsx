import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./Recrutamento.css";
import { TelaVt, VtFicha } from "./RecrutamentoVt";
import SlaSelo, { COR_SLA } from "../components/SlaSelo";
import logoTalentos from "../assets/ulrik-talentos-logo.jpg";
import { getPerfil } from "../lib/api";
import { apiRh, dataHoraBr, hojeBrasilia, json } from "../lib/rh";
import { aplicarTema, getTema, setTema } from "../lib/tema";
import { FRASES, FRASES_DIA_SEMANA } from "../lib/talentosFrases";
import {
  CATEGORIAS,
  acharCombinado,
  apiRecrutamento,
  type CandidatoDetalhe,
  type CandidatoLista,
  type Convidado,
  type CategoriaEvento,
  type Equipe,
  type Etapa,
  type ItemAgenda,
  type MensagemPronta,
  type Modelo,
  type OpcoesRecrutamento,
  type OrdemImplantacao,
  type Painel,
  type PessoaBanco,
  type PessoaBusca,
  type PostoOrdem,
  type ResumoAgenda,
  type Semana,
  type StatusGoogle,
  type StatusContato,
  type VagaRecrutamento,
  type Reprovacao,
  type ReprovadoPor,
  vagaEncerradaRh,
} from "../lib/recrutamento";

// PORTAL DE RH — ULRIK TALENTOS (12/2026), no visual do protótipo da
// Adriane Porto: Painel, Números da semana, Agenda, Eventos de RH, Funil,
// Vagas (por colaborador), Ordens de implantação, Candidatos e Modelos de
// e-mail. Só perfil RH e Administrador Master. As vagas vêm da Gestão de
// vagas (aprovadas) e o RH também pode abrir vaga direto aqui.

type Vista = "painel" | "numeros" | "agenda" | "rh" | "funil" | "vagas" | "vaga" | "ordens" | "cands" | "banco" | "vt" | "modelos";
const VISTAS: Vista[] = ["painel", "numeros", "agenda", "rh", "funil", "vagas", "vaga", "ordens", "cands", "banco", "vt", "modelos"];
const ETAPAS: Etapa[] = ["TRIAGEM", "ENTREVISTA_RH", "ENTREVISTA_GESTOR", "PROPOSTA", "ADMISSAO", "CONTRATADO", "REPROVADO", "DECLINOU"];
// Etapas de saída (pedem o motivo).
const SAIDAS: Etapa[] = ["REPROVADO", "DECLINOU"];
// Ao entrar nestas etapas (vindo de antes), confere os documentos da Proposta.
const DEPOIS_DA_PROPOSTA: Etapa[] = ["ADMISSAO", "CONTRATADO"];
const REPROVADO_POR_PADRAO: { valor: ReprovadoPor; rotulo: string }[] = [
  { valor: "RH", rotulo: "RH" },
  { valor: "GESTOR", rotulo: "Gestor" },
];

// Mover precisa de janela: Reprovado (motivo + quem), Declinou (motivo), Contratado (data de
// início, crachá) e Admissão (data de início; avisa os documentos que faltam).
function precisaJanela(c: { etapa: Etapa; documentosFeitos?: number; documentosTotal?: number }, destino: Etapa) {
  if (SAIDAS.includes(destino) || destino === "ADMISSAO" || destino === "CONTRATADO") return true;
  if (DEPOIS_DA_PROPOSTA.includes(destino) && !DEPOIS_DA_PROPOSTA.includes(c.etapa)) {
    return (c.documentosFeitos ?? 0) < (c.documentosTotal ?? 0);
  }
  return false;
}
const ATIVAS = ["ABERTA", "EM_TRIAGEM", "CONTRATADO", "AGUARDANDO_CONFIRMACAO"];
const CARGOS = ["Auxiliar de limpeza", "Auxiliar de serviços gerais", "Controlador de acesso", "Zelador", "Líder de portaria", "Líder de limpeza", "Supervisor", "Jardineiro", "Folguista"];
const AREAS = ["Limpeza", "Serviços gerais", "Portaria", "Zeladoria", "Supervisão"];
const CORES_CONTATO: Record<StatusContato, string> = {
  AGUARDANDO: "var(--mut)",
  CONTATO_1: "var(--ac)",
  CONTATO_2: "var(--ac)",
  CONTATO_3: "var(--wn)",
  NAO_ATENDEU: "var(--wn)",
  TEM_INTERESSE: "var(--ok)",
  SEM_INTERESSE: "var(--rd)",
  CONTATO_INCORRETO: "var(--rd)",
};

// ---------------------------------------------------------------- apoio
const TemaCtx = createContext<"light" | "dark">("light");
const temaUt = (): "light" | "dark" => (getTema() === "claro" ? "light" : "dark");
const ago = (d: number) => (d <= 0 ? "hoje" : d === 1 ? "há 1 dia" : `há ${d} dias`);
const estrelas = (n: number | null) => "★".repeat(n ?? 0) + "☆".repeat(5 - (n ?? 0));
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dmy = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const kb = (n: number) => (!n ? "—" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const somarDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const rotuloDia = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
function saud() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}
function frase() {
  const n = new Date();
  const doy = Math.floor((n.getTime() - new Date(n.getFullYear(), 0, 0).getTime()) / 864e5);
  const wd = n.getDay();
  return FRASES_DIA_SEMANA[wd] ? FRASES_DIA_SEMANA[wd][Math.floor(doy / 7) % 2] : FRASES[doy % FRASES.length];
}
function linkWhats(digitos: string) {
  const d = digitos.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}`;
}
function rotuloVaga(v: { numero: number; funcao: string; postoNome: string }) {
  return `${v.funcao} · ${v.postoNome}`;
}
function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase() || "U";
}
function tempoMedio(dias: number[]) {
  return dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : null;
}

// Janela lateral (ficha) ou central (formulários), por cima de tudo.
function Camada({ children, aoFechar, tipo = "dr" }: { children: ReactNode; aoFechar: () => void; tipo?: "dr" | "md" | "mdw" | "xl" }) {
  const tema = useContext(TemaCtx);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [aoFechar]);
  return createPortal(
    <div className="ut ov" data-theme={tema} onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className={tipo === "dr" ? "dr" : tipo === "md" ? "dr md" : tipo === "xl" ? "dr md xl" : "dr md wide"} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Cabeca({ titulo, sub, aoFechar }: { titulo: string; sub?: ReactNode; aoFechar: () => void }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
      <div>
        <h1 style={{ fontSize: 20 }}>{titulo}</h1>
        {sub && <span className="mut">{sub}</span>}
      </div>
      <button className="btn" onClick={aoFechar} aria-label="Fechar" style={{ alignSelf: "flex-start" }}>
        ✕
      </button>
    </div>
  );
}

function Estrelas({ valor, aoMudar }: { valor: number | null; aoMudar: (v: number) => void }) {
  return (
    <span className="estrelas" aria-label={`Avaliação ${valor ?? 0} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => aoMudar(n === valor ? 0 : n)} aria-label={`${n} estrela(s)`}>
          {n <= (valor ?? 0) ? "★" : "☆"}
        </button>
      ))}
    </span>
  );
}

// Texto da entrevista online para copiar e mandar ao candidato.
function textoEntrevista(e: ItemAgenda) {
  const [h, m] = e.hora.split(":").map(Number);
  const fim = (h * 60 + m + (e.duracaoMin ?? 30)) % 1440;
  const horaFim = `${String(Math.floor(fim / 60)).padStart(2, "0")}:${String(fim % 60).padStart(2, "0")}`;
  const dia = rotuloDia(e.data);
  return [
    e.candidatoNome ? (e.cargo ? `${e.cargo} | ${e.candidatoNome}` : e.candidatoNome) : e.titulo,
    `${dia.charAt(0).toUpperCase()}${dia.slice(1)} · ${e.hora} – ${horaFim}`,
    "Fuso horário: Horário Padrão de Brasília - São Paulo",
    "Como participar do Google Meet",
    `Link da videochamada: ${e.meetLink ?? ""}`,
  ].join("\n");
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Linhas em branco saem; devolve null se algum e-mail estiver errado.
function convidadosValidos(l: Convidado[]): Convidado[] | null {
  const cheios = l.map((p) => ({ nome: (p.nome ?? "").trim(), email: p.email.trim() })).filter((p) => p.nome || p.email);
  return cheios.every((p) => EMAIL_OK.test(p.email)) ? cheios.map((p) => ({ email: p.email, ...(p.nome ? { nome: p.nome } : {}) })) : null;
}

// Outras pessoas da entrevista online (gestor, outro entrevistador).
function CamposConvidados({ valor, aoMudar }: { valor: Convidado[]; aoMudar: (l: Convidado[]) => void }) {
  const mudar = (i: number, p: Partial<Convidado>) => aoMudar(valor.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <span className="mut" style={{ fontSize: 12, fontWeight: 600 }}>
        Quem mais participa (gestor, outro entrevistador)
      </span>
      {valor.map((p, i) => (
        <div key={i} className="conv">
          <input aria-label={`Nome da pessoa ${i + 1}`} placeholder="Nome" value={p.nome ?? ""} maxLength={120} onChange={(e) => mudar(i, { nome: e.target.value })} />
          <input aria-label={`E-mail da pessoa ${i + 1}`} type="email" placeholder="E-mail" value={p.email} maxLength={160} onChange={(e) => mudar(i, { email: e.target.value })} />
          <button type="button" className="btn" aria-label={`Tirar a pessoa ${i + 1}`} onClick={() => aoMudar(valor.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      {valor.length < 20 && (
        <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => aoMudar([...valor, { nome: "", email: "" }])}>
          + Adicionar pessoa
        </button>
      )}
    </div>
  );
}

function TextoEntrevista({ e, aoFechar }: { e: ItemAgenda; aoFechar: () => void }) {
  const texto = textoEntrevista(e);
  const campo = useRef<HTMLTextAreaElement>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Texto copiado. É só colar na conversa com o candidato.");
    } catch {
      campo.current?.select();
      setAviso("Não consegui copiar sozinho: o texto está selecionado, use Copiar do aparelho.");
    }
  };
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <Cabeca titulo="Texto para o candidato" aoFechar={aoFechar} />
      <div className="fl">
        <textarea ref={campo} readOnly rows={8} value={texto} aria-label="Texto da entrevista" style={{ lineHeight: 1.5 }} />
        {aviso && <p style={{ margin: 0, color: "var(--ok)", fontWeight: 700 }}>{aviso}</p>}
        <div className="bar">
          <button className="btn p" onClick={copiar}>
            Copiar texto
          </button>
          <button className="btn" onClick={aoFechar}>
            Fechar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// Por que a pessoa já foi reprovada (ou declinou) em outra vaga.
function AvisoReprovado({ nome, lista, conferir = false }: { nome: string; lista: Reprovacao[]; conferir?: boolean }) {
  if (!lista.length) return null;
  return (
    <div className="rep" role="alert">
      <b>
        ⚠️ {nome} {lista[0].etapa === "DECLINOU" ? "já declinou" : "já foi reprovado(a)"}
      </b>
      {conferir && <small>Nome parecido: confira o telefone para ver se é a mesma pessoa.</small>}
      {lista.slice(0, 3).map((r) => (
        <div key={r.id} style={{ marginTop: 6 }}>
          <span style={{ whiteSpace: "pre-wrap", fontWeight: 700 }}>{r.motivo || "Motivo não informado"}</span>
          <small>
            {r.etapaNome}
            {r.porNome ? ` · ${r.porNome}` : ""} · {r.vaga} · {dataHoraBr(r.em)}
          </small>
        </div>
      ))}
    </div>
  );
}

// Data de início do colaborador: é ela que conta a vaga como encerrada.
function DataInicio({ valor, encerrada, aoSalvar }: { valor: string; encerrada: boolean; aoSalvar: (v: string) => void }) {
  const [v, setV] = useState(valor);
  return (
    <div className="panel fl" style={{ margin: "14px 0" }}>
      <label>
        Data de início do colaborador
        <input type="date" value={v} disabled={encerrada} onChange={(e) => setV(e.target.value)} />
      </label>
      {v !== valor && v && (
        <button className="btn p" onClick={() => aoSalvar(v)}>
          Salvar data de início
        </button>
      )}
      {!valor ? (
        <small style={{ color: "var(--rd)", fontWeight: 700 }}>Falta a data de início. Sem ela, a vaga não entra na contagem da semana.</small>
      ) : encerrada ? (
        <small className="mut">O supervisor já confirmou a chegada.</small>
      ) : null}
    </div>
  );
}

// Em que pé a vaga está: quantos candidatos em cada etapa.
function Andamento({ lista, total, aberta, nomeEtapa }: { lista: CandidatoLista[]; total: number; aberta: boolean; nomeEtapa: (e: Etapa) => string }) {
  const etapas = ETAPAS.filter((e) => !SAIDAS.includes(e))
    .map((e) => [e, lista.filter((c) => c.etapa === e).length] as const)
    .filter(([, n]) => n > 0);
  if (etapas.length)
    return (
      <span className="etps">
        {etapas.map(([e, n]) => (
          <span key={e} className={e === "CONTRATADO" ? "ok" : ""}>
            {nomeEtapa(e)} <b>{n}</b>
          </span>
        ))}
      </span>
    );
  if (!aberta) return <span className="mut">—</span>;
  return (
    <>
      <span className="tag w" style={{ marginTop: 0 }}>Sem candidatos</span>
      {total > 0 && <small className="mut" style={{ display: "block", marginTop: 2 }}>{total === 1 ? "1 já saiu ou está sem interesse" : `${total} já saíram ou estão sem interesse`}</small>}
    </>
  );
}

// Status do candidato embaixo do nome. "Sem interesse" sai em destaque.
function StatusCandidato({ valor, rotulo }: { valor: StatusContato; rotulo: string }) {
  if (valor === "SEM_INTERESSE") return <span className="semint uz-manter-cor">Sem interesse</span>;
  return (
    <span className="stc" style={{ color: CORES_CONTATO[valor] }}>
      {rotulo}
    </span>
  );
}

// ---------------------------------------------------------------- Ficha do candidato
// Substituição: nome de quem está saindo, em destaque (12/2026).
function FaixaSubstituicao({ nome, grande = false }: { nome?: string | null; grande?: boolean }) {
  if (!nome) return null;
  return (
    <div
      className="uz-manter-cor"
      style={{
        background: "#f59e0b",
        color: "#111",
        borderRadius: 10,
        padding: grande ? "12px 16px" : "6px 10px",
        margin: grande ? "0 0 14px" : "8px 0 0",
        fontWeight: 800,
        fontSize: grande ? 18 : 13,
        lineHeight: 1.25,
      }}
    >
      <span style={{ fontSize: grande ? 12 : 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.5, display: "block", opacity: 0.8 }}>Substituindo</span>
      {nome}
    </div>
  );
}

function MoverJanela({
  id,
  destino,
  opcoes,
  aoFechar,
  aoMovido,
}: {
  id: string;
  destino: Etapa;
  opcoes: OpcoesRecrutamento;
  aoFechar: () => void;
  aoMovido: (d: CandidatoDetalhe) => void;
}) {
  const [c, setC] = useState<CandidatoDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [quem, setQuem] = useState<ReprovadoPor | "">("");
  const [motivo, setMotivo] = useState("");
  const [inicio, setInicio] = useState("");
  useEffect(() => {
    apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`)
      .then((d) => {
        setC(d);
        setInicio(d.admissao.inicio || "");
      })
      .catch((e) => setErro(e.message));
  }, [id]);
  const nome = opcoes.etapas.find((e) => e.valor === destino)?.rotulo ?? destino;
  const faltam = c && DEPOIS_DA_PROPOSTA.includes(destino) && !DEPOIS_DA_PROPOSTA.includes(c.etapa) ? (c.documentos ?? []).filter((d) => !d.feito) : [];
  const vagaAberta = !!c?.vagaDetalhe && (c.vagaDetalhe.status === "ABERTA" || c.vagaDetalhe.status === "EM_TRIAGEM");
  const pedeData = destino === "ADMISSAO" || (destino === "CONTRATADO" && vagaAberta);
  const pode = !!c && (!SAIDAS.includes(destino) || !!motivo.trim()) && (destino !== "REPROVADO" || !!quem) && (!pedeData || !!inicio);
  const confirmar = async () => {
    if (!c) return;
    setOcupado(true);
    setErro(null);
    try {
      const corpo: Record<string, unknown> = { etapa: destino };
      if (destino === "REPROVADO") corpo.reprovadoPor = quem;
      if (SAIDAS.includes(destino)) corpo.reprovadoMotivo = motivo.trim();
      if (pedeData) corpo.admissaoInicio = inicio;
      aoMovido(await apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`, json("PATCH", corpo)));
    } catch (e: any) {
      setErro(e.message);
      setOcupado(false);
    }
  };
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <Cabeca titulo={`Mover para ${nome}`} sub={c ? `${c.nome}${c.vaga ? ` · ${rotuloVaga(c.vaga)}` : ""}` : undefined} aoFechar={aoFechar} />
      {!c ? (
        <p className={erro ? "erro" : "mut"}>{erro ?? "Carregando..."}</p>
      ) : (
        <div className="fl" style={{ opacity: ocupado ? 0.6 : 1 }}>
          {SAIDAS.includes(destino) && (
            <>
              {destino === "REPROVADO" && <label>
                Quem reprovou? *
                <select value={quem} onChange={(e) => setQuem(e.target.value as ReprovadoPor)}>
                  <option value="">Escolha...</option>
                  {(opcoes.reprovadoPor ?? REPROVADO_POR_PADRAO).map((r) => (
                    <option key={r.valor} value={r.valor}>
                      {r.rotulo}
                    </option>
                  ))}
                </select>
              </label>}
              <label>
                {destino === "DECLINOU" ? "Por que declinou? *" : "Por quê? *"}
                <textarea rows={3} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={destino === "DECLINOU" ? "Ex.: aceitou outra proposta, salário, distância, horário" : "Ex.: não tem a experiência pedida, faltou à entrevista"} />
              </label>
            </>
          )}
          {faltam.length > 0 && (
            <div className="note w">
              <b>Atenção: faltam {faltam.length} documento(s) da Proposta.</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, maxHeight: 150, overflowY: "auto" }}>
                {faltam.map((d) => (
                  <li key={d.chave}>{d.nome}</li>
                ))}
              </ul>
              <div style={{ marginTop: 6, fontSize: 13 }}>Dá para avançar assim mesmo; fica registrado no histórico.</div>
            </div>
          )}
          {destino === "ADMISSAO" && (
            <>
              <label>
                Data de início *
                <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </label>
              <div className="note">Quando essa data chegar, com o candidato em Contratado, a vaga conta como encerrada na semana dela. Se mudar, é só corrigir na ficha.</div>
            </>
          )}
          {destino === "CONTRATADO" && (
            <>
              {pedeData ? (
                <>
                  <label>
                    Data de início *
                    <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
                  </label>
                  <div className="note">
                    A vaga #{c.vagaDetalhe!.numero} fica <b>encerrada</b> no RH. O supervisor recebe o aviso e confirma a chegada na data de início.
                  </div>
                </>
              ) : (
                c.vagaDetalhe && (
                  <div className="note">
                    A vaga #{c.vagaDetalhe.numero} já tem contratado informado{c.vagaDetalhe.contratadoNome ? ` (${c.vagaDetalhe.contratadoNome})` : ""}; ela não muda.
                  </div>
                )
              )}
              <div className={c.fotoUrl ? "note" : "note w"}>
                {c.fotoUrl ? "O pedido de crachá vai para o estoque com a foto." : "Sem foto: o pedido de crachá vai para o estoque sem foto. Dá para enviar a foto depois, na ficha."}
              </div>
            </>
          )}
          {erro && <p className="erro">{erro}</p>}
          <div className="bar">
            <button className="btn" onClick={aoFechar}>
              Cancelar
            </button>
            <button className="btn p" disabled={!pode || ocupado} onClick={confirmar}>
              {faltam.length ? "Avançar mesmo assim" : `Mover para ${nome}`}
            </button>
          </div>
        </div>
      )}
    </Camada>
  );
}

// Foto do colaborador (vai para o pedido de crachá do estoque).
function FotoColaborador({ c, aoMudar }: { c: CandidatoDetalhe; aoMudar: (d: CandidatoDetalhe) => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const enviar = async (arquivo: File) => {
    setOcupado(true);
    setErro(null);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      aoMudar(await apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${c.id}/foto`, { method: "POST", body: fd }));
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  };
  const remover = async () => {
    setOcupado(true);
    setErro(null);
    try {
      aoMudar(await apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${c.id}/foto`, { method: "DELETE" }));
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <div className="panel" style={{ margin: "14px 0", opacity: ocupado ? 0.6 : 1 }}>
      <h2>Foto do colaborador (crachá)</h2>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        {c.fotoUrl ? (
          <a href={c.fotoUrl} target="_blank" rel="noreferrer">
            <img src={c.fotoUrl} alt={`Foto de ${c.nome}`} className="uz-manter-cor" style={{ width: 84, height: 84, objectFit: "cover", borderRadius: 10, border: "1px solid var(--ln)" }} />
          </a>
        ) : (
          <div style={{ width: 84, height: 84, borderRadius: 10, border: "1px dashed var(--ln)", display: "grid", placeItems: "center", fontSize: 12 }} className="mut">
            sem foto
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <input ref={entrada} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => e.target.files?.[0] && enviar(e.target.files[0])} />
          <button className="btn" disabled={ocupado} onClick={() => entrada.current?.click()}>
            {c.fotoUrl ? "Trocar foto" : "Enviar foto"}
          </button>
          {c.fotoUrl && (
            <button className="lnk" style={{ color: "var(--rd)", fontSize: 13 }} disabled={ocupado} onClick={remover}>
              Remover foto
            </button>
          )}
        </div>
      </div>
      <small className="mut">Selfie com fundo branco ou neutro. Quando o candidato vai para Contratado, a foto segue para o estoque fazer o crachá.</small>
      {c.cracha && (
        <div style={{ marginTop: 8, fontSize: 13 }}>
          Crachá: <b style={{ color: c.cracha.status === "FEITO" ? "var(--ok)" : "var(--wn)" }}>{c.cracha.status === "FEITO" ? `feito${c.cracha.feitoPorNome ? ` por ${c.cracha.feitoPorNome}` : ""}` : "pedido ao estoque (pendente)"}</b>
          {!c.cracha.temFoto && c.cracha.status === "PENDENTE" ? " · ainda sem foto" : ""}
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}

function Ficha({
  id,
  opcoes,
  equipe,
  aoFechar,
  aoMudar,
}: {
  id: string;
  opcoes: OpcoesRecrutamento;
  equipe: Equipe | null;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const navigate = useNavigate();
  const [c, setC] = useState<CandidatoDetalhe | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [obs, setObs] = useState("");
  const [editando, setEditando] = useState(false);
  const [dados, setDados] = useState({ nome: "", telefone: "", email: "", origem: "" });
  const [msg, setMsg] = useState(false);
  const [agendar, setAgendar] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [contratado, setContratado] = useState<{ previsao: string; enviado: boolean } | null>(null);
  const [moverPara, setMoverPara] = useState<Etapa | null>(null);

  const aplicar = (d: CandidatoDetalhe) => {
    setC(d);
    setDados({ nome: d.nome, telefone: d.telefoneDigitos, email: d.email ?? "", origem: d.origem ?? "" });
  };
  const carregar = useCallback(() => {
    apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`)
      .then(aplicar)
      .catch((e) => setErro(e.message));
  }, [id]);
  useEffect(carregar, [carregar]);

  const alterar = async (corpo: Record<string, unknown>) => {
    setErro(null);
    setOcupado(true);
    try {
      aplicar(await apiRecrutamento<CandidatoDetalhe>(`/candidaturas/${id}`, json("PATCH", corpo)));
      aoMudar();
      return true;
    } catch (e: any) {
      setErro(e.message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const informarContratado = async () => {
    if (!c?.vagaDetalhe || !contratado) return;
    setOcupado(true);
    setErro(null);
    try {
      await apiRh(`/vagas/${c.vagaDetalhe.id}/contratado`, json("POST", { contratadoNome: c.nome, contratadoTelefone: c.telefone || undefined, previsaoInicio: contratado.previsao }));
      setContratado({ ...contratado, enviado: true });
      carregar();
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async () => {
    setOcupado(true);
    try {
      await apiRecrutamento(`/candidaturas/${id}`, { method: "DELETE" });
      aoMudar();
      aoFechar();
    } catch (e: any) {
      setErro(e.message);
      setOcupado(false);
    }
  };

  if (!c)
    return (
      <Camada aoFechar={aoFechar}>
        <Cabeca titulo="Candidato" aoFechar={aoFechar} />
        <p className={erro ? "erro" : "mut"}>{erro ?? "Carregando..."}</p>
      </Camada>
    );

  const whats = linkWhats(c.telefoneDigitos);
  const posProposta = ETAPAS.indexOf(c.etapa) >= 3 && !SAIDAS.includes(c.etapa);
  const feitos = c.checklist.filter((i) => i.feito).length;
  const documentos = c.documentos ?? [];
  const docsFeitos = documentos.filter((d) => d.feito).length;
  const mostraDocs = documentos.length > 0 && (c.etapa === "PROPOSTA" || c.etapa === "ADMISSAO" || c.etapa === "CONTRATADO");
  const meuTelefoneDig = (equipe?.membros.find((m) => m.id === meuId())?.telefone ?? "").replace(/\D/g, "");
  const meuTelefone = meuTelefoneDig.length === 11 ? `(${meuTelefoneDig.slice(0, 2)}) ${meuTelefoneDig.slice(2, 7)}-${meuTelefoneDig.slice(7)}` : meuTelefoneDig || null;
  const pedirMover = (destino: Etapa) => {
    if (destino === c.etapa) return;
    if (precisaJanela({ etapa: c.etapa, documentosFeitos: docsFeitos, documentosTotal: documentos.length }, destino)) setMoverPara(destino);
    else alterar({ etapa: destino });
  };

  return (
    <Camada aoFechar={aoFechar}>
      <div style={{ opacity: ocupado ? 0.6 : 1 }}>
        <Cabeca titulo={c.nome} aoFechar={aoFechar} />
        <p className="mut" style={{ margin: "4px 0 14px" }}>
          {c.vaga ? rotuloVaga(c.vaga) : "—"} · via {c.origem || "origem não informada"}
        </p>
        <FaixaSubstituicao nome={c.vagaDetalhe?.colaboradorAtualNome ?? c.vaga?.colaboradorAtualNome} />
        {c.statusContato === "SEM_INTERESSE" && (
          <div className="semint grande uz-manter-cor">
            Sem interesse
            <small>Está no Banco de talentos</small>
          </div>
        )}
        <AvisoReprovado nome={c.nome} lista={c.reprovacoesAnteriores ?? []} />
        <span className="pill">{opcoes.etapas.find((e) => e.valor === c.etapa)?.rotulo ?? c.etapa}</span> <Estrelas valor={c.avaliacao} aoMudar={(v) => alterar({ avaliacao: v })} />

        {editando ? (
          <div className="fl" style={{ margin: "14px 0" }}>
            <label>
              Nome
              <input value={dados.nome} maxLength={120} onChange={(e) => setDados({ ...dados, nome: e.target.value })} />
            </label>
            <label>
              Telefone
              <input value={dados.telefone} maxLength={30} onChange={(e) => setDados({ ...dados, telefone: e.target.value })} />
            </label>
            <label>
              E-mail
              <input value={dados.email} maxLength={120} onChange={(e) => setDados({ ...dados, email: e.target.value })} />
            </label>
            <label>
              Origem
              <select value={dados.origem} onChange={(e) => setDados({ ...dados, origem: e.target.value })}>
                <option value="">—</option>
                {(dados.origem && !opcoes.origens.includes(dados.origem) ? [dados.origem, ...opcoes.origens] : opcoes.origens).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <div className="bar">
              <button className="btn p" onClick={async () => (await alterar(dados)) && setEditando(false)}>
                Salvar dados
              </button>
              <button className="btn" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <p>
            {c.email || "—"}
            <br />
            {whats ? (
              <a href={whats} target="_blank" rel="noreferrer" title="Abrir no WhatsApp" style={{ color: "var(--ok)", fontWeight: 700 }}>
                {c.telefone} · WhatsApp
              </a>
            ) : (
              c.telefone || "—"
            )}
            <br />
            {whats && (
              <small className="mut" style={{ display: "block", margin: "2px 0 6px" }}>
                Abre no WhatsApp conectado neste aparelho{meuTelefone ? ` (o seu: ${meuTelefone})` : ""}.
              </small>
            )}
            <button className="lnk" style={{ display: "inline", color: "var(--ac)", fontSize: 13 }} onClick={() => setEditando(true)}>
              Editar dados
            </button>
          </p>
        )}

        {SAIDAS.includes(c.etapa) && (
          <div className="note w" style={{ margin: "12px 0 0" }}>
            <b>{c.etapa === "DECLINOU" ? "Declinou" : `Reprovado${c.reprovadoPorNome ? ` · ${c.reprovadoPorNome}` : ""}`}</b>
            {c.reprovadoMotivo ? <div style={{ whiteSpace: "pre-wrap" }}>{c.reprovadoMotivo}</div> : null}
          </div>
        )}

        {(c.etapa === "ADMISSAO" || c.etapa === "CONTRATADO") && (
          <DataInicio
            key={c.admissao.inicio}
            valor={c.admissao.inicio}
            encerrada={c.etapa === "CONTRATADO" && c.vagaDetalhe?.status === "CONCLUIDA"}
            aoSalvar={(v) => alterar({ admissaoInicio: v })}
          />
        )}

        {(c.etapa === "PROPOSTA" || c.etapa === "ADMISSAO" || c.etapa === "CONTRATADO") && (
          <VtFicha
            id={c.id}
            versao={`${c.etapa}|${c.admissao.inicio}|${c.eventos.filter((e) => e.tipo === "MENSAGEM").length}`}
            aoMudar={() => {
              carregar();
              aoMudar();
            }}
          />
        )}

        {mostraDocs && (
          <div className="panel" style={{ margin: "14px 0" }}>
            <h2>
              Documentos da proposta · {docsFeitos}/{documentos.length}
            </h2>
            {docsFeitos < documentos.length && (
              <small style={{ color: "var(--wn)", display: "block", marginBottom: 4 }}>Faltam {documentos.length - docsFeitos}. Ao avançar sem eles, o sistema avisa.</small>
            )}
            {documentos.map((d) => (
              <label key={d.chave} style={{ display: "flex", gap: 8, alignItems: "center", margin: "5px 0", fontSize: 14, cursor: "pointer" }}>
                <input type="checkbox" style={{ width: "auto" }} checked={d.feito} onChange={(e) => alterar({ checklist: { item: d.chave, feito: e.target.checked } })} />
                {d.nome}
              </label>
            ))}
          </div>
        )}

        {posProposta && <FotoColaborador c={c} aoMudar={(d) => { aplicar(d); aoMudar(); }} />}

        {(c.etapa === "ADMISSAO" || c.etapa === "CONTRATADO") && (
          <div className="panel" style={{ margin: "14px 0" }}>
            <h2>Processo de admissão · {feitos}/{c.checklist.length}</h2>
            {c.checklist.map((i) => (
              <label key={i.chave} style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0", fontSize: 14, cursor: "pointer" }}>
                <input type="checkbox" style={{ width: "auto" }} checked={i.feito} onChange={(e) => alterar({ checklist: { item: i.chave, feito: e.target.checked } })} />
                {i.nome}
              </label>
            ))}
          </div>
        )}

        <button className="btn p" style={{ width: "100%", margin: "6px 0 8px" }} onClick={() => setMsg(true)}>
          {posProposta ? "Enviar admissão ao DP" : "Mensagem padrão por e-mail"}
        </button>
        <button className="btn" style={{ width: "100%", margin: "0 0 14px" }} onClick={() => setAgendar(true)}>
          Agendar compromisso
        </button>

        <div className="fl">
          <label>
            Mover para etapa
            <select value={c.etapa} onChange={(e) => pedirMover(e.target.value as Etapa)}>
              {opcoes.etapas.map((e) => (
                <option key={e.valor} value={e.valor}>
                  {e.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status de contato
            <select value={c.statusContato} onChange={(e) => alterar({ statusContato: e.target.value })} style={{ fontWeight: 700, color: CORES_CONTATO[c.statusContato] }}>
              {opcoes.statusContato.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label>
            Registrar observação
            <textarea rows={3} value={obs} maxLength={2000} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: conversa com o candidato, pretensão salarial, feedback do gestor" />
          </label>
          <button className="btn p" disabled={!obs.trim()} onClick={async () => (await alterar({ observacao: obs })) && setObs("")}>
            Salvar observação
          </button>
        </div>

        {c.etapa === "CONTRATADO" && c.vagaDetalhe && (
          <div className="panel" style={{ margin: "16px 0 0" }}>
            <h2>Vaga #{c.vagaDetalhe.numero} na Gestão de vagas</h2>
            {c.vagaDetalhe.status === "EM_TRIAGEM" || c.vagaDetalhe.status === "ABERTA" ? (
              contratado?.enviado ? (
                <p style={{ color: "var(--ok)", margin: 0 }}>Contratado informado na vaga. O supervisor foi avisado.</p>
              ) : contratado ? (
                <div className="fl">
                  <label>
                    Previsão de início
                    <input type="date" value={contratado.previsao} min={hojeBrasilia()} onChange={(e) => setContratado({ ...contratado, previsao: e.target.value })} />
                  </label>
                  <button className="btn p" disabled={!contratado.previsao} onClick={informarContratado}>
                    Informar e avisar o supervisor
                  </button>
                </div>
              ) : (
                <>
                  <p className="mut" style={{ margin: "0 0 8px" }}>
                    Informe na vaga que {c.nome} foi contratado(a). O supervisor recebe o aviso.
                  </p>
                  <button className="btn p" onClick={() => setContratado({ previsao: c.admissao.inicio || "", enviado: false })}>
                    Informar contratado na vaga
                  </button>
                </>
              )
            ) : (
              <p className="mut" style={{ margin: 0 }}>
                {c.vagaDetalhe.contratadoNome
                  ? `Contratado informado: ${c.vagaDetalhe.contratadoNome}${c.vagaDetalhe.previsaoInicio ? ` (início ${dmy(c.vagaDetalhe.previsaoInicio)})` : ""}.`
                  : "A vaga não está em triagem."}
              </p>
            )}
            <button className="lnk" style={{ color: "var(--ac)", marginTop: 8 }} onClick={() => navigate(`/rh/vagas?id=${c.vagaDetalhe!.id}`)}>
              Abrir na Gestão de vagas
            </button>
          </div>
        )}

        {erro && <p className="erro">{erro}</p>}
        {c.outrasCandidaturas.length > 0 && (
          <p className="mut" style={{ fontSize: 12, margin: "14px 0 0" }}>
            Também está em: {c.outrasCandidaturas.map((o) => o.vaga).join(" · ")}
          </p>
        )}

        <h2 style={{ fontSize: 15, margin: "20px 0 4px" }}>Histórico</h2>
        <div className="tl">
          {c.eventos.map((e) => (
            <div key={e.id}>
              <span style={{ whiteSpace: "pre-wrap" }}>{e.texto}</span>
              <small>
                {dataHoraBr(e.criadoEm)}
                {e.usuarioNome ? ` · ${e.usuarioNome}` : ""}
              </small>
            </div>
          ))}
        </div>

        {confirmarExcluir ? (
            <div className="note w" style={{ marginTop: 14 }}>
              Excluir {c.nome} desta vaga? O histórico desta candidatura é apagado e não dá para desfazer. A pessoa continua no banco de talentos.
              <div className="bar" style={{ marginTop: 8 }}>
                <button className="btn" onClick={() => setConfirmarExcluir(false)}>
                  Não
                </button>
                <button className="btn p" onClick={excluir}>
                  Sim, excluir
                </button>
              </div>
            </div>
          ) : (
            <button className="lnk" style={{ color: "var(--rd)", marginTop: 14 }} onClick={() => setConfirmarExcluir(true)}>
              Excluir candidato desta vaga
            </button>
          )}
      </div>

      {msg && (
        <MensagemJanela
          c={c}
          inicial={posProposta ? "NOVA_ADMISSAO" : "DOCUMENTOS_PENDENTES"}
          aoFechar={() => setMsg(false)}
          aoMudar={() => {
            carregar();
            aoMudar();
          }}
        />
      )}
      {moverPara && (
        <MoverJanela
          id={c.id}
          destino={moverPara}
          opcoes={opcoes}
          aoFechar={() => setMoverPara(null)}
          aoMovido={(d) => {
            setMoverPara(null);
            aplicar(d);
            aoMudar();
          }}
        />
      )}
      {agendar && (
        <AgendaForm
          tipo="COMPROMISSO"
          equipe={equipe}
          inicial={{ titulo: c.vaga ? `${c.vaga.funcao} | ${c.nome}` : `Entrevista · ${c.nome}`, candidaturaId: c.id }}
          aoFechar={() => setAgendar(false)}
          aoSalvar={() => {
            setAgendar(false);
            carregar();
            aoMudar();
          }}
        />
      )}
    </Camada>
  );
}

// ---------------------------------------------------------------- Mensagem padrão
const MODELOS_ORDEM = ["NOVA_ADMISSAO", "DOCUMENTOS_PENDENTES", "CANCELAMENTO_ADMISSAO"];
const NOME_MODELO: Record<string, string> = {
  NOVA_ADMISSAO: "Nova admissão (para o DP)",
  DOCUMENTOS_PENDENTES: "Documentos pendentes (para o candidato)",
  CANCELAMENTO_ADMISSAO: "Cancelamento de admissão (para o DP)",
};

function MensagemJanela({ c, inicial, aoFechar, aoMudar }: { c: CandidatoDetalhe; inicial: string; aoFechar: () => void; aoMudar: () => void }) {
  const [chave, setChave] = useState(inicial);
  const [m, setM] = useState<MensagemPronta | null>(null);
  const [ad, setAd] = useState(c.admissao);
  const [para, setPara] = useState("");
  const [assunto, setAssunto] = useState("");
  const [corpo, setCorpo] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const montar = useCallback(async () => {
    try {
      const r = await apiRecrutamento<MensagemPronta>(`/candidaturas/${c.id}/mensagem`, json("POST", { chave, previa: true }));
      setM(r);
      setAd(r.admissao);
      setPara(r.para);
      setAssunto(r.assunto);
      setCorpo(r.corpo);
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    }
  }, [c.id, chave]);
  useEffect(() => {
    montar();
  }, [montar]);

  const salvarAd = async (campo: "admissaoInicio" | "admissaoSalario" | "admissaoEscala", valor: string) => {
    try {
      await apiRecrutamento(`/candidaturas/${c.id}`, json("PATCH", { [campo]: valor }));
      aoMudar();
      montar();
    } catch (e: any) {
      setErro(e.message);
    }
  };

  const registrar = async () => {
    try {
      await apiRecrutamento(`/candidaturas/${c.id}/mensagem`, json("POST", { chave }));
      aoMudar();
      return true;
    } catch (e: any) {
      setErro(e.message);
      return false;
    }
  };

  const enviar = async () => {
    if (!(await registrar())) return;
    const u = `mailto:${para.trim()}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo.replace(/\n/g, "\r\n"))}`;
    window.open(u, "_blank");
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`${assunto}\n\n${corpo}`);
      setCopiado(true);
      registrar();
    } catch {
      setCopiado(false);
    }
  };

  const falta = m?.faltando ?? [];
  const pend = c.checklist.filter((i) => !i.feito).length;
  return (
    <Camada aoFechar={aoFechar} tipo="mdw">
      <Cabeca titulo={`Mensagem padrão · ${c.nome}`} aoFechar={aoFechar} />
      <div className="fl">
        <label>
          Modelo
          <select value={chave} onChange={(e) => setChave(e.target.value)}>
            {MODELOS_ORDEM.map((k) => (
              <option key={k} value={k}>
                {NOME_MODELO[k]}
              </option>
            ))}
          </select>
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
          <label>
            Data de início
            <input type="date" value={ad.inicio} onChange={(e) => setAd({ ...ad, inicio: e.target.value })} onBlur={(e) => e.target.value !== c.admissao.inicio && salvarAd("admissaoInicio", e.target.value)} />
          </label>
          <label>
            Salário
            <input value={ad.salario} placeholder="R$ 0,00" maxLength={40} onChange={(e) => setAd({ ...ad, salario: e.target.value })} onBlur={(e) => salvarAd("admissaoSalario", e.target.value)} />
          </label>
          <label>
            Escala
            <input value={ad.escala} placeholder="Ex.: 12x36" maxLength={80} onChange={(e) => setAd({ ...ad, escala: e.target.value })} onBlur={(e) => salvarAd("admissaoEscala", e.target.value)} />
          </label>
        </div>
        {falta.length > 0 && <div className="note w">Falta preencher: {falta.join(", ")}.</div>}
        {chave === "NOVA_ADMISSAO" && pend > 0 && <div className="note w">Atenção: {pend} item(ns) do checklist de admissão ainda pendente(s). Eles seguem listados na mensagem.</div>}
        {m?.avisos
          .filter((a) => !a.includes("checklist"))
          .map((a) => (
            <div key={a} className="note w">
              {a}
            </div>
          ))}
        <label>
          Para
          <input value={para} onChange={(e) => setPara(e.target.value)} />
        </label>
        <label>
          Assunto
          <input value={assunto} onChange={(e) => setAssunto(e.target.value)} />
        </label>
        <label>
          Mensagem
          <textarea rows={14} value={corpo} onChange={(e) => setCorpo(e.target.value)} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={falta.length > 0 || !m} onClick={enviar}>
            Abrir no meu e-mail
          </button>
          <button className="btn" disabled={!m} onClick={copiar}>
            {copiado ? "Copiado ✓" : "Copiar mensagem"}
          </button>
        </div>
        <small className="mut">Ao trocar o modelo ou os dados, o texto é preenchido de novo. Para mudar o texto padrão de todos, use “Modelos de e-mail” no menu.</small>
      </div>
    </Camada>
  );
}

// ---------------------------------------------------------------- Novo candidato
function NovoCandidato({
  vagas,
  opcoes,
  vagaInicial,
  pessoaInicial = null,
  aoFechar,
  aoCriar,
}: {
  vagas: VagaRecrutamento[];
  opcoes: OpcoesRecrutamento;
  vagaInicial: string;
  pessoaInicial?: PessoaBusca | null;
  aoFechar: () => void;
  aoCriar: (id: string) => void;
}) {
  const [f, setF] = useState({ nome: "", email: "", telefone: "", vagaId: vagaInicial || vagas[0]?.id || "", origem: opcoes.origens[0] ?? "", observacao: "" });
  const [avaliacao, setAvaliacao] = useState(3);
  const [pessoa, setPessoa] = useState<PessoaBusca | null>(pessoaInicial);
  const [sugestoes, setSugestoes] = useState<PessoaBusca[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    // Procura pelo telefone e pelo e-mail também, para achar quem já foi
    // reprovado mesmo com o nome escrito de outro jeito.
    const buscas = [
      f.telefone.replace(/\D/g, "").length >= 8 ? f.telefone.replace(/\D/g, "") : "",
      EMAIL_OK.test(f.email.trim()) ? f.email.trim() : "",
      f.nome.trim().length >= 3 ? f.nome.trim() : "",
    ].filter(Boolean);
    if (pessoa || !buscas.length) {
      setSugestoes([]);
      return;
    }
    let vale = true;
    const t = window.setTimeout(() => {
      Promise.all(buscas.map((b) => apiRecrutamento<PessoaBusca[]>(`/pessoas?busca=${encodeURIComponent(b)}`).catch(() => [] as PessoaBusca[]))).then((r) => {
        if (vale) setSugestoes([...new Map(r.flat().map((p) => [p.id, p])).values()]);
      });
    }, 350);
    return () => {
      vale = false;
      window.clearTimeout(t);
    };
  }, [f.nome, f.telefone, f.email, pessoa]);
  const mesmoContato = (p: PessoaBusca) => {
    const d = f.telefone.replace(/\D/g, "");
    return (d.length >= 10 && p.telefone.replace(/\D/g, "") === d) || (!!p.email && p.email.toLowerCase() === f.email.trim().toLowerCase());
  };
  const reprovados = pessoa
    ? []
    : sugestoes
        .filter((p) => p.reprovacoes?.length)
        .sort((a, b) => Number(mesmoContato(b)) - Number(mesmoContato(a)))
        .slice(0, 3);

  const salvar = async () => {
    if (!f.vagaId) return setErro("Escolha a vaga.");
    if (!pessoa && !f.nome.trim()) return setErro("Informe o nome.");
    setSalvando(true);
    setErro(null);
    try {
      const corpo: Record<string, unknown> = { vagaId: f.vagaId, avaliacao, observacao: f.observacao || undefined };
      if (pessoa) corpo.pessoaId = pessoa.id;
      else Object.assign(corpo, { nome: f.nome, email: f.email || undefined, telefone: f.telefone || undefined, origem: f.origem || undefined });
      const r = await apiRecrutamento<CandidatoDetalhe>("/candidaturas", json("POST", corpo));
      aoCriar(r.id);
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };

  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <h1 style={{ fontSize: 20, marginBottom: 14 }}>Novo candidato</h1>
      <div className="fl">
        {pessoa ? (
          <div className="note">
            Do banco de talentos: <b>{pessoa.nome}</b> · {pessoa.telefone || pessoa.email}{" "}
            <button className="lnk" style={{ display: "inline", color: "var(--ac)" }} onClick={() => setPessoa(null)}>
              trocar
            </button>
          </div>
        ) : (
          <>
            <label>
              Nome
              <input value={f.nome} maxLength={120} onChange={(e) => setF({ ...f, nome: e.target.value })} autoFocus />
            </label>
            {sugestoes.length > 0 && (
              <div className="note">
                Já cadastrado(a)? {sugestoes.slice(0, 5).map((p) => (
                  <button key={p.id} className="btn" style={{ margin: "4px 4px 0 0", padding: "4px 8px", fontSize: 12 }} onClick={() => setPessoa(p)}>
                    {p.reprovacoes?.length ? "⚠️ " : ""}
                    {p.nome} · {p.telefone || p.email}
                  </button>
                ))}
              </div>
            )}
            <label>
              E-mail
              <input value={f.email} maxLength={120} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </label>
            <label>
              Telefone
              <input value={f.telefone} maxLength={30} onChange={(e) => setF({ ...f, telefone: e.target.value })} />
            </label>
          </>
        )}
        {pessoa ? (
          <AvisoReprovado nome={pessoa.nome} lista={pessoa.reprovacoes ?? []} />
        ) : (
          reprovados.map((p) => <AvisoReprovado key={p.id} nome={p.nome} lista={p.reprovacoes ?? []} conferir={!mesmoContato(p)} />)
        )}
        <label>
          Vaga
          <select value={f.vagaId} onChange={(e) => setF({ ...f, vagaId: e.target.value })}>
            {vagas.map((v) => (
              <option key={v.id} value={v.id}>
                {rotuloVaga(v)}
              </option>
            ))}
          </select>
        </label>
        {!pessoa && (
          <label>
            Origem
            <select value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}>
              {opcoes.origens.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Avaliação
          <Estrelas valor={avaliacao} aoMudar={(v) => setAvaliacao(v || 1)} />
        </label>
        <label>
          Observação (opcional)
          <textarea rows={2} value={f.observacao} maxLength={2000} onChange={(e) => setF({ ...f, observacao: e.target.value })} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={salvando} onClick={salvar}>
            Adicionar ao funil
          </button>
          <button className="btn" onClick={aoFechar}>
            Cancelar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// ---------------------------------------------------------------- Nova vaga (aberta pelo RH)
function NovaVaga({ equipe, responsavel, aoFechar, aoCriar }: { equipe: Equipe | null; responsavel: string; aoFechar: () => void; aoCriar: () => void }) {
  const [postos, setPostos] = useState<{ id: string; nome: string }[]>([]);
  const [f, setF] = useState({ cargo: "", tomador: "", area: "", gestor: "", local: "", escala: "", horario: "", posicoes: "1", link: "", responsavelId: responsavel || equipe?.membros[0]?.id || "" });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    apiRecrutamento<{ id: string; nome: string }[]>("/postos")
      .then(setPostos)
      .catch(() => undefined);
  }, []);
  const salvar = async () => {
    if (!f.cargo.trim()) return setErro("Informe o cargo.");
    if (!f.tomador.trim()) return setErro("Informe o condomínio (tomador).");
    setSalvando(true);
    setErro(null);
    const posto = postos.find((p) => semAcento(p.nome) === semAcento(f.tomador.trim()));
    try {
      await apiRecrutamento(
        "/vagas",
        json("POST", {
          cargo: f.cargo,
          postoId: posto?.id,
          tomador: posto ? undefined : f.tomador,
          area: f.area || undefined,
          gestor: f.gestor || undefined,
          local: f.local || undefined,
          escala: f.escala || undefined,
          horario: f.horario || undefined,
          posicoes: Math.max(1, parseInt(f.posicoes, 10) || 1),
          link: f.link.trim() || undefined,
          responsavelId: f.responsavelId || undefined,
        }),
      );
      aoCriar();
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };
  const campo = (k: keyof typeof f, rotulo: string, extra: Record<string, unknown> = {}) => (
    <label>
      {rotulo}
      <input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </label>
  );
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <h1 style={{ fontSize: 20, marginBottom: 14 }}>Nova vaga</h1>
      <div className="fl">
        {campo("cargo", "Cargo", { list: "ut-cargos", placeholder: "Escolha ou digite", maxLength: 80, autoFocus: true })}
        <datalist id="ut-cargos">
          {CARGOS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {campo("tomador", "Tomador (condomínio)", { list: "ut-postos", placeholder: "Ex.: Cond. Residencial Vista Verde", maxLength: 160 })}
        <datalist id="ut-postos">
          {postos.map((p) => (
            <option key={p.id} value={p.nome} />
          ))}
        </datalist>
        {campo("area", "Área", { list: "ut-areas", maxLength: 60 })}
        <datalist id="ut-areas">
          {AREAS.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
        {campo("gestor", "Gestor", { maxLength: 120 })}
        {campo("local", "Local", { maxLength: 120 })}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 90px", gap: 10 }}>
          {campo("escala", "Escala", { maxLength: 80, placeholder: "Ex.: 12x36" })}
          {campo("horario", "Horário", { maxLength: 60, placeholder: "Ex.: 7h às 19h" })}
          {campo("posicoes", "Posições", { type: "number", min: 1, max: 999 })}
        </div>
        {campo("link", "Link de arquivo ou documento (opcional)", { type: "url", inputMode: "url", maxLength: 1000, placeholder: "Cole aqui o link, ex.: do Google Drive" })}
        <label>
          Colaborador responsável
          <select value={f.responsavelId} onChange={(e) => setF({ ...f, responsavelId: e.target.value })}>
            <option value="">—</option>
            {equipe?.membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <small className="mut">A vaga aberta pelo RH já nasce Aberta (sem a aprovação do Administrador Master, que é para as vagas dos supervisores) e aparece também na Gestão de vagas.</small>
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={salvando} onClick={salvar}>
            Abrir vaga
          </button>
          <button className="btn" onClick={aoFechar}>
            Cancelar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// ---------------------------------------------------------------- Agenda / evento (formulário)
function AgendaForm({
  tipo,
  equipe,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  tipo: "COMPROMISSO" | "EVENTO";
  equipe: Equipe | null;
  inicial?: { titulo?: string; data?: string; candidaturaId?: string; responsavelId?: string; categoria?: CategoriaEvento };
  aoFechar: () => void;
  aoSalvar: (data: string) => void;
}) {
  const [f, setF] = useState({
    titulo: inicial?.titulo ?? "",
    data: inicial?.data ?? hojeBrasilia(),
    hora: "",
    local: "",
    categoria: inicial?.categoria ?? ("ANIVERSARIANTES" as CategoriaEvento),
    responsavelId: inicial?.responsavelId ?? (equipe?.membros.some((m) => m.id === meuId()) ? meuId() : ""),
    // Google Meet (12/2026): entrevista de candidato já vem como online.
    online: tipo === "COMPROMISSO" && !!inicial?.candidaturaId,
    duracaoMin: 30,
  });
  const [convidados, setConvidados] = useState<Convidado[]>([]);
  const [pronto, setPronto] = useState<ItemAgenda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!f.titulo.trim()) return setErro(tipo === "EVENTO" ? "Informe o nome do evento." : "Informe o que é.");
    if (f.online && !f.responsavelId) return setErro("Escolha o colaborador que vai conduzir: a reunião do Meet é criada na conta Google dele.");
    if (!f.data) return setErro("Informe a data.");
    const hora = f.hora || (tipo === "EVENTO" ? "09:00" : "");
    if (!hora) return setErro("Informe a hora.");
    const pessoas = tipo === "COMPROMISSO" && f.online ? convidadosValidos(convidados) : [];
    if (!pessoas) return setErro("Confira o e-mail das outras pessoas da entrevista.");
    setSalvando(true);
    setErro(null);
    try {
      const item = await apiRecrutamento<ItemAgenda>(
        "/agenda",
        json("POST", {
          tipo,
          titulo: f.titulo,
          data: f.data,
          hora,
          local: f.local || undefined,
          categoria: tipo === "EVENTO" ? f.categoria : undefined,
          responsavelId: f.responsavelId || undefined,
          candidaturaId: inicial?.candidaturaId,
          ...(tipo === "COMPROMISSO" ? { online: f.online, duracaoMin: f.duracaoMin, ...(pessoas.length ? { convidados: pessoas } : {}) } : {}),
        }),
      );
      // Entrevista online com link: já mostra o texto pronto para copiar.
      if (item.meetLink) setPronto(item);
      else aoSalvar(f.data);
    } catch (e: any) {
      setErro(e.message);
      setSalvando(false);
    }
  };
  if (pronto) return <TextoEntrevista e={pronto} aoFechar={() => aoSalvar(f.data)} />;
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <h1 style={{ fontSize: 20, marginBottom: 14 }}>{tipo === "EVENTO" ? "Novo evento de RH" : "Novo compromisso"}</h1>
      <div className="fl">
        <label>
          {tipo === "EVENTO" ? "Nome do evento" : "O que é"}
          <input
            value={f.titulo}
            maxLength={160}
            autoFocus
            placeholder={tipo === "EVENTO" ? "Ex.: Aniversariantes de dezembro" : "Ex.: Entrevista com Ana Beatriz"}
            onChange={(e) => setF({ ...f, titulo: e.target.value })}
          />
        </label>
        {tipo === "EVENTO" && (
          <label>
            Tipo
            <select value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as CategoriaEvento })}>
              {CATEGORIAS.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Data
          <input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />
        </label>
        <label>
          Hora
          <input type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} />
        </label>
        {tipo === "EVENTO" && (
          <label>
            Local
            <input value={f.local} maxLength={120} onChange={(e) => setF({ ...f, local: e.target.value })} />
          </label>
        )}
        <label>
          {tipo === "EVENTO" ? "Colaborador responsável" : "Colaborador"}
          <select value={f.responsavelId} onChange={(e) => setF({ ...f, responsavelId: e.target.value })}>
            <option value="">{tipo === "EVENTO" ? "— (avisa toda a equipe)" : "— (avisa toda a equipe)"}</option>
            {equipe?.membros.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        {tipo === "COMPROMISSO" && (
          <>
            <label>
              Duração
              <select value={f.duracaoMin} onChange={(e) => setF({ ...f, duracaoMin: Number(e.target.value) })}>
                <option value={30}>30 minutos</option>
                <option value={45}>45 minutos</option>
                <option value={60}>1 hora</option>
              </select>
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center", flexDirection: "row" }}>
              <input type="checkbox" checked={f.online} onChange={(e) => setF({ ...f, online: e.target.checked })} style={{ width: "auto" }} />
              🎥 Entrevista online (gera o link do Google Meet)
            </label>
            {f.online && <CamposConvidados valor={convidados} aoMudar={setConvidados} />}
            {f.online && (
              <small className="mut">
                A reunião é criada na agenda Google de quem vai conduzir. Ao salvar, aparece o texto pronto para mandar ao candidato. O convite por e-mail só sai quando você clicar em “Enviar convite”.
              </small>
            )}
          </>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={salvando} onClick={salvar}>
            {tipo === "EVENTO" ? "Salvar evento" : "Salvar compromisso"}
          </button>
          <button className="btn" onClick={aoFechar}>
            Cancelar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// ---------------------------------------------------------------- Ordem de implantação
const ORDEM_VAZIA = (): Omit<OrdemImplantacao, "id" | "pdf" | "atualizadoPorNome" | "atualizadoEm"> => ({
  tomador: "",
  endereco: "",
  contato: "",
  telefone: "",
  inicio: "",
  status: "Em implantação",
  uniforme: "",
  observacao: "",
  postos: [{ cargo: "", quantidade: 1, salario: "", escala: "", beneficios: "" }],
});

// Abre a janela antes de buscar o link (o navegador não bloqueia) e depois
// leva ao PDF (link temporário de 1 hora).
async function baixarPdf(o: OrdemImplantacao) {
  const janela = window.open("", "_blank");
  try {
    const r = await apiRecrutamento<{ url: string }>(`/ordens/${o.id}/pdf`);
    if (janela) janela.location.href = r.url;
    else window.location.href = r.url;
  } catch (e: any) {
    if (janela) janela.document.body.innerText = e.message ?? "Não foi possível abrir o PDF.";
  }
}

function OrdemForm({ ordem, tomadores, aoFechar, aoSalvar }: { ordem: OrdemImplantacao | null; tomadores: string[]; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const [o, setO] = useState(() => (ordem ? { ...ordem, postos: ordem.postos.map((p) => ({ ...p })) } : ORDEM_VAZIA()));
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const setP = (i: number, k: keyof PostoOrdem, v: string) => setO({ ...o, postos: o.postos.map((p, j) => (j === i ? { ...p, [k]: k === "quantidade" ? Number(v) || 1 : v } : p)) });

  const salvar = async () => {
    const postos = o.postos.filter((p) => p.cargo.trim());
    if (!o.tomador.trim() || !postos.length) return setErro("Informe o condomínio e ao menos um posto com cargo.");
    if (arquivo && arquivo.size > 20 * 1024 * 1024) return setErro("O PDF passa de 20 MB.");
    setSalvando(true);
    setErro(null);
    try {
      const corpo = {
        tomador: o.tomador,
        endereco: o.endereco,
        contato: o.contato,
        telefone: o.telefone,
        inicio: o.inicio,
        status: o.status,
        uniforme: o.uniforme,
        observacao: o.observacao,
        postos: postos.map((p) => ({ cargo: p.cargo, quantidade: p.quantidade || 1, salario: p.salario, escala: p.escala, beneficios: p.beneficios })),
      };
      const salvo = ordem ? await apiRecrutamento<OrdemImplantacao>(`/ordens/${ordem.id}`, json("PUT", corpo)) : await apiRecrutamento<OrdemImplantacao>("/ordens", json("POST", corpo));
      if (arquivo) {
        const fd = new FormData();
        fd.append("arquivo", arquivo);
        try {
          await apiRecrutamento(`/ordens/${salvo.id}/pdf`, { method: "POST", body: fd });
        } catch (e: any) {
          setErro(`Ordem salva, mas o PDF não foi enviado: ${e.message}`);
          setSalvando(false);
          return;
        }
      }
      aoSalvar(salvo.id);
    } catch (e: any) {
      setErro(`Não foi possível salvar (${e.message}). Seus dados continuam na tela.`);
      setSalvando(false);
    }
  };

  const g = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 } as const;
  const campo = (k: "tomador" | "endereco" | "contato" | "telefone" | "inicio", rotulo: string, extra: Record<string, unknown> = {}) => (
    <label>
      {rotulo}
      <input value={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.value })} {...extra} />
    </label>
  );
  return (
    <Camada aoFechar={aoFechar} tipo="mdw">
      <h1 style={{ fontSize: 20, marginBottom: 12 }}>{ordem ? "Editar" : "Nova"} ordem de implantação</h1>
      <div className="fl">
        <div style={{ border: "1px dashed var(--ln)", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
          <b>PDF da ordem de implantação</b>
          {ordem?.pdf && !arquivo && (
            <span className="mut">
              Anexado: {ordem.pdf.nome} ({kb(ordem.pdf.tamanho)})
            </span>
          )}
          <input type="file" accept="application/pdf,.pdf" aria-label="Arquivo PDF" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          <small className="mut">O PDF fica guardado na ordem (baixar e abrir). Preencha os campos abaixo conferindo o documento.</small>
        </div>
        {campo("tomador", "Condomínio (tomador)", { list: "ut-tms", maxLength: 160 })}
        <datalist id="ut-tms">
          {tomadores.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        {campo("endereco", "Endereço", { maxLength: 250 })}
        <div style={g}>
          {campo("contato", "Contato (síndico / administradora)", { maxLength: 160 })}
          {campo("telefone", "Telefone", { maxLength: 40 })}
        </div>
        <div style={g}>
          {campo("inicio", "Início do contrato", { type: "date" })}
          <label>
            Status
            <select value={o.status} onChange={(e) => setO({ ...o, status: e.target.value })}>
              {["Em implantação", "Ativa", "Suspensa"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        <h2 style={{ fontSize: 15, margin: "8px 0 0" }}>Postos e valores combinados</h2>
        <datalist id="ut-cargos2">
          {CARGOS.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {o.postos.map((p, i) => (
          <div key={i} style={{ border: "1px solid var(--ln)", borderRadius: 10, padding: 10, display: "grid", gap: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 80px", gap: 8 }}>
              <input list="ut-cargos2" placeholder="Cargo" value={p.cargo} maxLength={80} onChange={(e) => setP(i, "cargo", e.target.value)} aria-label="Cargo" />
              <input type="number" min={1} value={p.quantidade} onChange={(e) => setP(i, "quantidade", e.target.value)} aria-label="Quantidade" />
            </div>
            <div style={g}>
              <input placeholder="Salário (R$)" value={p.salario} maxLength={60} onChange={(e) => setP(i, "salario", e.target.value)} aria-label="Salário" />
              <input placeholder="Escala / horário" value={p.escala} maxLength={120} onChange={(e) => setP(i, "escala", e.target.value)} aria-label="Escala" />
            </div>
            <input placeholder="Benefícios (VT, VR, seguro...)" value={p.beneficios} maxLength={300} onChange={(e) => setP(i, "beneficios", e.target.value)} aria-label="Benefícios" />
            <div>
              <button className="btn" onClick={() => setO({ ...o, postos: o.postos.filter((_, j) => j !== i) })}>
                Remover posto
              </button>
            </div>
          </div>
        ))}
        <div>
          <button className="btn" onClick={() => setO({ ...o, postos: [...o.postos, { cargo: "", quantidade: 1, salario: "", escala: "", beneficios: "" }] })}>
            + Adicionar posto
          </button>
        </div>
        <label>
          Uniforme e EPIs
          <textarea rows={2} value={o.uniforme} maxLength={1000} onChange={(e) => setO({ ...o, uniforme: e.target.value })} />
        </label>
        <label>
          Outros combinados (regras do posto, rendição, feriados, faturamento...)
          <textarea rows={4} value={o.observacao} maxLength={4000} onChange={(e) => setO({ ...o, observacao: e.target.value })} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={salvando} onClick={salvar}>
            {salvando ? "Salvando..." : "Salvar ordem"}
          </button>
          <button className="btn" onClick={aoFechar}>
            Cancelar
          </button>
        </div>
      </div>
    </Camada>
  );
}

function OrdemVer({ o, vagas, aoFechar, aoEditar, aoExcluir }: { o: OrdemImplantacao; vagas: VagaRecrutamento[]; aoFechar: () => void; aoEditar: () => void; aoExcluir: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const ligadas = vagas.filter((v) => acharCombinado([o], v.postoNome, v.funcao) || semAcento(v.postoNome).includes(semAcento(o.tomador)));
  const h = (t: string) => <h2 style={{ fontSize: 14, margin: "16px 0 4px" }}>{t}</h2>;
  return (
    <Camada aoFechar={aoFechar} tipo="mdw">
      <Cabeca titulo={o.tomador} sub={o.endereco} aoFechar={aoFechar} />
      <p>
        <span className="pill">{o.status}</span> &nbsp; Início: <b>{dmy(o.inicio)}</b> · Contato: <b>{o.contato || "—"}</b> {o.telefone}
      </p>
      <div className="scroll">
        <table className="tbl">
          <thead>
            <tr>
              <th>Cargo</th>
              <th>Qtd.</th>
              <th>Salário</th>
              <th>Escala / horário</th>
              <th>Benefícios</th>
            </tr>
          </thead>
          <tbody>
            {o.postos.map((p, i) => (
              <tr key={i}>
                <td>
                  <b>{p.cargo}</b>
                </td>
                <td>{p.quantidade}</td>
                <td>{p.salario || "—"}</td>
                <td>{p.escala || "—"}</td>
                <td>{p.beneficios || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {h("Uniforme e EPIs")}
      <p style={{ margin: 0 }}>{o.uniforme || "—"}</p>
      {h("Outros combinados")}
      <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{o.observacao || "—"}</p>
      {h("Documento da ordem")}
      {o.pdf ? (
        <div className="bar" style={{ alignItems: "center" }}>
          <button className="btn p" onClick={() => baixarPdf(o)}>
            Baixar PDF
          </button>
          <span className="mut">
            {o.pdf.nome} · {kb(o.pdf.tamanho)}
          </span>
        </div>
      ) : (
        <p className="mut" style={{ margin: 0 }}>
          Nenhum PDF enviado.
        </p>
      )}
      {h("Vagas ligadas a este condomínio")}
      <p style={{ margin: 0 }}>{ligadas.length ? ligadas.map((v) => v.funcao).join(", ") : "Nenhuma vaga aberta."}</p>
      <div className="bar" style={{ marginTop: 18 }}>
        <button className="btn p" onClick={aoEditar}>
          Editar
        </button>
        <button className="btn" onClick={() => (confirmar ? aoExcluir() : setConfirmar(true))}>
          {confirmar ? "Clique para confirmar" : "Excluir"}
        </button>
      </div>
    </Camada>
  );
}

// Id de quem está logado (vem do login; só para sugerir o responsável).
function meuId(): string {
  try {
    const t = localStorage.getItem("uzellar_token") ?? "";
    return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub ?? "";
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------- Google Meet (12/2026)
// Enviar convite: o RH confere o e-mail e o horário antes; quem manda o
// e-mail é o próprio Google Agenda (convite oficial com o link do Meet).
function ConviteJanela({ e, aoFechar, aoEnviar }: { e: ItemAgenda; aoFechar: () => void; aoEnviar: () => void }) {
  const [email, setEmail] = useState(e.conviteEmail || e.candidatoEmail || "");
  const [convidados, setConvidados] = useState<Convidado[]>(e.convidados ?? []);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    if (email.trim() && !EMAIL_OK.test(email.trim())) return setErro("Informe um e-mail válido para o candidato.");
    const pessoas = convidadosValidos(convidados);
    if (!pessoas) return setErro("Confira o e-mail das outras pessoas da entrevista.");
    if (!email.trim() && !pessoas.length) return setErro("Informe ao menos um e-mail.");
    setEnviando(true);
    setErro(null);
    try {
      await apiRecrutamento(`/agenda/${e.id}/convite`, json("POST", { ...(email.trim() ? { email: email.trim() } : {}), convidados: pessoas }));
      aoEnviar();
    } catch (x: any) {
      setErro(x.message);
      setEnviando(false);
    }
  };
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <h1 style={{ fontSize: 20, marginBottom: 14 }}>Enviar convite da entrevista</h1>
      <div className="fl">
        <div className="note" style={{ lineHeight: 1.6 }}>
          <b>{e.candidatoNome || e.titulo}</b>
          {e.cargo ? ` · ${e.cargo}` : ""}
          <br />
          📅 {e.data.slice(8, 10)}/{e.data.slice(5, 7)}/{e.data.slice(0, 4)} às {e.hora} (horário de Brasília) · {e.duracaoMin ?? 30} min
          <br />
          🎥 {e.meetLink}
          <br />
          Entrevistador(a): {e.responsavelNome || "—"} · Grupo Ulrik
        </div>
        <label>
          E-mail do candidato
          <input type="email" value={email} maxLength={160} autoFocus onChange={(x) => setEmail(x.target.value)} />
        </label>
        <CamposConvidados valor={convidados} aoMudar={setConvidados} />
        <small className="mut">O Google Agenda envia o convite oficial com data, horário e link do Meet para todos. Se você remarcar ou cancelar depois, todos são avisados automaticamente.</small>
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={enviando} onClick={enviar}>
            {enviando ? "Enviando..." : e.conviteEnviadoEm ? "Reenviar convite" : "Confirmar e enviar"}
          </button>
          <button className="btn" onClick={aoFechar}>
            Voltar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// Remarcar: muda data/hora/duração; o link do Meet continua o mesmo.
function RemarcarJanela({ e, aoFechar, aoSalvar }: { e: ItemAgenda; aoFechar: () => void; aoSalvar: (data: string) => void }) {
  const [f, setF] = useState({ data: e.data, hora: e.hora, duracaoMin: e.duracaoMin ?? 30 });
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!f.data || !f.hora) return setErro("Informe a data e a hora.");
    setSalvando(true);
    setErro(null);
    try {
      await apiRecrutamento(`/agenda/${e.id}`, json("PATCH", f));
      aoSalvar(f.data);
    } catch (x: any) {
      setErro(x.message);
      setSalvando(false);
    }
  };
  return (
    <Camada aoFechar={aoFechar} tipo="md">
      <h1 style={{ fontSize: 20, marginBottom: 14 }}>Remarcar</h1>
      <div className="fl">
        <p className="mut" style={{ margin: 0 }}>{e.titulo}</p>
        <label>
          Data
          <input type="date" value={f.data} onChange={(x) => setF({ ...f, data: x.target.value })} />
        </label>
        <label>
          Hora
          <input type="time" value={f.hora} onChange={(x) => setF({ ...f, hora: x.target.value })} />
        </label>
        {e.tipo === "COMPROMISSO" && (
          <label>
            Duração
            <select value={f.duracaoMin} onChange={(x) => setF({ ...f, duracaoMin: Number(x.target.value) })}>
              <option value={30}>30 minutos</option>
              <option value={45}>45 minutos</option>
              <option value={60}>1 hora</option>
            </select>
          </label>
        )}
        {e.meetLink && (
          <small className="mut">
            O link do Meet continua o mesmo{e.conviteEnviadoEm ? " e os convidados recebem o novo horário pelo Google" : ""}.
          </small>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="bar">
          <button className="btn p" disabled={salvando} onClick={salvar}>
            Salvar novo horário
          </button>
          <button className="btn" onClick={aoFechar}>
            Voltar
          </button>
        </div>
      </div>
    </Camada>
  );
}

// ---------------------------------------------------------------- Tela principal
export default function Recrutamento() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const inicial = params.get("aba") as Vista | null;
  const [view, setView] = useState<Vista>(inicial && VISTAS.includes(inicial) ? inicial : "painel");
  const [tema, setTemaUt] = useState(temaUt());
  const [opcoes, setOpcoes] = useState<OpcoesRecrutamento | null>(null);
  const [painel, setPainel] = useState<Painel | null>(null);
  const [vagas, setVagas] = useState<VagaRecrutamento[]>([]);
  const [cands, setCands] = useState<CandidatoLista[]>([]);
  const [semana, setSemana] = useState<Semana | null>(null);
  const [equipe, setEquipe] = useState<Equipe | null>(null);
  const [resumo, setResumo] = useState<ResumoAgenda | null>(null);
  const [ordens, setOrdens] = useState<OrdemImplantacao[]>([]);
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [emailDp, setEmailDp] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [encerradas, setEncerradas] = useState(false);
  const [atualizado, setAtualizado] = useState(new Date());
  // filtros (iguais ao protótipo)
  const [fv, setFv] = useState("");
  const [q, setQ] = useState("");
  const [fr, setFr] = useState("");
  const [fa, setFa] = useState("");
  const [fc, setFc] = useState("");
  const [qo, setQo] = useState("");
  // busca e filtros da lista de Vagas
  const [qv, setQv] = useState("");
  const [fSla, setFSla] = useState<"" | "VERDE" | "AMARELO" | "VERMELHO">("");
  const [fFalta, setFFalta] = useState<"" | "RESP" | "CANDS">("");
  const [vd, setVd] = useState("");
  const [wo, setWo] = useState(0);
  const [ad, setAd] = useState(hojeBrasilia());
  const [agenda, setAgenda] = useState<ItemAgenda[]>([]);
  const [eventos, setEventos] = useState<ItemAgenda[]>([]);
  // janelas
  const [ficha, setFicha] = useState<string | null>(null);
  const [novoC, setNovoC] = useState(false);
  const [pessoaNova, setPessoaNova] = useState<PessoaBusca | null>(null);
  const [banco, setBanco] = useState<PessoaBanco[]>([]);
  const [qb, setQb] = useState("");
  const [texto, setTexto] = useState<ItemAgenda | null>(null);
  const [novaV, setNovaV] = useState(false);
  const [novoE, setNovoE] = useState<"COMPROMISSO" | "EVENTO" | null>(null);
  const [ordemVer, setOrdemVer] = useState<string | null>(null);
  const [ordemForm, setOrdemForm] = useState<OrdemImplantacao | null | "nova">(null);
  const [over, setOver] = useState<Etapa | null>(null);
  const [moverJ, setMoverJ] = useState<{ id: string; destino: Etapa } | null>(null);
  const [toasts, setToasts] = useState<{ id: string; titulo: string; texto: string }[]>([]);
  const avisados = useRef(new Set<string>());
  // Google Meet (12/2026)
  const [google, setGoogle] = useState<StatusGoogle | null>(null);
  const [convite, setConvite] = useState<ItemAgenda | null>(null);
  const [remarcar, setRemarcar] = useState<ItemAgenda | null>(null);
  const [cancelar, setCancelar] = useState<string | null>(null);
  const [ocupadoAg, setOcupadoAg] = useState<string | null>(null);
  const [msgGoogle, setMsgGoogle] = useState<{ ok: boolean; texto: string } | null>(null);

  const nomeLogado = (localStorage.getItem("uzellar_nome") ?? "").trim() || "Usuário";
  const perfil = getPerfil();
  const membros = equipe?.membros ?? [];

  useEffect(() => {
    const id = "ut-manrope";
    if (!document.getElementById(id)) {
      const l = document.createElement("link");
      l.id = id;
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;700;800&display=swap";
      document.head.appendChild(l);
    }
    // O tema claro do Uzellar inverte a página inteira; aqui o Talentos usa
    // as cores próprias do protótipo, então a inversão fica desligada
    // enquanto esta tela está aberta (e volta ao sair).
    const html = document.documentElement;
    const neutro = () => html.setAttribute("data-tema", "escuro");
    neutro();
    const m = () => {
      setTemaUt(temaUt());
      neutro();
    };
    window.addEventListener("uzellar-tema", m);
    return () => {
      window.removeEventListener("uzellar-tema", m);
      aplicarTema();
    };
  }, []);

  const go = (v: Vista) => {
    setView(v);
    if (params.get("aba")) setParams({}, { replace: true });
    window.scrollTo({ top: 0 });
  };

  // ---- carregar ----
  const carregarSemana = useCallback(() => {
    const ref = somarDias(hojeBrasilia(), -7 * wo);
    apiRecrutamento<Semana>(`/semana?data=${ref}`)
      .then((s) => {
        setSemana(s);
        setAtualizado(new Date());
      })
      .catch(() => undefined);
  }, [wo]);

  const carregarResumo = useCallback(() => {
    apiRecrutamento<ResumoAgenda>("/agenda/resumo")
      .then(setResumo)
      .catch(() => undefined);
  }, []);

  const carregarTudo = useCallback(async () => {
    try {
      const [p, v, c] = await Promise.all([
        apiRecrutamento<Painel>("/painel"),
        apiRecrutamento<VagaRecrutamento[]>(`/vagas${encerradas ? "?todas=1" : ""}`),
        apiRecrutamento<CandidatoLista[]>(`/candidaturas${encerradas ? "?vagas=TODAS" : ""}`),
      ]);
      setPainel(p);
      setVagas(v);
      setCands(c);
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    }
  }, [encerradas]);

  const carregarBanco = useCallback(() => {
    apiRecrutamento<PessoaBanco[]>("/banco")
      .then(setBanco)
      .catch(() => undefined);
  }, []);
  useEffect(carregarBanco, [carregarBanco]);

  const carregarOrdens = useCallback(() => {
    apiRecrutamento<OrdemImplantacao[]>("/ordens")
      .then(setOrdens)
      .catch(() => undefined);
  }, []);

  const carregarAgenda = useCallback(() => {
    apiRecrutamento<ItemAgenda[]>(`/agenda?tipo=COMPROMISSO&de=${ad}&ate=${ad}`)
      .then(setAgenda)
      .catch(() => undefined);
  }, [ad]);
  const carregarEventos = useCallback(() => {
    apiRecrutamento<ItemAgenda[]>("/agenda?tipo=EVENTO")
      .then(setEventos)
      .catch(() => undefined);
  }, []);
  const carregarModelos = useCallback(() => {
    apiRecrutamento<Modelo[]>("/modelos")
      .then(setModelos)
      .catch(() => undefined);
    apiRecrutamento<{ emailDp: string }>("/config")
      .then((c) => setEmailDp(c.emailDp))
      .catch(() => undefined);
  }, []);
  const carregarEquipe = useCallback(() => {
    apiRecrutamento<Equipe>("/equipe")
      .then(setEquipe)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    apiRecrutamento<OpcoesRecrutamento>("/opcoes")
      .then(setOpcoes)
      .catch((e) => setErro(e.message));
    carregarEquipe();
    carregarResumo();
    carregarOrdens();
    carregarEventos();
    carregarModelos();
  }, [carregarEquipe, carregarResumo, carregarOrdens, carregarEventos, carregarModelos]);
  useEffect(() => {
    carregarTudo();
  }, [carregarTudo]);
  useEffect(carregarSemana, [carregarSemana]);
  useEffect(carregarAgenda, [carregarAgenda]);

  // Google Meet (12/2026): conta Google conectada e volta da tela do Google.
  const carregarGoogle = useCallback(() => {
    apiRh<StatusGoogle>("/google/status")
      .then(setGoogle)
      .catch(() => undefined);
  }, []);
  useEffect(carregarGoogle, [carregarGoogle]);
  useEffect(() => {
    const g = params.get("google");
    if (!g) return;
    setMsgGoogle(
      g === "ok"
        ? { ok: true, texto: "Conta Google conectada. As próximas entrevistas online já terão o link do Meet." }
        : g === "cancelado"
          ? { ok: false, texto: "A conexão com o Google foi cancelada." }
          : { ok: false, texto: params.get("msg") || "Não foi possível conectar a conta Google." },
    );
    const p = new URLSearchParams(params);
    p.delete("google");
    p.delete("msg");
    setParams(p, { replace: true });
    carregarGoogle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const conectarGoogle = async () => {
    try {
      const r = await apiRh<{ url: string }>("/google/conectar");
      window.location.href = r.url;
    } catch (x: any) {
      setMsgGoogle({ ok: false, texto: x.message });
    }
  };
  const desconectarGoogle = async () => {
    if (!window.confirm("Desconectar sua conta Google do Uzellar? As entrevistas já criadas continuam na sua agenda.")) return;
    try {
      await apiRh("/google", { method: "DELETE" });
      carregarGoogle();
    } catch (x: any) {
      setMsgGoogle({ ok: false, texto: x.message });
    }
  };
  const acaoAgenda = async (e: ItemAgenda, caminho: string) => {
    setOcupadoAg(e.id);
    try {
      await apiRecrutamento(`/agenda/${e.id}/${caminho}`, json("POST", {}));
    } catch (x: any) {
      setErro(x.message);
    } finally {
      setOcupadoAg(null);
      carregarAgenda();
      carregarResumo();
    }
  };
  const copiarTexto = async (e: ItemAgenda) => {
    try {
      await navigator.clipboard.writeText(textoEntrevista(e));
      setToasts((l) => [...l, { id: `texto-${Date.now()}`, titulo: "Texto copiado", texto: "É só colar na conversa com o candidato." }]);
    } catch {
      setTexto(e);
    }
  };
  const copiarLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setToasts((l) => [...l, { id: `copia-${Date.now()}`, titulo: "Link copiado", texto: link }]);
    } catch {
      window.prompt("Copie o link:", link);
    }
  };

  // Números e painel: atualizam sozinhos a cada 10 s (com a tela aberta).
  useEffect(() => {
    if (view !== "numeros" && view !== "painel") return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible" && !ficha) {
        carregarSemana();
        if (view === "painel") carregarTudo();
      }
    }, 10_000);
    return () => window.clearInterval(t);
  }, [view, ficha, carregarSemana, carregarTudo]);

  // Aviso na tela 5 minutos antes (com bipe e notificação do navegador).
  useEffect(() => {
    const t = window.setInterval(carregarResumo, 60_000);
    return () => window.clearInterval(t);
  }, [carregarResumo]);
  useEffect(() => {
    const conferir = () => {
      if (!resumo) return;
      const agora = Date.now();
      const itens = [...resumo.agendaHoje, ...resumo.proximosEventos.filter((e) => e.data === resumo.hoje)];
      for (const e of itens) {
        if (e.concluido || avisados.current.has(e.id)) continue;
        const ms = new Date(`${e.data}T${e.hora}:00-03:00`).getTime() - agora;
        if (ms <= 300_000 && ms > -300_000) {
          avisados.current.add(e.id);
          const min = Math.max(0, Math.ceil(ms / 60_000));
          setToasts((l) => [...l, { id: e.id, titulo: min > 0 ? `Em ${min} min` : "Agora", texto: `${e.titulo} · ${e.hora}` }]);
          try {
            if ("Notification" in window && Notification.permission === "granted") new Notification("Ulrik Talentos", { body: `${e.titulo} às ${e.hora}` });
          } catch {
            /* sem notificação */
          }
          try {
            const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
            const c = new Ctx();
            const o = c.createOscillator();
            const g = c.createGain();
            o.connect(g);
            g.connect(c.destination);
            g.gain.value = 0.08;
            o.frequency.value = 880;
            o.start();
            o.stop(c.currentTime + 0.25);
          } catch {
            /* sem som */
          }
        }
      }
    };
    conferir();
    const t = window.setInterval(conferir, 15_000);
    return () => window.clearInterval(t);
  }, [resumo]);

  const aoMudar = () => {
    carregarTudo();
    carregarBanco();
    carregarSemana();
    carregarResumo();
    carregarAgenda();
  };

  // ---- derivados ----
  const vagasAtivas = useMemo(() => vagas.filter((v) => ATIVAS.includes(v.status)), [vagas]);
  const filt = useMemo(() => {
    const t = semAcento(q.trim());
    const d = q.replace(/\D/g, "");
    return cands.filter(
      (c) =>
        (!fv || c.vagaId === fv) &&
        (!t || semAcento(c.nome).includes(t) || (d.length >= 4 && c.telefone.replace(/\D/g, "").includes(d)) || (c.email ?? "").toLowerCase().includes(t)),
    );
  }, [cands, fv, q]);
  const nomeStatus = (s: StatusContato) => opcoes?.statusContato.find((x) => x.valor === s)?.rotulo ?? s;
  const nomeEtapa = (e: Etapa) => opcoes?.etapas.find((x) => x.valor === e)?.rotulo ?? e;

  const mover = async (id: string, etapa: Etapa) => {
    const c = cands.find((x) => x.id === id);
    if (!c || c.etapa === etapa) return;
    if (precisaJanela(c, etapa)) {
      setMoverJ({ id, destino: etapa });
      return;
    }
    setCands((l) => l.map((x) => (x.id === id ? { ...x, etapa, diasSemAtualizar: 0, parado: false } : x)));
    try {
      await apiRecrutamento(`/candidaturas/${id}`, json("PATCH", { etapa }));
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
      carregarTudo();
    }
  };
  const setStatus = async (id: string, statusContato: StatusContato) => {
    setCands((l) => l.map((x) => (x.id === id ? { ...x, statusContato } : x)));
    try {
      await apiRecrutamento(`/candidaturas/${id}`, json("PATCH", { statusContato }));
      aoMudar();
    } catch (e: any) {
      setErro(e.message);
      carregarTudo();
    }
  };
  const setResp = async (vagaId: string, responsavelId: string) => {
    setVagas((l) => l.map((v) => (v.id === vagaId ? { ...v, rhResponsavelId: responsavelId || null, rhResponsavelNome: membros.find((m) => m.id === responsavelId)?.nome ?? null } : v)));
    try {
      await apiRecrutamento(`/vagas/${vagaId}/responsavel`, json("PATCH", { responsavelId }));
    } catch (e: any) {
      setErro(e.message);
      carregarTudo();
    }
  };

  // métricas por colaborador (aba Vagas)
  const met = (r: string) => {
    const vs = vagas.filter((v) => !r || v.rhResponsavelId === r);
    const cs = vs.reduce((a, v) => a + v.candidatos, 0);
    const h = vs.reduce((a, v) => a + v.contratados, 0);
    const pos = vs.reduce((a, v) => a + (v.posicoes || 1), 0);
    const preenchidas = vs.reduce((a, v) => a + Math.min(v.contratados, v.posicoes || 1), 0);
    return {
      vs: vs.length,
      cs,
      h,
      tm: tempoMedio(vs.flatMap((v) => v.diasContratacao)),
      pre: pos ? Math.round((preenchidas / pos) * 100) : 0,
      conv: cs ? Math.round((h / cs) * 100) : 0,
    };
  };

  // ---- pedaços ----
  const tools = () => (
    <div className="bar">
      <input placeholder="Buscar candidato" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
      <select value={fv} onChange={(e) => setFv(e.target.value)} aria-label="Filtrar vaga">
        <option value="">Todas as vagas</option>
        {vagas.map((v) => (
          <option key={v.id} value={v.id}>
            {rotuloVaga(v)}
            {v.colaboradorAtualNome ? ` — subst. ${v.colaboradorAtualNome}` : ""}
          </option>
        ))}
      </select>
      <button className="btn p" disabled={!vagasAtivas.length} onClick={() => setNovoC(true)}>
        + Novo candidato
      </button>
    </div>
  );

  const tabSem = () => {
    if (!semana) return <span className="mut">Carregando...</span>;
    const L: [keyof Semana["departamento"], string][] = [
      ["triados", "Triados (entraram no funil)"],
      ["contatos", "Contatos realizados"],
      ["entrevistas", "Entrevistas (RH + gestor)"],
      ["propostas", "Propostas"],
      ["admissoes", "Admissões iniciadas"],
      ["contratados", "Contratados"],
      ["recusas", "Recusas (sem interesse)"],
      ["incorretos", "Contatos incorretos"],
    ];
    return (
      <table className="tbl">
        <thead>
          <tr>
            <th>Indicador</th>
            <th>Departamento</th>
            {semana.colaboradores.map((c) => (
              <th key={c.id}>{c.nome}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {L.map(([k, n]) => (
            <tr key={k}>
              <td>{n}</td>
              <td style={{ fontWeight: 800 }}>{semana.departamento[k]}</td>
              {semana.colaboradores.map((c) => (
                <td key={c.id}>{c.numeros[k]}</td>
              ))}
            </tr>
          ))}
          {semana.vagas &&
            (
              [
                ["abertas", "Vagas abertas"],
                ["encerradas", "Vagas encerradas (pela data de início)"],
                ["canceladas", "Vagas canceladas"],
              ] as [keyof NonNullable<Semana["vagas"]>, string][]
            ).map(([k, n]) => (
              <tr key={k}>
                <td>{n}</td>
                <td style={{ fontWeight: 800 }}>{semana.vagas![k]}</td>
                {semana.colaboradores.map((c) => (
                  <td key={c.id} className="mut">
                    —
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    );
  };

  const mini = () => {
    const l = resumo?.agendaHoje ?? [];
    return l.length ? (
      l.map((e) => (
        <div key={e.id} style={{ display: "flex", gap: 10, padding: "6px 0" }}>
          <b>{e.hora}</b>
          <span style={e.concluido ? { textDecoration: "line-through", color: "var(--mut)" } : undefined}>{e.titulo}</span>
        </div>
      ))
    ) : (
      <span className="mut">Nada agendado para hoje.</span>
    );
  };
  const rhMini = () => {
    const l = (resumo?.proximosEventos ?? []).slice(0, 3);
    return l.length ? (
      l.map((e) => (
        <div key={e.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "6px 0" }}>
          <b>{dm(e.data)}</b>
          <span>{e.titulo}</span>
          <span className="pill" style={{ marginLeft: "auto" }}>
            {e.categoriaNome}
          </span>
        </div>
      ))
    ) : (
      <span className="mut">Nenhum evento de RH marcado.</span>
    );
  };

  // ---- telas ----
  const telaPainel = () => {
    const p = painel;
    const max = Math.max(...(p?.porEtapa.map((e) => e.total) ?? [0]), 1);
    const totOrigem = Math.max(p?.porOrigem.reduce((a, b) => a + b.total, 0) ?? 0, 1);
    return (
      <>
        <div className="top">
          <div>
            <h1>{saud()}, time de R&amp;S</h1>
            <span className="mut">{frase()}</span>
          </div>
          <button className="btn p" disabled={!vagasAtivas.length} onClick={() => setNovoC(true)}>
            + Novo candidato
          </button>
        </div>
        <div className="stats">
          <div className="st">
            <b>{p?.vagasAbertas ?? "—"}</b>
            <span>vagas abertas</span>
          </div>
          {p?.aguardandoSupervisor ? (
            <div className="st">
              <b>{p.aguardandoSupervisor}</b>
              <span>encerradas, aguardando o supervisor confirmar</span>
            </div>
          ) : null}
          {p?.slaAbertas && (
            <div className="st">
              <b style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
                <span className="uz-manter-cor" style={{ color: COR_SLA.VERDE }}>{p.slaAbertas.VERDE}</span>
                <span className="uz-manter-cor" style={{ color: COR_SLA.AMARELO }}>{p.slaAbertas.AMARELO}</span>
                <span className="uz-manter-cor" style={{ color: COR_SLA.VERMELHO }}>{p.slaAbertas.VERMELHO}</span>
              </b>
              <span>SLA 10 dias: no prazo · atenção · atrasadas</span>
            </div>
          )}
          <div className="st">
            <b>{p?.emAndamento ?? "—"}</b>
            <span>candidatos em andamento</span>
          </div>
          <div className="st">
            <b>{p?.contratacoesMes ?? "—"}</b>
            <span>contratações no mês</span>
          </div>
        </div>
        <div className="g2">
          <div className="panel">
            <h2>Candidatos por etapa</h2>
            {p?.porEtapa.map((e) => (
              <div key={e.etapa} className="row">
                <span>{e.rotulo}</span>
                <div className="trk">
                  <i style={{ width: `${(e.total / max) * 100}%` }} />
                </div>
                <b>{e.total}</b>
              </div>
            ))}
          </div>
          <div className="panel">
            <h2>Agenda de hoje</h2>
            {mini()}
          </div>
        </div>
        <div className="panel scroll">
          <h2>Números da semana</h2>
          {tabSem()}
          <p style={{ margin: "12px 0 0" }}>
            <button className="btn" onClick={() => go("numeros")}>
              Ver detalhes e semanas anteriores
            </button>
          </p>
        </div>
        <div className="panel">
          <h2>Próximos eventos de RH</h2>
          {rhMini()}
        </div>
        <div className="panel">
          <h2>De onde vêm os candidatos</h2>
          {p?.porOrigem.map((o) => (
            <div key={o.nome} className="row">
              <span>{o.nome}</span>
              <div className="trk">
                <i style={{ width: `${(o.total / totOrigem) * 100}%` }} />
              </div>
              <b>{o.total}</b>
            </div>
          ))}
          {!p?.porOrigem.length && <span className="mut">Sem candidatos ainda.</span>}
        </div>
      </>
    );
  };

  const telaNumeros = () => (
    <>
      <div className="top">
        <div>
          <h1>Números da semana</h1>
          <span className="mut">
            Semana de {semana?.semana.rotulo ?? "—"} · atualizado às {atualizado.toLocaleTimeString("pt-BR")}
          </span>
        </div>
        <div className="bar">
          <button className="btn" onClick={() => setWo(wo + 1)} aria-label="Semana anterior">
            ‹
          </button>
          <button className="btn" onClick={() => setWo(0)}>
            Esta semana
          </button>
          <button className="btn" disabled={!wo} onClick={() => setWo(wo - 1)} aria-label="Próxima semana">
            ›
          </button>
        </div>
      </div>
      <div className="note">Os números se atualizam sozinhos a cada movimento no funil e mudança de status de contato. A semana vai de quarta a terça (fecha na terça, dia do relatório para os supervisores); cada colaborador conta o que ele mesmo fez. A vaga conta como encerrada na data de início do contratado; se ele não comparecer, ela sai da conta.</div>
      <div className="panel scroll">{tabSem()}</div>
      <div className="panel scroll">
        <h2>Últimas 6 semanas (departamento)</h2>
        <table className="tbl">
          <thead>
            <tr>
              <th>Semana</th>
              <th>Triados</th>
              <th>Contatos</th>
              <th>Entrevistas</th>
              <th>Propostas</th>
              <th>Contratados</th>
              <th>Recusas</th>
              <th>Vagas abertas</th>
              <th>Vagas encerradas</th>
              <th>Vagas canceladas</th>
            </tr>
          </thead>
          <tbody>
            {semana?.historico.map((h, i) => (
              <tr key={h.inicio} className="c" onClick={() => setWo(wo + i)}>
                <td>
                  <b>{h.rotulo}</b>
                  {wo + i === 0 ? " (atual)" : ""}
                </td>
                <td>{h.numeros.triados}</td>
                <td>{h.numeros.contatos}</td>
                <td>{h.numeros.entrevistas}</td>
                <td>{h.numeros.propostas}</td>
                <td>{h.numeros.contratados}</td>
                <td>{h.numeros.recusas}</td>
                <td>{h.vagas?.abertas ?? "—"}</td>
                <td>{h.vagas?.encerradas ?? "—"}</td>
                <td>{h.vagas?.canceladas ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  const fazerAgenda = async (e: ItemAgenda) => {
    try {
      await apiRecrutamento(`/agenda/${e.id}`, json("PATCH", { concluido: !e.concluido }));
      carregarAgenda();
      carregarEventos();
      carregarResumo();
    } catch (x: any) {
      setErro(x.message);
    }
  };
  const naoCompareceu = async (e: ItemAgenda) => {
    try {
      await apiRecrutamento(`/agenda/${e.id}`, json("PATCH", { naoCompareceu: true }));
      carregarAgenda();
      carregarResumo();
    } catch (x: any) {
      setErro(x.message);
    }
  };
  const [apagar, setApagar] = useState<string | null>(null);
  const delAgenda = async (e: ItemAgenda) => {
    if (apagar !== e.id) return setApagar(e.id);
    setApagar(null);
    try {
      await apiRecrutamento(`/agenda/${e.id}`, { method: "DELETE" });
      carregarAgenda();
      carregarEventos();
      carregarResumo();
    } catch (x: any) {
      setErro(x.message);
    }
  };
  const permissao = "Notification" in window ? Notification.permission : "denied";
  const [, refazer] = useState(0);

  const telaAgenda = () => {
    const l = agenda.filter((e) => !fa || e.responsavelId === fa).sort((a, b) => a.hora.localeCompare(b.hora));
    return (
      <>
        <div className="top">
          <h1>Agenda</h1>
          <div className="bar">
            <button className="btn" onClick={() => setAd(somarDias(ad, -1))} aria-label="Dia anterior">
              ‹
            </button>
            <button className="btn" onClick={() => setAd(hojeBrasilia())}>
              Hoje
            </button>
            <button className="btn" onClick={() => setAd(somarDias(ad, 1))} aria-label="Próximo dia">
              ›
            </button>
            <button className="btn p" onClick={() => setNovoE("COMPROMISSO")}>
              + Novo compromisso
            </button>
          </div>
        </div>
        <div className="bar" style={{ marginBottom: 16 }} role="tablist">
          {[{ id: "", nome: "Todos" }, ...membros].map((m) => (
            <button key={m.id} className={`btn ${fa === m.id ? "p" : ""}`} role="tab" aria-selected={fa === m.id} onClick={() => setFa(m.id)}>
              {m.nome}
            </button>
          ))}
        </div>
        <div className="note">
          Você recebe um aviso 5 minutos antes de cada compromisso: no celular (com os avisos do Uzellar ligados) e nesta tela, enquanto ela estiver aberta.{" "}
          {permissao === "default" ? (
            <button
              className="btn"
              onClick={() => {
                try {
                  Notification.requestPermission().then(() => refazer((n) => n + 1));
                } catch {
                  /* sem permissão */
                }
              }}
            >
              Ativar notificações do navegador
            </button>
          ) : permissao === "granted" ? (
            "Notificações do navegador ativadas."
          ) : (
            ""
          )}
        </div>
        {google?.configurado && (
          <div className="note" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 220 }}>
              🎥 <b>Google Meet:</b>{" "}
              {google.conectado ? (
                <>
                  sua conta <b>{google.email}</b> está conectada. Entrevistas online que você conduz ganham o link do Meet automaticamente.
                </>
              ) : (
                "conecte sua conta Google para gerar o link do Meet das entrevistas que você conduz."
              )}
              {membros.length > 0 && (
                <span className="mut" style={{ display: "block", fontSize: 12, marginTop: 4 }}>
                  {membros.map((m) => `${m.nome}: ${google.conectados.includes(m.id) ? "conectada ✓" : "não conectada"}`).join(" · ")}
                </span>
              )}
            </span>
            {google.conectado ? (
              <button className="btn" onClick={desconectarGoogle}>
                Desconectar
              </button>
            ) : (
              <button className="btn p" onClick={conectarGoogle}>
                Conectar minha conta Google
              </button>
            )}
          </div>
        )}
        {msgGoogle && (
          <div className="note" style={{ borderColor: msgGoogle.ok ? "#16a34a" : "#ef4444" }}>
            {msgGoogle.ok ? "✅ " : "⚠️ "}
            {msgGoogle.texto}{" "}
            <button className="lnk" style={{ display: "inline" }} onClick={() => setMsgGoogle(null)}>
              fechar
            </button>
          </div>
        )}
        <div className="panel">
          <h2 style={{ textTransform: "capitalize" }}>{rotuloDia(ad)}</h2>
          {l.length ? (
            l.map((e) => {
              const status = e.cancelado ? "Cancelada" : e.naoCompareceu ? "Não compareceu" : e.concluido ? "Concluída" : e.conviteEnviadoEm ? "Convite enviado" : "Agendada";
              const corStatus = e.cancelado || e.naoCompareceu ? "#ef4444" : e.concluido ? "var(--mut)" : e.conviteEnviadoEm ? "#16a34a" : "var(--ac)";
              const ativo = !e.cancelado && !e.concluido;
              return (
                <div key={e.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--ln)" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                    <b style={{ minWidth: 52, fontSize: 16 }}>{e.hora}</b>
                    <div style={{ flex: 1, minWidth: 160, ...(e.concluido || e.cancelado ? { textDecoration: "line-through", color: "var(--mut)" } : {}) }}>
                      {e.titulo}
                      {e.cargo && <span className="mut"> · {e.cargo}</span>}
                      {e.online && <span className="mut"> · 🎥 {e.duracaoMin ?? 30} min</span>}
                      {e.candidatoNome && (
                        <button className="lnk" style={{ display: "inline", color: "var(--ac)", marginLeft: 8 }} onClick={() => setFicha(e.candidaturaId!)}>
                          abrir ficha
                        </button>
                      )}
                    </div>
                    {(e.online || e.cancelado || e.naoCompareceu) && (
                      <span className="pill" style={{ color: corStatus, borderColor: corStatus }}>
                        {status}
                      </span>
                    )}
                    {!fa && e.responsavelNome && <span className="pill">{e.responsavelNome}</span>}
                    {!e.cancelado && (
                      <button className="btn" onClick={() => fazerAgenda(e)}>
                        {e.concluido ? "Reabrir" : "Concluir"}
                      </button>
                    )}
                    {ativo && e.tipo === "COMPROMISSO" && (
                      <button className="btn" style={{ color: "#ef4444" }} onClick={() => naoCompareceu(e)} title="O candidato não veio: fecha o compromisso e registra na ficha">
                        Não compareceu
                      </button>
                    )}
                    {ativo && (
                      <button className="btn" onClick={() => setRemarcar(e)}>
                        Remarcar
                      </button>
                    )}
                    {ativo && (
                      <button
                        className="btn"
                        disabled={ocupadoAg === e.id}
                        onClick={() => {
                          if (cancelar !== e.id) return setCancelar(e.id);
                          setCancelar(null);
                          acaoAgenda(e, "cancelar");
                        }}
                      >
                        {cancelar === e.id ? (e.conviteEnviadoEm ? "Confirmar (avisa os convidados)" : "Confirmar cancelamento") : "Cancelar"}
                      </button>
                    )}
                    <button className="btn" onClick={() => delAgenda(e)} aria-label="Excluir">
                      {apagar === e.id ? "Confirmar" : "✕"}
                    </button>
                  </div>
                  {e.meetLink && !e.cancelado && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8, marginLeft: 64 }}>
                      <a href={e.meetLink} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ac)", fontWeight: 600 }}>
                        🎥 {e.meetLink.replace("https://", "")}
                      </a>
                      <button className="btn" onClick={() => copiarLink(e.meetLink!)}>
                        Copiar link
                      </button>
                      <button className="btn" onClick={() => copiarTexto(e)}>
                        Copiar texto
                      </button>
                      {ativo && (
                        <button className="btn p" onClick={() => setConvite(e)}>
                          {e.conviteEnviadoEm ? "Reenviar convite" : "Enviar convite"}
                        </button>
                      )}
                      {e.conviteEnviadoEm && <span className="mut" style={{ fontSize: 12 }}>enviado para {[e.conviteEmail, ...(e.convidados ?? []).map((p) => p.nome || p.email)].filter(Boolean).join(", ")}</span>}
                      {!e.conviteEnviadoEm && !!e.convidados?.length && <span className="mut" style={{ fontSize: 12 }}>participam: {e.convidados.map((p) => p.nome || p.email).join(", ")}</span>}
                    </div>
                  )}
                  {ativo && !e.meetLink && (e.online || e.candidaturaId) && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8, marginLeft: 64 }}>
                      {e.googleErro && <span className="erro" style={{ margin: 0 }}>⚠️ {e.googleErro}</span>}
                      <button className="btn" disabled={ocupadoAg === e.id} onClick={() => acaoAgenda(e, "meet")}>
                        {ocupadoAg === e.id ? "Gerando..." : e.online ? "Tentar de novo" : "🎥 Gerar link do Meet"}
                      </button>
                    </div>
                  )}
                  {e.meetLink && e.googleErro && (
                    <div className="erro" style={{ marginTop: 6, marginLeft: 64 }}>
                      ⚠️ {e.googleErro}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <span className="mut">Sem compromissos neste dia. Use “Novo compromisso” para adicionar.</span>
          )}
        </div>
      </>
    );
  };

  const telaRh = () => {
    const hj = hojeBrasilia();
    const L = eventos.filter((e) => !fc || e.categoria === fc).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    return (
      <>
        <div className="top">
          <div>
            <h1>Eventos de RH</h1>
            <span className="mut">Aniversariantes, integrações, café da tarde e outras ações com o time.</span>
          </div>
          <button className="btn p" onClick={() => setNovoE("EVENTO")}>
            + Novo evento
          </button>
        </div>
        <div className="bar" style={{ marginBottom: 16 }}>
          {[["", "Todos"] as [string, string], ...CATEGORIAS].map(([v, n]) => (
            <button key={v} className={`btn ${fc === v ? "p" : ""}`} onClick={() => setFc(v)}>
              {n}
            </button>
          ))}
        </div>
        <div className="panel scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Data</th>
                <th>Hora</th>
                <th>Evento</th>
                <th>Tipo</th>
                <th>Local</th>
                <th>Responsável</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((e) => (
                  <tr key={e.id} style={e.data < hj || e.concluido ? { color: "var(--mut)" } : undefined}>
                    <td>
                      <b>{dm(e.data)}</b>
                    </td>
                    <td>{e.hora}</td>
                    <td>
                      {e.titulo}
                      {e.concluido ? " · realizado" : ""}
                    </td>
                    <td>
                      <span className="pill">{e.categoriaNome}</span>
                    </td>
                    <td>{e.local || "—"}</td>
                    <td>{e.responsavelNome || "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <button className="btn" onClick={() => fazerAgenda(e)}>
                        {e.concluido ? "Reabrir" : "Concluir"}
                      </button>{" "}
                      <button className="btn" onClick={() => delAgenda(e)} aria-label="Excluir">
                        {apagar === e.id ? "Confirmar" : "✕"}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="mut">
                    Nenhum evento deste tipo. Use “Novo evento” para criar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  // SLA de 10 dias: vagas sem contratado por cor (topo do Funil).
  const resumoSla = () => {
    const abertas = vagas.filter((v) => v.sla?.emAberto);
    if (!abertas.length) return null;
    const n = (cor: "VERDE" | "AMARELO" | "VERMELHO") => abertas.filter((v) => v.sla!.cor === cor).length;
    const item = (cor: "VERDE" | "AMARELO" | "VERMELHO", rotulo: string) => (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <span className="uz-manter-cor" style={{ width: 10, height: 10, borderRadius: 999, background: COR_SLA[cor] }} />
        <b>{n(cor)}</b> {rotulo}
      </span>
    );
    return (
      <div className="note" style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center" }}>
        <b>SLA de 10 dias</b>
        {item("VERDE", "no prazo (0–5 dias)")}
        {item("AMARELO", "atenção (6–10)")}
        {item("VERMELHO", "atrasadas (+10)")}
      </div>
    );
  };

  const telaFunil = () => (
    <>
      <div className="top">
        <h1>Funil de seleção</h1>
        {tools()}
      </div>
      {(() => {
        const v = fv ? vagas.find((x) => x.id === fv) : null;
        if (!v) return null;
        return (
          <div className="panel" style={{ margin: "0 0 14px" }}>
            <div style={{ fontSize: 15, fontWeight: 800 }}>
              Vaga #{v.numero} · {v.funcao}
            </div>
            <div className="mut" style={{ margin: "2px 0 10px" }}>
              {v.postoNome}
              {v.escala ? ` · ${v.escala}` : ""}
              {v.horario ? ` · ${v.horario}` : ""}
            </div>
            {v.colaboradorAtualNome ? <FaixaSubstituicao nome={v.colaboradorAtualNome} grande /> : <span className="pill">{v.tipo === "SUBSTITUICAO" ? "Substituição (nome não informado)" : v.tipo === "AUMENTO_QUADRO" ? "Aumento de quadro" : "Nova vaga"}</span>}
          </div>
        );
      })()}
      <div className="note">Arraste o candidato para a próxima etapa. O histórico é registrado automaticamente.</div>
      {resumoSla()}
      <div className="board">
        {ETAPAS.map((e) => {
          const l = filt.filter((c) => c.etapa === e);
          return (
            <div
              key={e}
              className={`col ${over === e ? "over" : ""}`}
              onDragOver={(ev) => {
                ev.preventDefault();
                setOver(e);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(ev) => {
                ev.preventDefault();
                setOver(null);
                mover(ev.dataTransfer.getData("text/plain"), e);
              }}
            >
              <h3>
                {nomeEtapa(e)}
                <span>{l.length}</span>
              </h3>
              {l.map((c) => (
                <div
                  key={c.id}
                  className={`card ${c.statusContato === "SEM_INTERESSE" ? "sem" : ""}`}
                  draggable
                  onDragStart={(ev) => ev.dataTransfer.setData("text/plain", c.id)}
                  onClick={() => setFicha(c.id)}
                  style={c.vaga?.sla ? { borderLeft: `4px solid ${COR_SLA[c.vaga.sla.cor]}` } : undefined}
                >
                  <b>{c.nome}</b>
                  <StatusCandidato valor={c.statusContato} rotulo={nomeStatus(c.statusContato)} />
                  <small>{c.vaga?.funcao ?? "—"}</small>
                  {!fv && c.vaga?.colaboradorAtualNome && (
                    <small className="uz-manter-cor" style={{ display: "block", color: "#f59e0b", fontWeight: 800 }}>
                      Substitui: {c.vaga.colaboradorAtualNome}
                    </small>
                  )}
                  {c.vaga?.sla && (
                    <div style={{ margin: "4px 0 2px" }}>
                      <SlaSelo sla={c.vaga.sla} compacto />
                    </div>
                  )}
                  <br />
                  {SAIDAS.includes(c.etapa) ? (
                    <>
                      <span className="tag w">{c.etapa === "DECLINOU" ? "Declinou" : `Reprovado${c.reprovadoPorNome ? ` · ${c.reprovadoPorNome}` : ""}`}</span>
                      {c.reprovadoMotivo && <small className="motivo" title={c.reprovadoMotivo}>{c.reprovadoMotivo}</small>}
                    </>
                  ) : c.etapa === "CONTRATADO" ? (
                    <span className="tag o">Contratado{c.inicio ? ` · início ${dm(c.inicio)}` : ""}</span>
                  ) : c.etapa === "ADMISSAO" ? (
                    <span className={c.inicio && c.inicio > hojeBrasilia() ? "tag o" : "tag w"}>
                      {!c.inicio ? "Falta a data de início" : c.inicio > hojeBrasilia() ? `Início ${dm(c.inicio)}` : `Início ${dm(c.inicio)}: mova para Contratado`}
                    </span>
                  ) : (
                    <span className="tag">{ago(c.diasSemAtualizar)}</span>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );

  const telaVagas = () => {
    const m = met(fr);
    const doColaborador = vagas.filter((v) => !fr || v.rhResponsavelId === fr);
    const aberta = (v: VagaRecrutamento) => !!v.sla?.emAberto;
    const semResp = (v: VagaRecrutamento) => aberta(v) && !v.rhResponsavelId && !v.rhResponsavelNome;
    // Candidatos ainda em jogo: fora quem saiu, não tem interesse ou tem contato errado.
    const andamento = (v: VagaRecrutamento) =>
      cands.filter((c) => c.vagaId === v.id && !SAIDAS.includes(c.etapa) && c.statusContato !== "SEM_INTERESSE" && c.statusContato !== "CONTATO_INCORRETO");
    const semCands = (v: VagaRecrutamento) => aberta(v) && !andamento(v).length;
    const t = semAcento(qv.trim()).replace(/^#/, "");
    // Mais urgentes primeiro: abertas há mais dias; depois as já preenchidas.
    const L = doColaborador
      .filter(
        (v) =>
          (!t || String(v.numero) === t || semAcento([v.funcao, v.postoNome, v.colaboradorAtualNome ?? "", v.area ?? "", v.gestor ?? "", v.solicitanteNome].join(" ")).includes(t)) &&
          (!fSla || (aberta(v) && v.sla!.cor === fSla)) &&
          (fFalta !== "RESP" || semResp(v)) &&
          (fFalta !== "CANDS" || semCands(v)),
      )
      .sort((a, b) => Number(aberta(b)) - Number(aberta(a)) || (aberta(a) ? b.sla!.dias - a.sla!.dias : 0) || b.numero - a.numero);
    const filtrando = !!t || !!fSla || !!fFalta;
    const nSla = (cor: "VERDE" | "AMARELO" | "VERMELHO") => doColaborador.filter((v) => aberta(v) && v.sla!.cor === cor).length;
    const chip = (ligado: boolean, rotulo: string, n: number, aoClicar: () => void, cor?: string) => (
      <button key={rotulo} className={`chip ${ligado ? "on" : ""}`} aria-pressed={ligado} onClick={aoClicar}>
        {cor && <span className="uz-manter-cor" style={{ width: 10, height: 10, borderRadius: 99, background: cor }} />}
        {rotulo} <b>{n}</b>
      </button>
    );
    return (
      <>
        <div className="top">
          <h1>Vagas</h1>
          <div className="bar" style={{ alignItems: "center" }}>
            <label className="mut" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
              <input type="checkbox" style={{ width: "auto" }} checked={encerradas} onChange={(e) => setEncerradas(e.target.checked)} />
              incluir encerradas
            </label>
            <button className="btn" onClick={() => navigate("/rh/vagas")}>
              Gestão de vagas
            </button>
            <button className="btn p" onClick={() => setNovaV(true)}>
              + Nova vaga
            </button>
          </div>
        </div>
        <div className="bar" style={{ marginBottom: 16 }} role="tablist">
          {[{ id: "", nome: "Todas as vagas" }, ...membros].map((x) => (
            <button key={x.id} className={`btn ${fr === x.id ? "p" : ""}`} role="tab" aria-selected={fr === x.id} onClick={() => setFr(x.id)}>
              {x.nome}
            </button>
          ))}
        </div>
        <div className="stats">
          <div className="st">
            <b>{m.vs}</b>
            <span>vagas sob responsabilidade</span>
          </div>
          <div className="st">
            <b>{m.cs}</b>
            <span>candidatos no total</span>
          </div>
          <div className="st">
            <b>{m.h}</b>
            <span>contratações</span>
          </div>
          <div className="st">
            <b>{m.pre}%</b>
            <span>das posições preenchidas</span>
          </div>
          <div className="st">
            <b>{m.tm ?? "—"}</b>
            <span>dias, em média, para contratar</span>
          </div>
        </div>
        <div className="bar" style={{ alignItems: "center", marginBottom: 12 }}>
          <input placeholder="Buscar cargo, condomínio ou nome" value={qv} onChange={(e) => setQv(e.target.value)} aria-label="Buscar vaga" style={{ minWidth: 270 }} />
          {chip(fSla === "VERMELHO", "Atrasadas", nSla("VERMELHO"), () => setFSla(fSla === "VERMELHO" ? "" : "VERMELHO"), COR_SLA.VERMELHO)}
          {chip(fSla === "AMARELO", "Atenção", nSla("AMARELO"), () => setFSla(fSla === "AMARELO" ? "" : "AMARELO"), COR_SLA.AMARELO)}
          {chip(fSla === "VERDE", "No prazo", nSla("VERDE"), () => setFSla(fSla === "VERDE" ? "" : "VERDE"), COR_SLA.VERDE)}
          {chip(fFalta === "CANDS", "Sem candidatos", doColaborador.filter(semCands).length, () => setFFalta(fFalta === "CANDS" ? "" : "CANDS"))}
          {!fr && chip(fFalta === "RESP", "Sem responsável", doColaborador.filter(semResp).length, () => setFFalta(fFalta === "RESP" ? "" : "RESP"))}
          {filtrando && (
            <button
              className="lnk"
              style={{ color: "var(--ac)", fontSize: 13 }}
              onClick={() => {
                setQv("");
                setFSla("");
                setFFalta("");
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
        <div className="panel scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Vaga</th>
                <th>Tomador</th>
                <th>Andamento</th>
                <th>Responsável</th>
                <th>Posições</th>
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((v) => (
                  <tr
                    key={v.id}
                    className="c"
                    onClick={() => {
                      setVd(v.id);
                      go("vaga");
                    }}
                  >
                    <td>
                      <b>{v.funcao}</b>
                      <br />
                      <small className="mut">
                        #{v.numero}
                        {vagaEncerradaRh(v.status) ? " · encerrada (aguardando o supervisor confirmar)" : ATIVAS.includes(v.status) ? "" : " · encerrada"}
                      </small>
                      {v.link && (
                        <a href={v.link} target="_blank" rel="noopener noreferrer" title={v.link} onClick={(e) => e.stopPropagation()} style={{ display: "block", width: "fit-content", color: "var(--ac)", fontSize: 12, fontWeight: 700, marginTop: 2 }}>
                          🔗 Abrir documento
                        </a>
                      )}
                      {v.colaboradorAtualNome && (
                        <small className="uz-manter-cor subst">Substitui: {v.colaboradorAtualNome}</small>
                      )}
                      {v.sla && (
                        <div style={{ marginTop: 4 }}>
                          <SlaSelo sla={v.sla} compacto />
                        </div>
                      )}
                    </td>
                    <td>{v.postoNome || "—"}</td>
                    <td>
                      <Andamento lista={andamento(v)} total={v.candidatos} aberta={aberta(v)} nomeEtapa={nomeEtapa} />
                    </td>
                    <td>
                      <select style={{ minWidth: 140 }} aria-label="Responsável" value={v.rhResponsavelId ?? ""} onClick={(e) => e.stopPropagation()} onChange={(e) => setResp(v.id, e.target.value)}>
                        <option value="">{v.rhResponsavelId ? "—" : v.rhResponsavelNome ? `${v.rhResponsavelNome} (escolher)` : "—"}</option>
                        {membros.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nome}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{v.posicoes || 1}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="mut">
                    {filtrando ? "Nenhuma vaga com esses filtros." : fr ? "Nenhuma vaga com este colaborador. Use “Nova vaga” ou troque o responsável de uma vaga existente." : "Nenhuma vaga em andamento."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="panel scroll">
          <h2>Rendimento por colaborador</h2>
          <table className="tbl">
            <thead>
              <tr>
                <th>Colaborador</th>
                <th>Vagas</th>
                <th>Candidatos</th>
                <th>Contratações</th>
                <th>Conversão</th>
                <th>Tempo médio</th>
              </tr>
            </thead>
            <tbody>
              {membros.map((x) => {
                const r = met(x.id);
                return (
                  <tr key={x.id} className="c" style={fr === x.id ? { background: "var(--acs)" } : undefined} onClick={() => setFr(x.id)}>
                    <td>
                      <b>{x.nome}</b>
                    </td>
                    <td>{r.vs}</td>
                    <td>{r.cs}</td>
                    <td>{r.h}</td>
                    <td>{r.conv}%</td>
                    <td>{r.tm == null ? "—" : `${r.tm} dias`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mut" style={{ fontSize: 12, margin: "10px 0 0" }}>
            Conversão = contratações ÷ candidatos das vagas do colaborador. Os números se atualizam sozinhos conforme o funil é movimentado.
          </p>
        </div>
      </>
    );
  };

  const oiBox = (v: VagaRecrutamento) => {
    const achado = acharCombinado(ordens, v.postoNome, v.funcao);
    const k = (t: string) => (
      <>
        <small className="mut">{t}</small>
        <br />
      </>
    );
    return (
      <div className="panel">
        <h2>Combinado com o tomador</h2>
        {achado ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
              <div>
                {k("Salário")}
                <b>{achado.posto.salario || "—"}</b>
              </div>
              <div>
                {k("Escala / horário")}
                <b>{achado.posto.escala || "—"}</b>
              </div>
              <div>
                {k("Benefícios")}
                <b>{achado.posto.beneficios || "—"}</b>
              </div>
            </div>
            <p style={{ margin: "12px 0 0" }}>
              <button className="btn" onClick={() => setOrdemVer(achado.ordem.id)}>
                Abrir ordem de implantação
              </button>{" "}
              {achado.ordem.pdf && (
                <button className="btn p" onClick={() => baixarPdf(achado.ordem)}>
                  Baixar PDF
                </button>
              )}
            </p>
          </>
        ) : (
          <>
            <span className="mut">Nenhuma ordem de implantação cadastrada para este condomínio e cargo.</span>{" "}
            <button className="btn" onClick={() => setOrdemForm("nova")}>
              Cadastrar ordem
            </button>
          </>
        )}
      </div>
    );
  };

  const telaVaga = () => {
    const v = vagas.find((x) => x.id === vd);
    if (!v) return telaVagas();
    const L = cands.filter((c) => c.vagaId === v.id);
    return (
      <>
        <div className="top">
          <div>
            <button className="btn" onClick={() => go("vagas")}>
              ‹ Voltar às vagas
            </button>
            <h1 style={{ marginTop: 12 }}>{v.funcao}</h1>
            <FaixaSubstituicao nome={v.colaboradorAtualNome} grande />
            <span className="mut">
              {v.postoNome || "—"} · {v.area || "—"} · Gestor: {v.gestor || v.solicitanteNome || "—"} · {v.local || v.postoNome || "—"} · Responsável: {v.rhResponsavelNome || "—"} · {v.posicoes || 1} posição(ões) · #{v.numero}
            </span>
            {v.link && (
              <div className="bar" style={{ marginTop: 10 }}>
                <a className="btn" href={v.link} target="_blank" rel="noopener noreferrer" title={v.link}>
                  🔗 Abrir documento
                </a>
                <button className="btn" onClick={() => copiarLink(v.link!)}>
                  Copiar link
                </button>
              </div>
            )}
          </div>
          <div className="bar">
            <button
              className="btn"
              onClick={() => {
                setFv(v.id);
                go("funil");
              }}
            >
              Ver no funil
            </button>
            <button className="btn" onClick={() => navigate(`/rh/vagas?id=${v.id}`)}>
              Gestão de vagas
            </button>
            <button className="btn p" disabled={!ATIVAS.includes(v.status)} onClick={() => setNovoC(true)}>
              + Candidato
            </button>
          </div>
        </div>
        <div className="stats">
          {opcoes?.statusContato.map((s) =>
            v.porStatusContato?.[s.valor] ? (
              <div key={s.valor} className="st">
                <b style={{ color: CORES_CONTATO[s.valor] }}>{v.porStatusContato[s.valor]}</b>
                <span>{s.rotulo}</span>
              </div>
            ) : null,
          )}
        </div>
        {oiBox(v)}
        <div className="panel scroll">
          <h2>Candidatos triados ({L.length})</h2>
          <table className="tbl">
            <thead>
              <tr>
                <th>Candidato</th>
                <th>Status de contato</th>
                <th>Etapa no funil</th>
                <th>Origem</th>
                <th>Última atualização</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <b>{c.nome}</b>
                      <br />
                      {linkWhats(c.telefone) ? (
                        <a href={linkWhats(c.telefone)!} target="_blank" rel="noreferrer" title="Abrir no WhatsApp" style={{ color: "var(--ok)", fontSize: 12, fontWeight: 700 }}>
                          {c.telefone}
                        </a>
                      ) : (
                        <small className="mut">{c.telefone}</small>
                      )}
                    </td>
                    <td>
                      <select
                        aria-label={`Status de contato de ${c.nome}`}
                        style={{ minWidth: 170, fontWeight: 700, color: CORES_CONTATO[c.statusContato] }}
                        value={c.statusContato}
                        onChange={(e) => setStatus(c.id, e.target.value as StatusContato)}
                      >
                        {opcoes?.statusContato.map((s) => (
                          <option key={s.valor} value={s.valor}>
                            {s.rotulo}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span className="pill">{nomeEtapa(c.etapa)}</span>
                    </td>
                    <td>{c.origem || "—"}</td>
                    <td>{ago(c.diasSemAtualizar)}</td>
                    <td>
                      <button className="btn" onClick={() => setFicha(c.id)}>
                        Abrir ficha
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="mut">
                    Nenhum candidato triado para esta vaga ainda. Use “+ Candidato”.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const telaOrdens = () => {
    const t = semAcento(qo);
    const L = ordens.filter((o) => !t || semAcento(o.tomador).includes(t));
    return (
      <>
        <div className="top">
          <div>
            <h1>Ordens de implantação</h1>
            <span className="mut">Tudo o que foi combinado com cada condomínio: salário, escala, benefícios e regras do posto.</span>
          </div>
          <div className="bar">
            <input placeholder="Buscar condomínio" value={qo} onChange={(e) => setQo(e.target.value)} aria-label="Buscar" />
            <button className="btn p" onClick={() => setOrdemForm("nova")}>
              + Subir ordem
            </button>
          </div>
        </div>
        <div className="panel scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Condomínio (tomador)</th>
                <th>Status</th>
                <th>Início</th>
                <th>Postos</th>
                <th>Contato</th>
                <th>PDF</th>
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((o) => (
                  <tr key={o.id} className="c" onClick={() => setOrdemVer(o.id)}>
                    <td>
                      <b>{o.tomador}</b>
                      <br />
                      <small className="mut">{o.endereco}</small>
                    </td>
                    <td>
                      <span className="pill">{o.status}</span>
                    </td>
                    <td>{o.inicio ? dmy(o.inicio) : "—"}</td>
                    <td>
                      {o.postos.map((p, i) => (
                        <div key={i}>
                          {p.quantidade}× {p.cargo}
                        </div>
                      ))}
                    </td>
                    <td>
                      {o.contato || "—"}
                      <br />
                      <small className="mut">{o.telefone}</small>
                    </td>
                    <td>
                      {o.pdf ? (
                        <button
                          className="btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            baixarPdf(o);
                          }}
                        >
                          Baixar
                        </button>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="mut">
                    Nenhuma ordem encontrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const telaCands = () => (
    <>
      <div className="top">
        <h1>Candidatos</h1>
        {tools()}
      </div>
      <label className="mut" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, marginBottom: 10 }}>
        <input type="checkbox" style={{ width: "auto" }} checked={encerradas} onChange={(e) => setEncerradas(e.target.checked)} />
        incluir vagas encerradas
      </label>
      <div className="panel scroll">
        <table className="tbl">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Vaga</th>
              <th>Etapa</th>
              <th>Origem</th>
              <th>Avaliação</th>
              <th>Última atualização</th>
            </tr>
          </thead>
          <tbody>
            {filt.length ? (
              filt.map((c) => (
                <tr key={c.id} className="c" onClick={() => setFicha(c.id)}>
                  <td>
                    <b>{c.nome}</b>
                    <br />
                    <StatusCandidato valor={c.statusContato} rotulo={nomeStatus(c.statusContato)} />
                  </td>
                  <td>{c.vaga ? rotuloVaga(c.vaga) : "—"}</td>
                  <td>
                    <span className="pill">{nomeEtapa(c.etapa)}</span>
                  </td>
                  <td>{c.origem || "—"}</td>
                  <td style={{ color: "var(--wn)" }}>{estrelas(c.avaliacao)}</td>
                  <td>{ago(c.diasSemAtualizar)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="mut">
                  Nenhum candidato.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );

  // ---- Banco de talentos (perfis sem interesse) ----
  const telaBanco = () => {
    const t = semAcento(qb.trim());
    const d = qb.replace(/\D/g, "");
    const L = banco.filter(
      (p) =>
        !t ||
        semAcento([p.nome, p.email ?? "", ...p.recusas.map((r) => r.vaga)].join(" ")).includes(t) ||
        (d.length >= 4 && p.telefone.replace(/\D/g, "").includes(d)),
    );
    return (
      <>
        <div className="top">
          <div>
            <h1>Banco de talentos</h1>
            <span className="mut">Quem ficou com o status “Sem interesse” em alguma vaga entra aqui sozinho.</span>
          </div>
          <div className="bar">
            <input placeholder="Buscar nome, cargo ou telefone" value={qb} onChange={(e) => setQb(e.target.value)} aria-label="Buscar no banco de talentos" style={{ minWidth: 250 }} />
          </div>
        </div>
        <div className="panel scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Nome</th>
                <th>Sem interesse em</th>
                <th>Desde</th>
                <th>Origem</th>
                <th>Avaliação</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {L.length ? (
                L.map((p) => {
                  const w = linkWhats(p.telefone);
                  return (
                    <tr key={p.id}>
                      <td>
                        <b>{p.nome}</b>
                        <br />
                        {w ? (
                          <a href={w} target="_blank" rel="noreferrer" title="Abrir no WhatsApp" style={{ color: "var(--ok)", fontSize: 12, fontWeight: 700 }}>
                            {p.telefone}
                          </a>
                        ) : (
                          <small className="mut">{p.telefone || p.email || "—"}</small>
                        )}
                        {p.reprovacoes.length > 0 && (
                          <small style={{ display: "block", color: "var(--rd)", fontWeight: 700, maxWidth: 260 }}>
                            ⚠️ {p.reprovacoes[0].etapaNome}: {p.reprovacoes[0].motivo || "motivo não informado"}
                          </small>
                        )}
                      </td>
                      <td>
                        {p.recusas.map((r) => (
                          <div key={r.candidaturaId}>{r.vaga}</div>
                        ))}
                        {p.emAndamento.length > 0 && <small style={{ color: "var(--ok)", fontWeight: 700 }}>Em andamento em: {p.emAndamento.map((x) => x.vaga).join(" · ")}</small>}
                      </td>
                      <td>{dataHoraBr(p.recusas[0].em).slice(0, 10)}</td>
                      <td>{p.origem || "—"}</td>
                      <td style={{ color: "var(--wn)" }}>{estrelas(p.avaliacao)}</td>
                      <td>
                        <div className="bar" style={{ justifyContent: "flex-end" }}>
                          <button className="btn" onClick={() => setFicha(p.recusas[0].candidaturaId)}>
                            Abrir ficha
                          </button>
                          <button
                            className="btn p"
                            disabled={!vagasAtivas.length}
                            onClick={() => {
                              setPessoaNova({ id: p.id, nome: p.nome, telefone: p.telefone, email: p.email, origem: p.origem, candidaturas: p.recusas.length, reprovacoes: p.reprovacoes });
                              setNovoC(true);
                            }}
                          >
                            Colocar em outra vaga
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="mut">
                    {banco.length ? "Ninguém encontrado com essa busca." : "Ninguém sem interesse por enquanto."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  // ---- Modelos de e-mail (+ equipe) ----
  const [rasc, setRasc] = useState<Record<string, { assunto: string; corpo: string }>>({});
  const [msgModelos, setMsgModelos] = useState<string | null>(null);
  const salvarModelo = async (k: string) => {
    const r = rasc[k];
    if (!r) return;
    try {
      setModelos(await apiRecrutamento<Modelo[]>(`/modelos/${k}`, json("PUT", r)));
      setRasc((x) => {
        const n = { ...x };
        delete n[k];
        return n;
      });
      setMsgModelos("Modelo salvo.");
    } catch (e: any) {
      setMsgModelos(e.message);
    }
  };
  const restaurar = async (k: string) => {
    try {
      setModelos(await apiRecrutamento<Modelo[]>(`/modelos/${k}`, { method: "DELETE" }));
      setRasc((x) => {
        const n = { ...x };
        delete n[k];
        return n;
      });
      setMsgModelos("Modelo padrão restaurado.");
    } catch (e: any) {
      setMsgModelos(e.message);
    }
  };
  const salvarEmail = async () => {
    try {
      const r = await apiRecrutamento<{ emailDp: string }>("/config", json("PUT", { emailDp }));
      setEmailDp(r.emailDp);
      setMsgModelos("E-mail do DP salvo.");
    } catch (e: any) {
      setMsgModelos(e.message);
    }
  };
  const alternarMembro = async (id: string) => {
    if (!equipe) return;
    const atual = equipe.membros.map((m) => m.id);
    const nova = atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id];
    try {
      setEquipe(await apiRecrutamento<Equipe>("/equipe", json("PUT", { usuarios: nova })));
      carregarSemana();
    } catch (e: any) {
      setMsgModelos(e.message);
    }
  };
  const alternarAdmin = async (id: string) => {
    if (!equipe) return;
    const admins = equipe.admins.includes(id) ? equipe.admins.filter((x) => x !== id) : [...equipe.admins, id];
    try {
      setEquipe(await apiRecrutamento<Equipe>("/equipe", json("PUT", { usuarios: equipe.membros.map((m) => m.id), admins })));
    } catch (e: any) {
      setMsgModelos(e.message);
    }
  };

  const telaModelos = () => (
    <>
      <div className="top">
        <div>
          <h1>Modelos de e-mail</h1>
          <span className="mut">Mensagens padrão para o Departamento Pessoal e para os candidatos. Edite aqui e todos passam a usar o mesmo texto.</span>
        </div>
      </div>
      <div className="note">Os campos entre chaves são preenchidos sozinhos com os dados do candidato e da vaga: {"{nome} {cargo} {tomador} {local} {gestor} {inicio} {salario} {escala} {telefone} {email} {pendencias} {responsavel}"}</div>
      {msgModelos && <div className="note">{msgModelos}</div>}
      <div className="panel">
        <h2>E-mail do Departamento Pessoal</h2>
        <div className="bar">
          <input style={{ flex: 1 }} value={emailDp} onChange={(e) => setEmailDp(e.target.value)} aria-label="E-mail do DP" />
          <button className="btn p" onClick={salvarEmail}>
            Salvar
          </button>
        </div>
      </div>
      {modelos.map((t) => {
        const r = rasc[t.chave] ?? { assunto: t.assunto, corpo: t.corpo };
        return (
          <div key={t.chave} className="panel">
            <h2>{NOME_MODELO[t.chave] ?? t.nome}</h2>
            <div className="fl">
              <label>
                Assunto
                <input value={r.assunto} onChange={(e) => setRasc({ ...rasc, [t.chave]: { ...r, assunto: e.target.value } })} />
              </label>
              <label>
                Mensagem
                <textarea rows={14} value={r.corpo} onChange={(e) => setRasc({ ...rasc, [t.chave]: { ...r, corpo: e.target.value } })} />
              </label>
              <div className="bar">
                {rasc[t.chave] && (
                  <button className="btn p" onClick={() => salvarModelo(t.chave)}>
                    Salvar modelo
                  </button>
                )}
                <button className="btn" onClick={() => restaurar(t.chave)}>
                  Restaurar modelo padrão
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {equipe?.souAdmin && (
        <div className="panel">
          <h2>Equipe do recrutamento</h2>
          <p className="mut" style={{ margin: "0 0 10px", fontSize: 13 }}>
            Quem aparece como colaborador responsável (vagas, agenda) e nas colunas dos números da semana.
            {equipe.souMaster ? " “Administrador do Portal de RH” dá à pessoa do RH o mesmo poder do Administrador Master dentro do Portal de RH (aprovar vagas, abrir vagas e montar a equipe)." : ""}
          </p>
          <table className="tbl">
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>Na equipe</th>
                <th>Administrador do Portal de RH</th>
              </tr>
            </thead>
            <tbody>
              {equipe.possiveis.map((p) => (
                <tr key={p.id}>
                  <td>
                    <b>{p.nome}</b> <small className="mut">({p.perfil === "RH" ? "RH" : "Administrador Master"})</small>
                  </td>
                  <td>
                    <input type="checkbox" checked={equipe.membros.some((m) => m.id === p.id)} onChange={() => alternarMembro(p.id)} aria-label={`${p.nome} na equipe`} />
                  </td>
                  <td>
                    {p.perfil === "RH" ? (
                      <input
                        type="checkbox"
                        checked={equipe.admins.includes(p.id)}
                        disabled={!equipe.souMaster}
                        onChange={() => alternarAdmin(p.id)}
                        aria-label={`${p.nome} administrador do Portal de RH`}
                      />
                    ) : (
                      <span className="mut">sempre</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  const TELAS: Record<Vista, () => ReactNode> = {
    painel: telaPainel,
    numeros: telaNumeros,
    agenda: telaAgenda,
    rh: telaRh,
    funil: telaFunil,
    vagas: telaVagas,
    vaga: telaVaga,
    ordens: telaOrdens,
    cands: telaCands,
    banco: telaBanco,
    vt: () => <TelaVt Janela={Camada} aoAbrirFicha={setFicha} />,
    modelos: telaModelos,
  };
  const itens: [Vista, string, ReactNode?][] = [
    ["painel", "Painel"],
    ["numeros", "Números da semana"],
    ["agenda", "Agenda", resumo?.pendentesHoje || ""],
    ["rh", "Eventos de RH", resumo?.proximosEventos.length || ""],
    ["funil", "Funil"],
    ["vagas", "Vagas", vagasAtivas.length],
    ["ordens", "Ordens de implantação", ordens.length],
    ["cands", "Candidatos", cands.length],
    ["banco", "Banco de talentos", banco.length || ""],
    ["vt", "Solicitação de VT"],
    ["modelos", "Modelos de e-mail"],
  ];
  const ordemAberta = ordens.find((o) => o.id === ordemVer) ?? null;
  const tomadores = [...new Set([...vagas.map((v) => v.postoNome).filter(Boolean), ...ordens.map((o) => o.tomador)])];

  return (
    <TemaCtx.Provider value={tema}>
      <div className="ut app" data-theme={tema}>
        <aside>
          <div className="logo">
            <img src={logoTalentos} alt="Grupo Ulrik Segurança & Serviços" />
          </div>
          <div className="sub">Talentos · Recrutamento e Seleção</div>
          <nav>
            {itens.map(([v, n, b]) => (
              <button key={v} className={view === v || (v === "vagas" && view === "vaga") ? "on" : ""} onClick={() => go(v)}>
                {n}
                <small>{b ?? ""}</small>
              </button>
            ))}
          </nav>
          <div className="me">
            <div className="usr">
              <div className="av" aria-hidden="true">
                {iniciais(nomeLogado)}
              </div>
              <div>
                <small>
                  <span className="on-dot" />
                  Conectado(a) como
                </small>
                <b>{nomeLogado}</b>
                <small>{perfil === "RH" ? (equipe?.souAdmin ? "RH · Administrador(a) do portal" : "Recursos Humanos · R&S") : "Administrador Master"}</small>
              </div>
            </div>
            <button className="lnk" onClick={() => setTema(getTema() === "claro" ? "escuro" : "claro")}>
              {tema === "light" ? "🌙 Tema escuro" : "☀️ Tema claro"}
            </button>
            <button className="lnk" onClick={() => navigate("/inicio")}>
              ‹ Voltar ao Uzellar
            </button>
          </div>
        </aside>
        <main>
          {erro && (
            <div className="note w" style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <span>{erro}</span>
              <button className="lnk" style={{ color: "var(--wn)" }} onClick={() => setErro(null)}>
                ✕
              </button>
            </div>
          )}
          {!opcoes ? <p className="mut">Carregando...</p> : TELAS[view]()}
        </main>
      </div>

      {createPortal(
        <div className="ut toasts" data-theme={tema} aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="toast" role="alert">
              <div>
                <b>{t.titulo}</b>
                <br />
                {t.texto}
              </div>
              <button className="btn" aria-label="Fechar aviso" onClick={() => setToasts((l) => l.filter((x) => x.id !== t.id))}>
                ✕
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}

      {convite && (
        <ConviteJanela
          e={convite}
          aoFechar={() => setConvite(null)}
          aoEnviar={() => {
            setToasts((l) => [...l, { id: `conv-${Date.now()}`, titulo: "Convite enviado", texto: `O Google Agenda enviou o convite de ${convite.candidatoNome || convite.titulo}.` }]);
            setConvite(null);
            carregarAgenda();
          }}
        />
      )}
      {texto && <TextoEntrevista e={texto} aoFechar={() => setTexto(null)} />}
      {remarcar && (
        <RemarcarJanela
          e={remarcar}
          aoFechar={() => setRemarcar(null)}
          aoSalvar={(d) => {
            setRemarcar(null);
            setAd(d);
            carregarAgenda();
            carregarResumo();
          }}
        />
      )}
      {ficha && opcoes && <Ficha id={ficha} opcoes={opcoes} equipe={equipe} aoFechar={() => setFicha(null)} aoMudar={aoMudar} />}
      {moverJ && opcoes && (
        <MoverJanela
          id={moverJ.id}
          destino={moverJ.destino}
          opcoes={opcoes}
          aoFechar={() => setMoverJ(null)}
          aoMovido={() => {
            setMoverJ(null);
            aoMudar();
          }}
        />
      )}
      {novoC && opcoes && (
        <NovoCandidato
          vagas={vagasAtivas}
          opcoes={opcoes}
          vagaInicial={view === "vaga" ? vd : view === "banco" ? "" : fv}
          pessoaInicial={pessoaNova}
          aoFechar={() => {
            setNovoC(false);
            setPessoaNova(null);
          }}
          aoCriar={(id) => {
            setNovoC(false);
            setPessoaNova(null);
            aoMudar();
            setFicha(id);
          }}
        />
      )}
      {novaV && (
        <NovaVaga
          equipe={equipe}
          responsavel={fr}
          aoFechar={() => setNovaV(false)}
          aoCriar={() => {
            setNovaV(false);
            carregarTudo();
          }}
        />
      )}
      {novoE && (
        <AgendaForm
          tipo={novoE}
          equipe={equipe}
          inicial={{ data: novoE === "COMPROMISSO" ? ad : undefined, responsavelId: novoE === "COMPROMISSO" ? fa : undefined, categoria: (fc || undefined) as CategoriaEvento | undefined }}
          aoFechar={() => setNovoE(null)}
          aoSalvar={(data) => {
            if (novoE === "COMPROMISSO") setAd(data);
            setNovoE(null);
            carregarAgenda();
            carregarEventos();
            carregarResumo();
          }}
        />
      )}
      {ordemAberta && !ordemForm && (
        <OrdemVer
          o={ordemAberta}
          vagas={vagas}
          aoFechar={() => setOrdemVer(null)}
          aoEditar={() => setOrdemForm(ordemAberta)}
          aoExcluir={async () => {
            try {
              await apiRecrutamento(`/ordens/${ordemAberta.id}`, { method: "DELETE" });
              setOrdemVer(null);
              carregarOrdens();
            } catch (e: any) {
              setErro(e.message);
            }
          }}
        />
      )}
      {ordemForm && (
        <OrdemForm
          ordem={ordemForm === "nova" ? null : ordemForm}
          tomadores={tomadores}
          aoFechar={() => setOrdemForm(null)}
          aoSalvar={(id) => {
            setOrdemForm(null);
            setOrdemVer(id);
            carregarOrdens();
          }}
        />
      )}
    </TemaCtx.Provider>
  );
}

