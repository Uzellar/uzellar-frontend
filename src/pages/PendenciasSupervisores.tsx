import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import NavAdmin from "../components/NavAdmin";
import Icone from "../components/Icone";
import { API_URL, authHeaders } from "../lib/api";
import { CORES, FONTES, STATUS, SUPERFICIE, corDoTom, estiloBotaoAcao, estiloBotaoNeutro, type TomStatus } from "../theme";
import {
  ROTULO_AREA,
  ROTULO_TIPO,
  SITUACOES,
  apiSupervisao,
  dataBr,
  dataHoraBr,
  hojeBr,
  segundaDaSemana,
  situacao,
  somarDiasBr,
  type Area,
  type CartaoSupervisor,
  type Categoria,
  type ConfigSupervisor,
  type Painel,
  type Pendencia,
  type StatusPendencia,
} from "../lib/supervisao";

// Pendências dos supervisores (12/2026) — só Administrador Master.
// Mostra quem está em dia, quem deixou atividades pendentes e quem já foi
// cobrado/orientado. "Tratada" (conversado/orientado) NÃO é "regularizada".

type Periodo = "semana" | "semanaPassada" | "mes" | "personalizado";

const campo: CSSProperties = {
  height: 38,
  padding: "0 10px",
  borderRadius: 10,
  border: "1px solid rgba(255,255,255,0.12)",
  background: SUPERFICIE.cartaoElevado,
  color: CORES.texto,
  fontSize: 14,
  width: "100%",
  minWidth: 0,
};

function intervalo(p: Periodo, de: string, ate: string) {
  const hoje = hojeBr();
  if (p === "semana") return { de: segundaDaSemana(hoje), ate: hoje };
  if (p === "semanaPassada") {
    const seg = somarDiasBr(segundaDaSemana(hoje), -7);
    return { de: seg, ate: somarDiasBr(seg, 6) };
  }
  if (p === "mes") return { de: `${hoje.slice(0, 8)}01`, ate: hoje };
  return { de, ate };
}

function Selo({ tom, children }: { tom: TomStatus; children: ReactNode }) {
  const c = corDoTom(tom);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: c.suave, color: c.texto, whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

function Indicador({ rotulo, valor, tom, onClick }: { rotulo: string; valor: number; tom: TomStatus; onClick?: () => void }) {
  const c = corDoTom(tom);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={{ textAlign: "left", background: SUPERFICIE.cartao, borderRadius: 14, padding: "12px 14px", border: "none", cursor: onClick ? "pointer" : "default", minWidth: 0 }}
    >
      <p style={{ margin: 0, fontSize: 12, color: "#a1a1aa", lineHeight: 1.3 }}>{rotulo}</p>
      <p style={{ margin: "4px 0 0", fontSize: 26, fontWeight: 800, color: valor > 0 ? c.texto : "#e4e4e7", fontFamily: FONTES.titulo }}>{valor}</p>
    </button>
  );
}

// Um item do cartão do supervisor: em aberto (vermelho = sem tratativa,
// amarelo = já tratada), regularizado ou em dia (verde).
function Item({ rotulo, cat, aplica = true }: { rotulo: string; cat: Categoria; aplica?: boolean }) {
  const n = cat.abertas;
  const tom: TomStatus = !aplica ? "neutro" : n > 0 ? (cat.semTratativa > 0 ? "atencao" : "pendente") : "concluido";
  const texto = !aplica ? "Não se aplica" : n > 0 ? `${n} em aberto` : cat.total > 0 ? "Regularizado" : "✓ Em dia";
  const c = corDoTom(tom);
  return (
    <div style={{ flex: 1, minWidth: 0, background: c.suave, borderRadius: 10, padding: "8px 8px" }}>
      <p style={{ margin: 0, fontSize: 11.5, color: "#a1a1aa" }}>{rotulo}</p>
      <p style={{ margin: "2px 0 0", fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.01em", color: c.texto }}>{texto}</p>
    </div>
  );
}

function CartaoSup({ s, onVer, onConfigurar }: { s: CartaoSupervisor; onVer: () => void; onConfigurar: () => void }) {
  const tom: TomStatus = s.situacao === "CONFIGURAR" ? "neutro" : s.situacao === "PENDENTE" ? (s.semTratativa > 0 ? "atencao" : "pendente") : "concluido";
  const rotulo =
    s.situacao === "CONFIGURAR" ? "Falta configurar" : s.situacao === "EM_DIA" ? "Cumpriu tudo" : s.situacao === "REGULARIZADO" ? "Tudo regularizado" : `${s.abertas} em aberto`;
  return (
    <div style={{ background: SUPERFICIE.cartao, borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CORES.texto, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.nome}</p>
          <p style={{ margin: "2px 0 0", fontSize: 12, color: "#a1a1aa" }}>
            {s.area ? ROTULO_AREA[s.area] : "Área não definida"} · {s.condominios} condomínio{s.condominios === 1 ? "" : "s"}
            {s.usaVeiculo ? " · usa veículo" : ""}
          </p>
        </div>
        <Selo tom={tom}>{rotulo}</Selo>
      </div>
      {s.configurado ? (
        <>
          <div style={{ display: "flex", gap: 6 }}>
            <Item rotulo="Visitas" cat={s.visitas} aplica={s.area !== "LIMPEZA"} />
            <Item rotulo="Confirmação" cat={s.confirmacoes} />
            <Item rotulo="Mapa de ronda" cat={s.mapas} aplica={s.usaVeiculo} />
          </div>
          {s.total > 0 && (
            <p style={{ margin: 0, fontSize: 12, color: "#a1a1aa" }}>
              <span style={{ color: STATUS.atencaoTexto }}>{s.semTratativa} sem tratativa</span> · <span style={{ color: STATUS.pendenteTexto }}>{s.tratadas} tratada{s.tratadas === 1 ? "" : "s"}</span> ·{" "}
              <span style={{ color: STATUS.concluidoTexto }}>{s.regularizadas} regularizada{s.regularizadas === 1 ? "" : "s"}</span>
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            {s.total > 0 && (
              <button type="button" onClick={onVer} style={{ ...estiloBotaoAcao, background: STATUS.acaoSuave, color: STATUS.acaoClaro, height: 34, padding: "0 14px", borderRadius: 10, fontSize: 13 }}>
                Ver pendências
              </button>
            )}
            <button type="button" onClick={onConfigurar} style={{ ...estiloBotaoNeutro, height: 34, padding: "0 12px", borderRadius: 10, fontSize: 13 }}>
              Ajustar
            </button>
          </div>
        </>
      ) : (
        <div>
          <p style={{ margin: "0 0 8px", fontSize: 13, color: "#a1a1aa" }}>Defina a área (Diurno, Noturno ou Limpeza) para o painel começar a acompanhar.</p>
          <button type="button" onClick={onConfigurar} style={{ ...estiloBotaoAcao, height: 34, padding: "0 14px", borderRadius: 10, fontSize: 13 }}>
            Configurar
          </button>
        </div>
      )}
    </div>
  );
}

function LinhaPendencia({ p, onAbrir }: { p: Pendencia; onAbrir: () => void }) {
  const st = situacao(p.status);
  return (
    <button
      type="button"
      onClick={onAbrir}
      style={{ width: "100%", textAlign: "left", background: SUPERFICIE.cartao, border: "none", borderRadius: 14, padding: "12px 14px", cursor: "pointer", display: "flex", gap: 12, alignItems: "center" }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: CORES.texto }}>{p.supervisorNome}</span>
          <span style={{ fontSize: 12, color: "#a1a1aa" }}>{dataBr(p.data)}</span>
          <Selo tom="acao">{ROTULO_TIPO[p.tipo]}</Selo>
        </div>
        <p style={{ margin: "4px 0 0", fontSize: 14, color: "#e4e4e7" }}>{p.descricao}</p>
        {(p.condominioNome || p.ultimaTratativa) && (
          <p style={{ margin: "3px 0 0", fontSize: 12, color: "#a1a1aa" }}>
            {p.condominioNome}
            {p.condominioNome && p.ultimaTratativa ? " · " : ""}
            {p.ultimaTratativa ? `Última tratativa: ${p.ultimaTratativa.usuarioNome}, ${dataHoraBr(p.ultimaTratativa.criadoEm)}` : ""}
          </p>
        )}
      </div>
      <Selo tom={st.tom}>{st.curto}</Selo>
    </button>
  );
}

export function Janela({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 60, display: "flex", justifyContent: "flex-end" }}>
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={titulo}
        style={{ width: "100%", maxWidth: 520, height: "100%", overflowY: "auto", background: "#0f0f11", borderLeft: "1px solid rgba(255,255,255,0.08)", padding: 20 }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 800, color: CORES.texto }}>{titulo}</p>
          <button type="button" onClick={onFechar} aria-label="Fechar" style={{ background: "transparent", border: "none", color: "#a1a1aa", cursor: "pointer" }}>
            <Icone nome="fechar" tamanho={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Detalhe({ id, onSalvo }: { id: string; onSalvo: () => void }) {
  const [p, setP] = useState<Pendencia | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusPendencia>("CONVERSADO");
  const [observacao, setObservacao] = useState("");
  const [dataConversa, setDataConversa] = useState(hojeBr());
  const [acompanharEm, setAcompanharEm] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(() => {
    apiSupervisao<Pendencia>(`/pendencias/${id}`, {}, "Não foi possível abrir a pendência.")
      .then((r) => {
        setP(r);
        setAcompanharEm(r.acompanharEm ?? "");
        setStatus(r.status === "IDENTIFICADA" ? "CONVERSADO" : r.status === "CONVERSADO" ? "ORIENTADO" : r.status);
      })
      .catch((e) => setErro(e.message));
  }, [id]);
  useEffect(carregar, [carregar]);

  const precisaObs = status === "CONVERSADO" || status === "ORIENTADO";
  const salvar = async () => {
    if (precisaObs && !observacao.trim()) return setErro("Escreva o que foi conversado ou orientado.");
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const r = await apiSupervisao<Pendencia>(
        `/pendencias/${id}/tratativas`,
        { method: "POST", body: JSON.stringify({ status, observacao: observacao.trim() || undefined, dataConversa: dataConversa || undefined, acompanharEm }) },
        "Não foi possível registrar a tratativa.",
      );
      setP(r);
      setObservacao("");
      setAviso(status === "REGULARIZADA" ? "Pendência marcada como regularizada." : "Tratativa registrada. A pendência continua em aberto até ser regularizada.");
      onSalvo();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  if (erro && !p) return <p style={{ color: STATUS.atencaoTexto, fontSize: 14 }}>{erro}</p>;
  if (!p) return <p style={{ color: "#a1a1aa", fontSize: 14 }}>Carregando...</p>;
  const st = situacao(p.status);
  const det = (p.detalhe ?? {}) as Record<string, any>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ background: SUPERFICIE.cartao, borderRadius: 14, padding: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
          <Selo tom="acao">{ROTULO_TIPO[p.tipo]}</Selo>
          <Selo tom={st.tom}>{st.curto}</Selo>
        </div>
        <p style={{ margin: "10px 0 0", fontSize: 15, color: CORES.texto, fontWeight: 700 }}>{p.descricao}</p>
        <dl style={{ margin: "10px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", fontSize: 13 }}>
          <dt style={{ color: "#a1a1aa" }}>Supervisor</dt>
          <dd style={{ margin: 0, color: CORES.texto }}>{p.supervisorNome}</dd>
          <dt style={{ color: "#a1a1aa" }}>Dia</dt>
          <dd style={{ margin: 0, color: CORES.texto }}>{dataBr(p.data)}</dd>
          {p.condominioNome && (
            <>
              <dt style={{ color: "#a1a1aa" }}>Condomínio</dt>
              <dd style={{ margin: 0, color: CORES.texto }}>{p.condominioNome}</dd>
            </>
          )}
          {Array.isArray(det.colaboradores) && det.colaboradores.length > 0 && (
            <>
              <dt style={{ color: "#a1a1aa" }}>Sem confirmação</dt>
              <dd style={{ margin: 0, color: CORES.texto }}>{(det.colaboradores as string[]).join(", ")}</dd>
            </>
          )}
          <dt style={{ color: "#a1a1aa" }}>Identificada em</dt>
          <dd style={{ margin: 0, color: CORES.texto }}>{dataHoraBr(p.identificadaEm)}</dd>
          {p.regularizadaEm && (
            <>
              <dt style={{ color: "#a1a1aa" }}>Regularizada em</dt>
              <dd style={{ margin: 0, color: STATUS.concluidoTexto }}>{dataHoraBr(p.regularizadaEm)}</dd>
            </>
          )}
          {p.acompanharEm && p.status !== "REGULARIZADA" && (
            <>
              <dt style={{ color: "#a1a1aa" }}>Acompanhar em</dt>
              <dd style={{ margin: 0, color: STATUS.pendenteTexto }}>{dataBr(p.acompanharEm)}</dd>
            </>
          )}
        </dl>
        {Array.isArray(det.condominios) && det.condominios.length > 0 && (
          <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
            <p style={{ margin: 0, fontSize: 13, color: "#a1a1aa" }}>Condomínios ({det.condominios.length})</p>
            {(det.condominios as { id: string; nome: string; colaboradores: string[]; total: number; comAtraso: number }[]).map((c) => {
              const falta = c.total - c.comAtraso;
              return (
                <div key={c.id} style={{ background: SUPERFICIE.cartaoElevado, borderRadius: 10, padding: "8px 10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: CORES.texto }}>{c.nome}</span>
                    <Selo tom={falta > 0 ? "atencao" : "pendente"}>{falta > 0 ? `${falta} sem confirmação` : "confirmado com atraso"}</Selo>
                  </div>
                  <p style={{ margin: "3px 0 0", fontSize: 12, color: "#a1a1aa" }}>{c.colaboradores.join(", ")}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ background: SUPERFICIE.cartao, borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: CORES.texto }}>Registrar tratativa</p>
        <div style={{ display: "grid", gap: 6 }}>
          {SITUACOES.map((o) => {
            const ativo = status === o.v;
            const c = corDoTom(o.tom);
            return (
              <label
                key={o.v}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "center",
                  padding: "9px 12px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontSize: 14,
                  color: CORES.texto,
                  background: ativo ? c.suave : "rgba(255,255,255,0.03)",
                  border: `1px solid ${ativo ? c.forte : "rgba(255,255,255,0.08)"}`,
                }}
              >
                <input type="radio" name="situacao" checked={ativo} onChange={() => setStatus(o.v)} style={{ accentColor: c.forte }} />
                {o.rotulo}
              </label>
            );
          })}
        </div>
        <label style={{ fontSize: 13, color: "#a1a1aa", display: "grid", gap: 4 }}>
          Observação {precisaObs ? "*" : ""}
          <textarea
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="O que foi conversado ou orientado"
            style={{ ...campo, height: "auto", padding: 10, resize: "vertical", fontFamily: "inherit" }}
          />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label style={{ fontSize: 13, color: "#a1a1aa", display: "grid", gap: 4 }}>
            Data da conversa
            <input type="date" value={dataConversa} onChange={(e) => setDataConversa(e.target.value)} style={campo} />
          </label>
          <label style={{ fontSize: 13, color: "#a1a1aa", display: "grid", gap: 4 }}>
            Data de acompanhamento
            <input type="date" value={acompanharEm} onChange={(e) => setAcompanharEm(e.target.value)} style={campo} />
          </label>
        </div>
        {status !== "REGULARIZADA" && status !== "IDENTIFICADA" && (
          <p style={{ margin: 0, fontSize: 12, color: STATUS.pendenteTexto }}>Conversar ou orientar não resolve a pendência: ela continua em aberto até ser marcada como regularizada.</p>
        )}
        {erro && <p style={{ margin: 0, fontSize: 13, color: STATUS.atencaoTexto }}>{erro}</p>}
        {aviso && <p style={{ margin: 0, fontSize: 13, color: STATUS.concluidoTexto }}>{aviso}</p>}
        <button type="button" onClick={salvar} disabled={salvando} style={{ ...estiloBotaoAcao, height: 42, borderRadius: 12, fontSize: 14, opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Registrando..." : "Registrar tratativa"}
        </button>
      </div>

      <div>
        <p style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 800, color: CORES.texto }}>Histórico</p>
        {!p.tratativas?.length ? (
          <p style={{ margin: 0, fontSize: 13, color: "#a1a1aa" }}>Nenhuma tratativa registrada ainda.</p>
        ) : (
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {p.tratativas.map((t) => {
              const s = situacao(t.status);
              return (
                <li key={t.id} style={{ background: SUPERFICIE.cartao, borderRadius: 12, padding: "10px 12px", borderLeft: `3px solid ${corDoTom(s.tom).forte}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: CORES.texto }}>{s.rotulo}</span>
                    <span style={{ fontSize: 12, color: "#a1a1aa" }}>{dataHoraBr(t.criadoEm)}</span>
                  </div>
                  {t.observacao && <p style={{ margin: "4px 0 0", fontSize: 13, color: "#e4e4e7", whiteSpace: "pre-wrap" }}>{t.observacao}</p>}
                  <p style={{ margin: "4px 0 0", fontSize: 12, color: "#a1a1aa" }}>
                    Por {t.usuarioNome}
                    {t.dataConversa ? ` · conversa em ${dataBr(t.dataConversa)}` : ""}
                    {t.acompanharEm ? ` · acompanhar em ${dataBr(t.acompanharEm)}` : ""}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function Configuracao({ onSalvo }: { onSalvo: () => void }) {
  const [lista, setLista] = useState<ConfigSupervisor[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<string | null>(null);
  useEffect(() => {
    apiSupervisao<ConfigSupervisor[]>("/config", {}, "Não foi possível carregar os supervisores.").then(setLista).catch((e) => setErro(e.message));
  }, []);
  const salvar = async (s: ConfigSupervisor, mudanca: Partial<ConfigSupervisor>) => {
    const novo = { ...s, ...mudanca };
    setSalvando(s.id);
    setErro(null);
    try {
      const r = await apiSupervisao<ConfigSupervisor>(
        `/config/${s.id}`,
        { method: "PUT", body: JSON.stringify({ area: novo.area, usaVeiculo: novo.usaVeiculo }) },
        "Não foi possível salvar.",
      );
      setLista((l) => (l ?? []).map((x) => (x.id === s.id ? r : x)));
      onSalvo();
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(null);
    }
  };
  if (!lista) return <p style={{ color: erro ? STATUS.atencaoTexto : "#a1a1aa", fontSize: 14 }}>{erro ?? "Carregando..."}</p>;
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p style={{ margin: 0, fontSize: 13, color: "#a1a1aa" }}>
        Supervisores do setor Privado. A área define quais confirmações de posto e qual meta de visitas são cobradas; "usa veículo" define quem é cobrado no mapa de ronda. Vale a partir dos próximos dias avaliados.
      </p>
      {erro && <p style={{ margin: 0, fontSize: 13, color: STATUS.atencaoTexto }}>{erro}</p>}
      {lista.length === 0 && <p style={{ margin: 0, fontSize: 14, color: "#a1a1aa" }}>Nenhum supervisor do setor Privado ativo.</p>}
      {lista.map((s) => (
        <div key={s.id} style={{ background: SUPERFICIE.cartao, borderRadius: 12, padding: 12, display: "grid", gap: 8, opacity: salvando === s.id ? 0.6 : 1 }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 800, color: CORES.texto }}>{s.nome}</p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["DIURNO", "NOTURNO", "LIMPEZA"] as Area[]).map((a) => {
              const ativo = s.area === a;
              return (
                <button
                  key={a}
                  type="button"
                  disabled={salvando === s.id}
                  onClick={() => salvar(s, { area: a })}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                    background: ativo ? STATUS.acaoSuave : "rgba(255,255,255,0.03)",
                    border: `1px solid ${ativo ? STATUS.acaoClaro : "rgba(255,255,255,0.12)"}`,
                    color: ativo ? "#fff" : "#a1a1aa",
                  }}
                >
                  {ROTULO_AREA[a]}
                </button>
              );
            })}
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: CORES.texto, cursor: "pointer" }}>
            <input type="checkbox" checked={s.usaVeiculo} disabled={salvando === s.id} onChange={(e) => salvar(s, { usaVeiculo: e.target.checked })} style={{ accentColor: STATUS.acao }} />
            Usa veículo (cobrar mapa de ronda)
          </label>
        </div>
      ))}
    </div>
  );
}

// Vindo do painel inicial (12/2026): ?de=&ate=&supervisor=&tipo= já abre
// com o mesmo período e os mesmos filtros do número que a pessoa tocou.
function filtrosDoEndereco() {
  const q = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const data = (n: string) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(n) ?? "") ? q.get(n)! : null);
  const tipo = q.get("tipo") ?? "";
  return { de: data("de"), ate: data("ate"), supervisor: q.get("supervisor") ?? "", tipo: ["VISITA_META", "CONFIRMACAO_POSTO", "MAPA"].includes(tipo) ? tipo : "" };
}

export default function PendenciasSupervisores() {
  const [inicial] = useState(filtrosDoEndereco);
  const [periodo, setPeriodo] = useState<Periodo>(inicial.de && inicial.ate ? "personalizado" : "semana");
  const [deP, setDeP] = useState(inicial.de ?? somarDiasBr(hojeBr(), -6));
  const [ateP, setAteP] = useState(inicial.ate ?? hojeBr());
  const [supervisorId, setSupervisorId] = useState(inicial.supervisor);
  const [condominioId, setCondominioId] = useState("");
  const [tipo, setTipo] = useState(inicial.tipo);
  const [maisFiltros, setMaisFiltros] = useState(false);
  const [status, setStatus] = useState("ABERTAS");
  const [painel, setPainel] = useState<Painel | null>(null);
  const [pendencias, setPendencias] = useState<Pendencia[] | null>(null);
  const [condominios, setCondominios] = useState<{ id: string; nome: string }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [aberta, setAberta] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  const listaRef = useRef<HTMLDivElement>(null);

  const { de, ate } = intervalo(periodo, deP, ateP);
  const consulta = useMemo(() => {
    const q = new URLSearchParams({ de, ate });
    if (supervisorId) q.set("supervisorId", supervisorId);
    if (condominioId) q.set("condominioId", condominioId);
    return q;
  }, [de, ate, supervisorId, condominioId]);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const q2 = new URLSearchParams(consulta);
      if (tipo) q2.set("tipo", tipo);
      if (status) q2.set("status", status);
      const pn = await apiSupervisao<Painel>(`/painel?${consulta}`, {}, "Não foi possível carregar o painel.");
      const ls = await apiSupervisao<{ itens: Pendencia[] }>(`/pendencias?${q2}`, {}, "Não foi possível carregar as pendências.");
      setPainel(pn);
      setPendencias(ls.itens);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, [consulta, tipo, status]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    fetch(`${API_URL}/api/condominios`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((l) => setCondominios((Array.isArray(l) ? l : []).map((c: any) => ({ id: c.id, nome: c.nome })).sort((a: any, b: any) => a.nome.localeCompare(b.nome, "pt-BR"))))
      .catch(() => undefined);
  }, []);

  const filtrarLista = (mud: { tipo?: string; status?: string; supervisorId?: string }) => {
    if (mud.tipo !== undefined) setTipo(mud.tipo);
    if (mud.status !== undefined) setStatus(mud.status);
    if (mud.supervisorId !== undefined) setSupervisorId(mud.supervisorId);
    setTimeout(() => listaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const ind = painel?.indicadores;
  const supervisorNome = painel?.supervisores.find((s) => s.id === supervisorId)?.nome;
  const filtrosAtivos = [supervisorId, condominioId, tipo, status !== "ABERTAS" ? "s" : ""].filter(Boolean).length;
  const temFiltro = !!(supervisorId || condominioId || tipo || status !== "ABERTAS");

  return (
    <div style={{ background: "#0a0a0a", minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2rem 1rem 6rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1080, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <div>
              <p className="uz-titulo" style={{ fontSize: 24, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>Pendências dos supervisores</p>
              <p style={{ fontSize: 13, color: "#a1a1aa", margin: "4px 0 0" }}>
                Metas de visita, confirmação de posto e mapa de ronda. Cada dia é avaliado às 7h do dia seguinte
                {painel ? ` — avaliado até ${dataBr(painel.avaliadoAte)}` : ""}.
              </p>
            </div>
            <button type="button" onClick={() => setConfig(true)} style={{ ...estiloBotaoNeutro, height: 38, padding: "0 14px", borderRadius: 10, fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Icone nome="ajustes" tamanho={16} /> Áreas e veículos
            </button>
          </div>

          {/* Filtros */}
          <div style={{ background: SUPERFICIE.cartao, borderRadius: 16, padding: 14, display: "grid", gap: 10 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(
                [
                  ["semana", "Esta semana"],
                  ["semanaPassada", "Semana passada"],
                  ["mes", "Este mês"],
                  ["personalizado", "Escolher datas"],
                ] as [Periodo, string][]
              ).map(([v, t]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setPeriodo(v)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: "pointer",
                    background: periodo === v ? STATUS.acaoSuave : "transparent",
                    border: `1px solid ${periodo === v ? STATUS.acaoClaro : "rgba(255,255,255,0.12)"}`,
                    color: periodo === v ? "#fff" : "#a1a1aa",
                  }}
                >
                  {t}
                </button>
              ))}
              <span style={{ fontSize: 13, color: "#a1a1aa", alignSelf: "center", margin: "0 auto 0 4px" }}>
                {dataBr(de)} a {dataBr(ate)}
              </span>
              <button type="button" onClick={() => setMaisFiltros((v) => !v)} aria-expanded={maisFiltros} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, border: "none", background: "transparent", color: STATUS.acaoClaro, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                <Icone nome="ajustes" tamanho={15} />
                {maisFiltros ? "Recolher filtros" : `Filtros${filtrosAtivos ? ` (${filtrosAtivos})` : ""}`}
              </button>
            </div>
            {(maisFiltros || periodo === "personalizado") && (
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
              {periodo === "personalizado" && (
                <>
                  <input type="date" aria-label="De" value={deP} max={ateP} onChange={(e) => setDeP(e.target.value)} style={campo} />
                  <input type="date" aria-label="Até" value={ateP} min={deP} onChange={(e) => setAteP(e.target.value)} style={campo} />
                </>
              )}
              {maisFiltros && (
                <>
              <select aria-label="Supervisor" value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)} style={campo}>
                <option value="">Todos os supervisores</option>
                {painel?.supervisores
                  .slice()
                  .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                {supervisorId && !painel?.supervisores.some((s) => s.id === supervisorId) && <option value={supervisorId}>Supervisor escolhido</option>}
              </select>
              <select aria-label="Condomínio" value={condominioId} onChange={(e) => setCondominioId(e.target.value)} style={campo}>
                <option value="">Todos os condomínios</option>
                {condominios.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <select aria-label="Tipo de pendência" value={tipo} onChange={(e) => setTipo(e.target.value)} style={campo}>
                <option value="">Todos os tipos</option>
                <option value="VISITA_META">Meta de visitas</option>
                <option value="CONFIRMACAO_POSTO">Confirmação de posto</option>
                <option value="MAPA">Mapa de ronda</option>
              </select>
              <select aria-label="Situação" value={status} onChange={(e) => setStatus(e.target.value)} style={campo}>
                <option value="ABERTAS">Em aberto (não regularizadas)</option>
                <option value="IDENTIFICADA">Sem tratativa</option>
                <option value="TRATADAS">Tratadas (conversado/orientado)</option>
                <option value="REGULARIZADA">Regularizadas</option>
                <option value="">Todas</option>
              </select>
                </>
              )}
            </div>
            )}
          </div>

          {erro && <p style={{ margin: 0, color: STATUS.atencaoTexto, fontSize: 14 }}>{erro}</p>}
          {carregando && !painel && <p style={{ margin: 0, color: "#a1a1aa", fontSize: 14 }}>Carregando... (a primeira vez pode levar alguns segundos)</p>}

          {ind && (
            <>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(min(46%, 200px), 1fr))", opacity: carregando ? 0.6 : 1 }}>
                <Indicador rotulo="Ainda não regularizadas" valor={ind.naoRegularizadas} tom="pendente" onClick={() => filtrarLista({ tipo: "", status: "ABERTAS" })} />
                <Indicador rotulo="Metas de visita não atingidas" valor={ind.metasNaoAtingidas} tom="atencao" onClick={() => filtrarLista({ tipo: "VISITA_META", status: "" })} />
                <Indicador rotulo="Confirmações não realizadas" valor={ind.confirmacoesNaoRealizadas} tom="atencao" onClick={() => filtrarLista({ tipo: "CONFIRMACAO_POSTO", status: "" })} />
                <Indicador rotulo="Mapas de ronda pendentes" valor={ind.mapasPendentes} tom="atencao" onClick={() => filtrarLista({ tipo: "MAPA", status: "" })} />
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", margin: "0 0 10px" }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CORES.texto }}>Supervisores</p>
                  <p style={{ margin: 0, fontSize: 13, color: "#a1a1aa" }}>
                    {ind.totalSupervisores} no total · {ind.cumpriram} {ind.cumpriram === 1 ? "cumpriu" : "cumpriram"} tudo · {ind.comPendencias} com pendência ·{" "}
                    <button type="button" onClick={() => filtrarLista({ tipo: "", status: "TRATADAS" })} style={{ padding: 0, border: "none", background: "transparent", color: STATUS.acaoClaro, font: "inherit", cursor: "pointer" }}>
                      {ind.tratadas} {ind.tratadas === 1 ? "tratada" : "tratadas"}
                    </button>
                  </p>
                </div>
                {painel.supervisores.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: "#a1a1aa" }}>Nenhum supervisor do setor Privado{condominioId ? " com esse condomínio liberado" : ""}.</p>
                ) : (
                  <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" }}>
                    {painel.supervisores.map((s) => (
                      <CartaoSup key={s.id} s={s} onVer={() => filtrarLista({ supervisorId: s.id, status: "ABERTAS", tipo: "" })} onConfigurar={() => setConfig(true)} />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div ref={listaRef} style={{ scrollMarginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CORES.texto }}>
                Pendências{supervisorNome ? ` — ${supervisorNome}` : ""} {pendencias ? <span style={{ color: "#a1a1aa", fontWeight: 600 }}>({pendencias.length})</span> : null}
              </p>
              {temFiltro && (
                <button
                  type="button"
                  onClick={() => {
                    setSupervisorId("");
                    setCondominioId("");
                    setTipo("");
                    setStatus("ABERTAS");
                  }}
                  style={{ background: "transparent", border: "none", color: STATUS.acaoClaro, fontSize: 13, cursor: "pointer" }}
                >
                  Limpar filtros
                </button>
              )}
            </div>
            {pendencias && pendencias.length === 0 && (
              <div style={{ background: STATUS.concluidoSuave, borderRadius: 14, padding: 16, color: STATUS.concluidoTexto, fontSize: 14 }}>Nenhuma pendência com esses filtros.</div>
            )}
            <div style={{ display: "grid", gap: 8, opacity: carregando ? 0.6 : 1 }}>
              {pendencias?.map((p) => (
                <LinhaPendencia key={p.id} p={p} onAbrir={() => setAberta(p.id)} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {aberta && (
        <Janela titulo="Pendência" onFechar={() => setAberta(null)}>
          <Detalhe id={aberta} onSalvo={carregar} />
        </Janela>
      )}
      {config && (
        <Janela
          titulo="Áreas e veículos"
          onFechar={() => {
            setConfig(false);
            carregar();
          }}
        >
          <Configuracao onSalvo={() => undefined} />
        </Janela>
      )}
    </div>
  );
}
