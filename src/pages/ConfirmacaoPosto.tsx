import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import NavAdmin from "../components/NavAdmin";
import { CORES, FONTES, STATUS } from "../theme";
import { normalizarBusca } from "../components/SeletorCondominio";
import {
  ABAS,
  CORES_STATUS,
  REGRAS,
  ROTULO_AREA,
  ROTULO_COBERTURA,
  ROTULO_MOTIVO_RESERVA,
  ROTULO_STATUS,
  apiPostos as apiPostosBase,
  corDoStatus,
  dataBr,
  dataHoraBr,
  diaDaSemana,
  hojeBrasilia,
  moeda,
  rotuloRegra,
  diasDaTurma,
  somarDias,
} from "../lib/postos";
import type { Aba, ApoioExtra, FtOpcao, LinhaColaborador, PostoResumo, ReservaOpcao, Status, TipoCobertura } from "../lib/postos";
import { ativarPush, estadoPush } from "../lib/anotacoes";
import { API_URL, authHeaders, ehAdminMaster } from "../lib/api";
import type { EstadoPush } from "../lib/anotacoes";
import Emoji, { limpo } from "../components/Emoji";

// Motivo da alteração (11/2026): ao mexer numa marcação já feita, a tela pede
// o motivo antes; ele vai junto em toda gravação de /registros até a janela
// fechar (o servidor recusa a alteração sem motivo e grava no histórico).
let motivoAlteracaoAtual: string | null = null;
function apiPostos<T>(caminho: string, opcoes: RequestInit = {}, erroPadrao?: string): Promise<T> {
  const metodo = (opcoes.method ?? "GET").toUpperCase();
  if (motivoAlteracaoAtual && caminho.startsWith("/registros") && (metodo === "POST" || metodo === "DELETE")) {
    const corpo = opcoes.body ? JSON.parse(String(opcoes.body)) : {};
    opcoes = { ...opcoes, body: JSON.stringify({ ...corpo, motivoAlteracao: motivoAlteracaoAtual }) };
  }
  return erroPadrao === undefined ? apiPostosBase<T>(caminho, opcoes) : apiPostosBase<T>(caminho, opcoes, erroPadrao);
}

// Confirmação de posto operacional (11/2026). O supervisor escolhe a aba
// (Diurno, Limpeza ou Noturno), o posto e confirma cada colaborador do
// plantão: verde = confirmado; vermelho = falta, recolhimento ou posto vago.

const CHAVE_ABA = "uzellar_posto_aba";

function lerAba(): Aba {
  try {
    const v = localStorage.getItem(CHAVE_ABA);
    if (v === "DIURNO" || v === "LIMPEZA" || v === "NOTURNO") return v;
  } catch {
    // sem armazenamento
  }
  return "DIURNO";
}

const estiloCampo = "w-full h-11 rounded-lg bg-white/5 border border-white/15 px-3 text-sm text-white outline-none focus:border-white/40";

// ---------------- janela (modal) ----------------

function Janela({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: ReactNode }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);
  return (
    <div
      onClick={onFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 12 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="uz-estoque"
        style={{
          background: CORES.superficie2,
          border: `1px solid ${CORES.borda}`,
          borderRadius: 16,
          width: "100%",
          maxWidth: 520,
          maxHeight: "92vh",
          overflowY: "auto",
          padding: 18,
          marginBottom: "env(safe-area-inset-bottom, 0px)",
          alignSelf: "center",
        }}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <p className="text-white font-bold m-0" style={{ fontSize: 17, fontFamily: FONTES.titulo }}>
            {titulo}
          </p>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="text-white/60 text-xl leading-none px-2">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Rotulo({ children }: { children: ReactNode }) {
  return <p className="text-xs text-white/60 mt-3 mb-1">{children}</p>;
}

// ---------------- aviso de notificações ----------------

// Avisos de posto sem confirmação (15 min depois do horário) chegam por
// notificação no celular. Some quando as notificações já estão ativas.
function AvisoNotificacoes() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    estadoPush().then(setEstado).catch(() => setEstado(null));
  }, []);

  if (estado === null || estado === "ativado") return null;

  const ativar = async () => {
    setOcupado(true);
    setErro(null);
    try {
      await ativarPush();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
      estadoPush().then(setEstado).catch(() => undefined);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 mb-3">
      <p className="text-sm font-bold text-white m-0"><Emoji>🔔 </Emoji>Avisos de posto sem confirmação</p>
      <p className="text-xs text-white/60 mt-1 mb-0">
        Ative as notificações neste aparelho para ser avisado quando um posto seu não for confirmado até 15 minutos depois do horário.
      </p>
      {estado === "bloqueado" && (
        <p className="text-xs text-amber-300 mt-2 mb-0">Bloqueadas neste navegador. Libere as notificações do Uzellar nas configurações do celular/navegador e volte aqui.</p>
      )}
      {estado === "instalar-iphone" && (
        <p className="text-xs text-amber-300 mt-2 mb-0">
          No iPhone, as notificações só funcionam com o Uzellar instalado: no Safari, toque em Compartilhar → “Adicionar à Tela de Início” e abra o Uzellar pelo ícone.
        </p>
      )}
      {estado === "sem-suporte" && <p className="text-xs text-amber-300 mt-2 mb-0">Este navegador não recebe notificações. Use o Chrome (Android/computador) ou o app instalado no iPhone.</p>}
      {estado === "desativado" && (
        <button type="button" disabled={ocupado} onClick={ativar} className="h-11 px-4 mt-2 rounded-lg bg-[#2563EB] text-white text-sm font-semibold disabled:opacity-40">
          {ocupado ? "Ativando..." : "Ativar notificações"}
        </button>
      )}
      {erro && <p className="text-xs text-red-400 mt-2 mb-0">{erro}</p>}
    </div>
  );
}

// ---------------- cobertura (falta / posto vago) ----------------

function EscolhaCobertura({
  data,
  postoId,
  faltouId,
  tipo,
  setTipo,
  reservaId,
  setReservaId,
  ftId,
  ftRotulo,
  setFt,
  nomeFree,
  setNomeFree,
  valorFree,
  setValorFree,
  outros,
  setOutros,
  tipos,
  titulo = "Quem cobriu?",
  ftFixo,
  setFtFixo,
}: {
  tipos?: TipoCobertura[];
  titulo?: string;
  ftFixo?: boolean;
  setFtFixo?: (v: boolean) => void;
  data: string;
  postoId: string;
  faltouId: string;
  tipo: TipoCobertura | null;
  setTipo: (t: TipoCobertura) => void;
  reservaId: string | null;
  setReservaId: (id: string) => void;
  ftId: string | null;
  ftRotulo: string;
  setFt: (id: string, rotulo: string) => void;
  nomeFree: string;
  setNomeFree: (v: string) => void;
  valorFree: string;
  setValorFree: (v: string) => void;
  outros: string;
  setOutros: (v: string) => void;
}) {
  const [reservas, setReservas] = useState<ReservaOpcao[] | null>(null);
  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<{ nome: string; vezes: number }[]>([]);
  const [buscaFt, setBuscaFt] = useState("");
  const [listaFt, setListaFt] = useState<FtOpcao[] | null>(null);
  const [ftMesmo, setFtMesmo] = useState(false);

  // FT: colegas do mesmo posto primeiro; pesquisa em todos os postos (inclusive Reserva Técnica).
  useEffect(() => {
    if (tipo !== "FT") return;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ data, postoId });
      if (buscaFt.trim()) q.set("q", buscaFt.trim());
      apiPostos<FtOpcao[]>(`/ft?${q.toString()}`)
        .then((l) => setListaFt(l.filter((x) => x.id !== faltouId)))
        .catch(() => setListaFt([]));
    }, 250);
    return () => clearTimeout(t);
  }, [tipo, buscaFt, data, postoId, faltouId]);

  useEffect(() => {
    if (tipo !== "RESERVA" || reservas) return;
    apiPostos<ReservaOpcao[]>(`/reserva?data=${data}`)
      .then(setReservas)
      .catch(() => setReservas([]));
  }, [tipo, reservas, data]);

  useEffect(() => {
    if (tipo !== "FREELANCER") return;
    const t = setTimeout(() => {
      apiPostos<{ nome: string; vezes: number }[]>(`/freelancers?q=${encodeURIComponent(nomeFree.trim())}`)
        .then(setSugestoes)
        .catch(() => setSugestoes([]));
    }, 250);
    return () => clearTimeout(t);
  }, [tipo, nomeFree]);

  const filtradas = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (reservas ?? []).filter((r) => !termo || normalizarBusca(r.nome).includes(termo));
  }, [reservas, busca]);

  const opcoes: { valor: TipoCobertura; rotulo: string }[] = [
    { valor: "RESERVA" as TipoCobertura, rotulo: "Reserva Técnica" },
    { valor: "FT" as TipoCobertura, rotulo: "FT" },
    { valor: "FREELANCER" as TipoCobertura, rotulo: "Freelancer" },
    { valor: "OUTROS" as TipoCobertura, rotulo: "Outros" },
    { valor: "INICIANTE" as TipoCobertura, rotulo: "Iniciante" },
  ].filter((o) => (tipos ? tipos.includes(o.valor) : o.valor !== "INICIANTE"));

  return (
    <>
      <Rotulo>{titulo}</Rotulo>
      <div className={`grid grid-cols-2 ${opcoes.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4"} gap-2`}>
        {opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            onClick={() => setTipo(o.valor)}
            className={`h-11 rounded-lg text-xs font-semibold border ${tipo === o.valor ? "bg-white/15 border-white/50 text-white" : "border-white/15 text-white/70"}`}
          >
            {o.rotulo}
          </button>
        ))}
      </div>

      {tipo === "RESERVA" && (
        <div className="mt-3">
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar na Reserva Técnica" className={estiloCampo} />
          <div className="mt-2 rounded-lg border border-white/10" style={{ maxHeight: 240, overflowY: "auto" }}>
            {reservas === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {reservas?.length === 0 && <p className="text-xs text-white/50 p-3 m-0">Ninguém na Reserva Técnica neste dia.</p>}
            {filtradas.map((r) => {
              const escolhido = r.id === reservaId;
              const ocupado = !!r.cobrindo && !escolhido;
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={ocupado}
                  onClick={() => setReservaId(r.id)}
                  className={`w-full text-left px-3 py-2 border-b border-white/5 ${escolhido ? "bg-emerald-500/15" : ""} ${ocupado ? "opacity-40" : ""}`}
                >
                  <span className="block text-sm text-white">
                    {escolhido ? "✓ " : ""}
                    {r.nome}
                  </span>
                  <span className="block text-[11px] text-white/50">
                    {ROTULO_AREA[r.area] ?? r.area} · {r.turno === "NOTURNO" ? "Noturno" : "Diurno"}
                    {r.horario ? ` · ${r.horario}` : ""}
                    {r.cobrindo ? ` · já cobrindo ${r.cobrindo}` : r.plantao === false ? " · de folga pela escala" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tipo === "FT" && (
        <div className="mt-3">
          <p className="text-[11px] text-white/50 m-0 mb-2">FT (folga trabalhada): colaborador deste posto, de outro posto ou da Reserva Técnica de outro plantão.</p>
          {ftId && (
            <div className="rounded-lg border px-3 py-2 mb-2 text-sm text-white" style={{ borderColor: "rgba(52,211,153,0.5)", background: "rgba(52,211,153,0.10)" }}>
              ✓ {ftRotulo}
            </div>
          )}
          {ftId && ftMesmo && setFtFixo && (
            <label className="flex items-start gap-2 rounded-lg border border-white/10 px-3 py-2 mb-2 text-xs text-white/80">
              <input type="checkbox" checked={!!ftFixo} onChange={(e) => setFtFixo(e.target.checked)} className="mt-0.5" />
              <span>
                {ftRotulo.replace(/ \(.*\)$/, "")} já é fixo(a) deste posto. Marcar como <b style={{ color: "#34d399" }}>Confirmado (verde)</b> em {dataBr(data)}?
              </span>
            </label>
          )}
          <input value={buscaFt} onChange={(e) => setBuscaFt(e.target.value)} placeholder="Pesquisar colaborador ou posto" className={estiloCampo} />
          <div className="mt-2 rounded-lg border border-white/10" style={{ maxHeight: 260, overflowY: "auto" }}>
            {listaFt === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {listaFt?.length === 0 && <p className="text-xs text-white/50 p-3 m-0">Ninguém encontrado.</p>}
            {listaFt?.map((c) => {
              const escolhido = c.id === ftId;
              const ocupado = !!c.cobrindo && !escolhido;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    setFt(c.id, `${c.nome} (${c.posto})`);
                    setFtMesmo(c.mesmoPosto);
                    setFtFixo?.(c.mesmoPosto);
                  }}
                  className={`w-full text-left px-3 py-2 border-b border-white/5 ${escolhido ? "bg-emerald-500/15" : ""} ${ocupado ? "opacity-40" : ""}`}
                >
                  <span className="block text-sm text-white">
                    {escolhido ? "✓ " : ""}
                    {c.nome}
                    {c.mesmoPosto && <span className="text-[10px] text-emerald-300 ml-2">plantão oposto</span>}
                  </span>
                  <span className="block text-[11px] text-white/50">
                    {c.posto} · {ROTULO_AREA[c.area] ?? c.area} · {c.turno === "NOTURNO" ? "Noturno" : "Diurno"}
                    {c.horario ? ` · ${c.horario}` : ""}
                    {c.cobrindo
                      ? ` · já cobrindo ${c.cobrindo}`
                      : c.situacao
                        ? ` · ${c.situacao} neste dia`
                        : c.plantao === false
                          ? " · de folga pela escala"
                          : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tipo === "INICIANTE" && (
        <p className="text-[11px] text-white/50 mt-2 mb-0">Informe abaixo o iniciante: ele assume o posto de vez a partir da data de início.</p>
      )}

      {tipo === "OUTROS" && (
        <div className="mt-3">
          <Rotulo>Descreva quem cobriu</Rotulo>
          <input value={outros} onChange={(e) => setOutros(e.target.value)} placeholder="Ex.: zelador do condomínio dobrou o turno" className={estiloCampo} maxLength={120} />
        </div>
      )}

      {tipo === "FREELANCER" && (
        <div className="mt-3">
          <input value={nomeFree} onChange={(e) => setNomeFree(e.target.value)} placeholder="Nome do freelancer" className={estiloCampo} maxLength={120} />
          {sugestoes.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {sugestoes
                .filter((s) => normalizarBusca(s.nome) !== normalizarBusca(nomeFree))
                .slice(0, 6)
                .map((s) => (
                  <button key={s.nome} type="button" onClick={() => setNomeFree(s.nome)} className="h-8 px-3 rounded-full border border-white/15 text-xs text-white/80">
                    {s.nome}
                  </button>
                ))}
            </div>
          )}
          {ehAdminMaster() && (
            <>
              <Rotulo>Valor da diária (opcional)</Rotulo>
              <input
                value={valorFree}
                onChange={(e) => setValorFree(e.target.value.replace(/[^\d,.]/g, ""))}
                placeholder="Ex.: 150,00"
                inputMode="decimal"
                className={estiloCampo}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}

function lerValor(texto: string): number | undefined | null {
  const t = texto.trim();
  if (!t) return undefined;
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function JanelaCobertura({
  linha,
  postoId,
  data,
  status,
  semCobertura = false,
  onFechar,
  onSalvo,
}: {
  linha: LinhaColaborador;
  postoId: string;
  data: string;
  status: "FALTA" | "VAGO" | "FERIAS";
  semCobertura?: boolean; // Reserva Técnica (12/2026): falta/férias da reserva não têm cobertura
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const r = linha.registro && linha.registro.status === status ? linha.registro : null;
  // "Sem cobertura" (registros antigos) não é mais opção: pede para escolher de novo.
  const [tipo, setTipo] = useState<TipoCobertura | null>(r?.coberturaTipo && r.coberturaTipo !== "SEM_COBERTURA" ? r.coberturaTipo : null);
  const [reservaId, setReservaId] = useState<string | null>(r?.coberturaTipo === "RESERVA" ? r.coberturaColaboradorId : null);
  const [ftId, setFtId] = useState<string | null>(r?.coberturaTipo === "FT" ? r.coberturaColaboradorId : null);
  const [ftRotulo, setFtRotulo] = useState(r?.coberturaTipo === "FT" ? r.coberturaNome ?? "" : "");
  const [ftFixo, setFtFixo] = useState(false);
  const [outros, setOutros] = useState(r?.coberturaTipo === "OUTROS" ? r.coberturaNome ?? "" : "");
  const [nomeFree, setNomeFree] = useState(r?.coberturaTipo === "FREELANCER" ? r.coberturaNome ?? "" : "");
  const [valorFree, setValorFree] = useState(r?.coberturaValor != null ? String(r.coberturaValor).replace(".", ",") : "");
  const [obs, setObs] = useState(r?.observacao ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setErro(null);
    if (semCobertura) {
      setSalvando(true);
      try {
        await apiPostos("/registros", {
          method: "POST",
          body: JSON.stringify({ colaboradorId: linha.id, data, status, ...(obs.trim() ? { observacao: obs.trim() } : {}) }),
        });
        onSalvo();
      } catch (e) {
        setErro((e as Error).message);
        setSalvando(false);
      }
      return;
    }
    if (!tipo) return setErro("Escolha quem cobriu.");
    if (tipo === "RESERVA" && !reservaId) return setErro("Escolha a pessoa da Reserva Técnica.");
    if (tipo === "FT" && !ftId) return setErro("Escolha o colaborador que fez a FT.");
    if (tipo === "OUTROS" && !outros.trim()) return setErro("Descreva quem cobriu.");
    if (tipo === "FREELANCER" && !nomeFree.trim()) return setErro("Informe o nome do freelancer.");
    const valor = tipo === "FREELANCER" && ehAdminMaster() ? lerValor(valorFree) : undefined;
    if (valor === null) return setErro("Valor da diária inválido.");
    setSalvando(true);
    try {
      await apiPostos("/registros", {
        method: "POST",
        body: JSON.stringify({
          colaboradorId: linha.id,
          data,
          status,
          coberturaTipo: tipo,
          ...(tipo === "RESERVA" ? { coberturaColaboradorId: reservaId } : {}),
          ...(tipo === "FT" ? { coberturaColaboradorId: ftId } : {}),
          ...(tipo === "OUTROS" ? { coberturaNome: outros.trim() } : {}),
          ...(tipo === "FREELANCER" ? { coberturaNome: nomeFree.trim(), ...(valor !== undefined ? { coberturaValor: valor } : {}) } : {}),
          ...(obs.trim() ? { observacao: obs.trim() } : {}),
        }),
      });
      if (tipo === "FT" && ftId && ftFixo) {
        // FT de quem já é fixo deste posto: fica Confirmado (verde) no dia (11/2026).
        await apiPostos("/registros", {
          method: "POST",
          body: JSON.stringify({ colaboradorId: ftId, data, status: "CONFIRMADO", motivoAlteracao: `FT cobrindo ${linha.nome}` }),
        }).catch(() => undefined);
      }
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={status === "FALTA" ? `Falta — ${linha.nome}` : status === "FERIAS" ? `Férias — ${linha.nome}` : `Posto vago — ${dataBr(data)}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        {status !== "VAGO"
          ? `${dataBr(data)} · ${ROTULO_AREA[linha.area] ?? linha.area}${linha.horario ? ` · ${linha.horario}` : ""}`
          : linha.substituiNome
            ? `No lugar de ${linha.substituiNome}.`
            : "Registre quem cobriu o posto neste dia."}
      </p>
      {semCobertura ? (
        <p className="text-[11px] text-white/50 mt-2 mb-0">Reserva Técnica não tem cobertura: fica registrado só {status === "FERIAS" ? "as férias" : status === "VAGO" ? "que a vaga está aberta" : "a falta"}.</p>
      ) : (
      <EscolhaCobertura
        data={data}
        postoId={postoId}
        faltouId={linha.id}
        tipo={tipo}
        setTipo={setTipo}
        reservaId={reservaId}
        setReservaId={setReservaId}
        ftId={ftId}
        ftRotulo={ftRotulo}
        ftFixo={ftFixo}
        setFtFixo={setFtFixo}
        setFt={(id, rotulo) => {
          setFtId(id);
          setFtRotulo(rotulo);
        }}
        outros={outros}
        setOutros={setOutros}
        nomeFree={nomeFree}
        setNomeFree={setNomeFree}
        valorFree={valorFree}
        setValorFree={setValorFree}
      />
      )}
      <Rotulo>Observação (opcional)</Rotulo>
      <textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} rows={2} className={`${estiloCampo} h-auto py-2`} />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : status === "FALTA" ? "Registrar falta" : status === "FERIAS" ? "Registrar férias" : semCobertura ? "Registrar vaga em aberto" : "Registrar cobertura"}
      </button>
    </Janela>
  );
}

// ---------------- Reserva Técnica: para qual posto foi ----------------

const MOTIVOS_RESERVA: { valor: string; rotulo: string }[] = [
  { valor: "FALTA", rotulo: "Falta" },
  { valor: "FERIAS", rotulo: "Férias" },
  { valor: "VAGA", rotulo: "Vaga aberta" },
  { valor: "TREINAMENTO", rotulo: "Treinamento" },
  { valor: "APOIO", rotulo: "Apoio extra" },
  { valor: "ATESTADO", rotulo: "Atestado" },
  { valor: "DEMITIDO", rotulo: "Demissão" },
];

// Ao confirmar alguém da Reserva Técnica: posto, motivo e (falta/férias) quem
// ela cobriu. O servidor marca a falta/férias da pessoa no posto, coberta pela
// Reserva, e deixa as duas marcações ligadas (11/2026).
function JanelaReservaDestino({ linha, data, onFechar, onSalvo }: { linha: LinhaColaborador; data: string; onFechar: () => void; onSalvo: () => void }) {
  const [postos, setPostos] = useState<{ id: string; nome: string }[] | null>(null);
  const [busca, setBusca] = useState("");
  const [destino, setDestino] = useState<{ id: string; nome: string } | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [pessoas, setPessoas] = useState<LinhaColaborador[] | null>(null);
  const [substituido, setSubstituido] = useState<string | null>(null);
  const [evento, setEvento] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    Promise.all(ABAS.map((a) => apiPostos<{ postos: PostoResumo[] }>(`/lista?data=${data}&aba=${a.aba}`).catch(() => ({ postos: [] as PostoResumo[] }))))
      .then((rs) => {
        const mapa = new Map<string, string>();
        rs.forEach((r) => r.postos.filter((p) => p.tipo !== "RESERVA").forEach((p) => mapa.set(p.id, p.nome)));
        setPostos([...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));
      })
      .catch(() => setPostos([]));
  }, [data]);

  // Quem está no posto de destino neste dia (todas as abas).
  useEffect(() => {
    setPessoas(null);
    setSubstituido(null);
    if (!destino) return;
    Promise.all(
      ABAS.map((a) =>
        apiPostos<{ colaboradores: LinhaColaborador[] }>(`/dia?postoId=${destino.id}&data=${data}&aba=${a.aba}`).catch(() => ({ colaboradores: [] as LinhaColaborador[] })),
      ),
    ).then((rs) => setPessoas(rs.flatMap((r) => r.colaboradores)));
  }, [destino, data]);

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (postos ?? []).filter((p) => !termo || normalizarBusca(p.nome).includes(termo)).slice(0, 8);
  }, [postos, busca]);

  const precisaPessoa = motivo === "FALTA" || motivo === "FERIAS" || motivo === "VAGA" || motivo === "ATESTADO" || motivo === "DEMITIDO";
  // Demissão (12/2026): a Reserva cobre a vaga deixada pelo demitido.
  const motivoVaga = motivo === "VAGA" || motivo === "DEMITIDO";
  // Vaga aberta lista só as vagas; falta/férias, só as pessoas (11/2026).
  const opcoes = pessoas === null ? null : pessoas.filter((p) => (motivoVaga ? p.vaga : !p.vaga));

  const salvar = async () => {
    setErro(null);
    if (!destino) return setErro("Escolha o posto para onde foi.");
    if (!motivo) return setErro("Escolha o motivo.");
    if (precisaPessoa && !substituido) return setErro(motivoVaga ? "Escolha a vaga que a Reserva cobriu." : "Escolha quem a Reserva cobriu.");
    if (motivo === "APOIO" && !evento.trim()) return setErro("Informe o evento do apoio extra.");
    setSalvando(true);
    try {
      await apiPostos("/registros/reserva-destino", {
        method: "POST",
        body: JSON.stringify({
          colaboradorId: linha.id,
          data,
          postoDestinoId: destino.id,
          motivo,
          ...(precisaPessoa ? { substituidoId: substituido } : {}),
          ...(motivo === "APOIO" ? { evento: evento.trim() } : {}),
          ...(obs.trim() ? { observacao: obs.trim() } : {}),
        }),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  const ficouNaBase = async () => {
    setErro(null);
    setSalvando(true);
    try {
      await apiPostos("/registros", { method: "POST", body: JSON.stringify({ colaboradorId: linha.id, data, status: "CONFIRMADO" }) });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={`Confirmar — ${linha.nome}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">Reserva Técnica · {dataBr(data)}. Para qual posto foi e por quê?</p>
      <Rotulo>Posto</Rotulo>
      {destino ? (
        <div className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: "rgba(96,165,250,0.5)", background: "rgba(96,165,250,0.10)" }}>
          <span className="text-sm text-white font-semibold">{destino.nome}</span>
          <button type="button" onClick={() => setDestino(null)} className="text-[11px] text-white/60 underline shrink-0">
            Trocar
          </button>
        </div>
      ) : (
        <>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar condomínio / posto" className={estiloCampo} />
          <div className="mt-1 rounded-lg border border-white/10" style={{ maxHeight: 200, overflowY: "auto" }}>
            {postos === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {filtrados.map((p) => (
              <button key={p.id} type="button" onClick={() => setDestino(p)} className="w-full text-left px-3 py-2 border-b border-white/5 text-sm text-white">
                {p.nome}
              </button>
            ))}
          </div>
        </>
      )}

      <Rotulo>Motivo</Rotulo>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {MOTIVOS_RESERVA.map((m) => (
          <button
            key={m.valor}
            type="button"
            onClick={() => {
              setMotivo(m.valor);
              setSubstituido(null);
            }}
            className={`h-11 rounded-lg text-xs font-semibold border ${motivo === m.valor ? "bg-white/15 border-white/50 text-white" : "border-white/15 text-white/70"}`}
          >
            {m.rotulo}
          </button>
        ))}
      </div>

      {precisaPessoa && destino && (
        <>
          <Rotulo>{motivo === "DEMITIDO" ? "Qual vaga (do demitido)?" : motivo === "VAGA" ? "Qual vaga?" : motivo === "FERIAS" ? "Quem está de férias?" : motivo === "ATESTADO" ? "Quem está de atestado?" : "Quem faltou?"}</Rotulo>
          <div className="rounded-lg border border-white/10" style={{ maxHeight: 240, overflowY: "auto" }}>
            {opcoes === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {opcoes?.length === 0 && <p className="text-xs text-white/50 p-3 m-0">{motivoVaga ? "Nenhuma vaga em aberto neste posto neste dia." : "Ninguém neste posto neste dia."}</p>}
            {opcoes?.map((p) => {
              const escolhido = p.id === substituido;
              const ocupado = !!p.registro && !(p.registro.coberturaTipo === "RESERVA" && p.registro.coberturaColaboradorId === linha.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={ocupado}
                  onClick={() => setSubstituido(p.id)}
                  className={`w-full text-left px-3 py-2 border-b border-white/5 ${escolhido ? "bg-emerald-500/15" : ""} ${ocupado ? "opacity-40" : ""}`}
                >
                  <span className="block text-sm text-white">
                    {escolhido ? "✓ " : ""}
                    {p.vaga ? `Vaga em aberto${p.substituiNome ? ` (no lugar de ${p.substituiNome})` : ""}` : p.nome}
                  </span>
                  <span className="block text-[11px] text-white/50">
                    {ROTULO_AREA[p.area] ?? p.area} · {p.turno === "NOTURNO" ? "Noturno" : "Diurno"}
                    {p.horario ? ` · ${p.horario}` : ""}
                    {p.registro ? ` · já marcado: ${ROTULO_STATUS[p.registro.status] ?? p.registro.status}` : p.plantao === false ? " · de folga pela escala" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {motivoVaga && <p className="text-[11px] text-white/45 mt-1 mb-0">A vaga fica registrada como “Posto vago” coberto pela Reserva.</p>}
          {motivo === "DEMITIDO" && <p className="text-[11px] text-white/45 mt-1 mb-0">Marque antes a demissão no cartão da pessoa (<Emoji>🚫 </Emoji>Demitido); a vaga dela aparece aqui.</p>}
          {motivo === "ATESTADO" && <p className="text-[11px] text-white/45 mt-1 mb-0">A pessoa fica como Falta, com a observação “Atestado”.</p>}
        </>
      )}

      {motivo === "APOIO" && (
        <>
          <Rotulo>Evento</Rotulo>
          <input value={evento} onChange={(e) => setEvento(e.target.value)} placeholder="Ex.: Festa das crianças" className={estiloCampo} maxLength={200} />
        </>
      )}
      {motivo === "TREINAMENTO" && <p className="text-[11px] text-white/50 mt-2 mb-0">A Reserva foi aprender o posto — não substitui ninguém.</p>}

      <Rotulo>Observação (opcional)</Rotulo>
      <textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} rows={2} className={`${estiloCampo} h-auto py-2`} />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Confirmar"}
      </button>
      <button type="button" disabled={salvando} onClick={ficouNaBase} className="w-full h-10 rounded-full mt-2 text-white/70 text-sm border border-white/15">
        Ficou na base (não foi a nenhum posto)
      </button>
    </Janela>
  );
}

// ---------------- apoio extra por evento ----------------

const AREAS_DA_ABA: Record<string, string[]> = { DIURNO: ["PORTARIA", "ZELADORIA"], LIMPEZA: ["LIMPEZA"], NOTURNO: ["PORTARIA"] };

function JanelaApoio({ postoId, postoNome, data, aba, onFechar, onSalvo }: { postoId: string; postoNome: string; data: string; aba: Aba; onFechar: () => void; onSalvo: () => void }) {
  const areas = AREAS_DA_ABA[aba] ?? [];
  const [area, setArea] = useState(areas[0] ?? "");
  const [motivo, setMotivo] = useState("");
  const [tipo, setTipo] = useState<TipoCobertura | null>(null);
  const [reservaId, setReservaId] = useState<string | null>(null);
  const [ftId, setFtId] = useState<string | null>(null);
  const [ftRotulo, setFtRotulo] = useState("");
  const [outros, setOutros] = useState("");
  const [nomeFree, setNomeFree] = useState("");
  const [valorFree, setValorFree] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setErro(null);
    if (!motivo.trim()) return setErro("Informe o evento/motivo do apoio.");
    if (!tipo) return setErro("Escolha quem apoiou.");
    if (tipo === "RESERVA" && !reservaId) return setErro("Escolha a pessoa da Reserva Técnica.");
    if (tipo === "FT" && !ftId) return setErro("Escolha o colaborador que fez a FT.");
    if (tipo === "FREELANCER" && !nomeFree.trim()) return setErro("Informe o nome do freelancer.");
    const valor = tipo === "FREELANCER" && ehAdminMaster() ? lerValor(valorFree) : undefined;
    if (valor === null) return setErro("Valor da diária inválido.");
    setSalvando(true);
    try {
      await apiPostos("/apoios", {
        method: "POST",
        body: JSON.stringify({
          postoId,
          data,
          aba,
          area,
          motivo: motivo.trim(),
          coberturaTipo: tipo,
          ...(tipo === "RESERVA" ? { coberturaColaboradorId: reservaId } : {}),
          ...(tipo === "FT" ? { coberturaColaboradorId: ftId } : {}),
          ...(tipo === "FREELANCER" ? { coberturaNome: nomeFree.trim(), ...(valor !== undefined ? { coberturaValor: valor } : {}) } : {}),
          ...(obs.trim() ? { observacao: obs.trim() } : {}),
        }),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Apoio extra (evento)" onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        {postoNome} · {dataBr(data)}. Reforço que não cobre ninguém — festa, mudança, evento.
      </p>
      {areas.length > 1 && (
        <>
          <Rotulo>Área</Rotulo>
          <div className="grid grid-cols-2 gap-2">
            {areas.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setArea(a)}
                className={`h-10 rounded-lg text-xs font-semibold border ${area === a ? "bg-white/15 border-white/50 text-white" : "border-white/15 text-white/70"}`}
              >
                {ROTULO_AREA[a] ?? a}
              </button>
            ))}
          </div>
        </>
      )}
      <Rotulo>Evento / motivo</Rotulo>
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: Festa das crianças" className={estiloCampo} maxLength={200} />
      <EscolhaCobertura
        tipos={["RESERVA", "FT", "FREELANCER"]}
        titulo="Quem apoiou?"
        data={data}
        postoId={postoId}
        faltouId=""
        tipo={tipo}
        setTipo={setTipo}
        reservaId={reservaId}
        setReservaId={setReservaId}
        ftId={ftId}
        ftRotulo={ftRotulo}
        setFt={(id, rotulo) => {
          setFtId(id);
          setFtRotulo(rotulo);
        }}
        outros={outros}
        setOutros={setOutros}
        nomeFree={nomeFree}
        setNomeFree={setNomeFree}
        valorFree={valorFree}
        setValorFree={setValorFree}
      />
      <Rotulo>Observação (opcional)</Rotulo>
      <textarea value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} rows={2} className={`${estiloCampo} h-auto py-2`} />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Registrar apoio"}
      </button>
    </Janela>
  );
}

const ROTULO_APOIO: Record<string, string> = { RESERVA: "Reserva Técnica", FT: "FT", FREELANCER: "Freelancer" };

// Apoios extras do posto no dia (na aba aberta).
function SecaoApoios({ postoId, data, aba, podeMarcar, versao, onNovo }: { postoId: string; data: string; aba: Aba; podeMarcar: boolean; versao: number; onNovo: () => void }) {
  const [lista, setLista] = useState<ApoioExtra[] | null>(null);
  const [excluir, setExcluir] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    apiPostos<ApoioExtra[]>(`/apoios?postoId=${postoId}&data=${data}&aba=${aba}`)
      .then((l) => {
        setLista(l);
        setErro(null);
      })
      .catch((e) => setErro((e as Error).message));
  }, [postoId, data, aba]);

  useEffect(() => {
    carregar();
  }, [carregar, versao]);

  const remover = async (id: string) => {
    try {
      await apiPostos(`/apoios/${id}`, { method: "DELETE" }, "Não foi possível excluir o apoio.");
      setExcluir(null);
      carregar();
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  return (
    <div className="mt-4">
      <p className="text-[11px] uppercase tracking-wider text-white/45 mb-2" style={{ fontFamily: FONTES.mono }}>
        Apoio extra (evento)
      </p>
      {lista?.map((a) => (
        <div key={a.id} className="rounded-xl border px-3 py-2 mb-2" style={{ borderColor: "rgba(96,165,250,0.4)", background: "rgba(96,165,250,0.07)" }}>
          <div className="flex items-start justify-between gap-2">
            <span>
              <span className="block text-sm text-white font-semibold">{a.motivo}</span>
              <span className="block text-xs text-white/70">
                {ROTULO_APOIO[a.coberturaTipo] ?? a.coberturaTipo} — {a.coberturaNome}
                {a.coberturaValor != null ? ` (${moeda(a.coberturaValor)})` : ""}
              </span>
              <span className="block text-[11px] text-white/45">
                {ROTULO_AREA[a.area] ?? a.area} · registrado por {a.registradoPorNome}
                {a.observacao ? ` · ${a.observacao}` : ""}
              </span>
            </span>
            {podeMarcar &&
              (excluir === a.id ? (
                <span className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => remover(a.id)} className="text-[11px] text-red-300 underline">
                    Confirmar exclusão
                  </button>
                  <button type="button" onClick={() => setExcluir(null)} className="text-[11px] text-white/50 underline">
                    Cancelar
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setExcluir(a.id)} className="text-[11px] text-white/50 underline shrink-0">
                  Excluir
                </button>
              ))}
          </div>
        </div>
      ))}
      {lista?.length === 0 && <p className="text-xs text-white/40 mt-0 mb-2">Nenhum apoio extra neste dia.</p>}
      {erro && <p className="text-xs text-red-400">{erro}</p>}
      {podeMarcar && (
        <button type="button" onClick={onNovo} className="w-full h-11 rounded-xl border border-dashed text-sm" style={{ borderColor: "rgba(96,165,250,0.5)", color: "#93c5fd" }}>
          ＋ Apoio extra (evento)
        </button>
      )}
    </div>
  );
}

// ---------------- nova pessoa (com sugestão da Reserva Técnica) ----------------

interface PessoaReserva {
  id: string;
  nome: string;
  matricula: string | null;
}

function CampoNovaPessoa({
  data,
  inicio,
  nome,
  setNome,
  reserva,
  setReserva,
  placeholder,
}: {
  data: string;
  inicio: string;
  nome: string;
  setNome: (v: string) => void;
  reserva: PessoaReserva | null;
  setReserva: (r: PessoaReserva | null) => void;
  placeholder: string;
}) {
  const [lista, setLista] = useState<ReservaOpcao[] | null>(null);
  useEffect(() => {
    apiPostos<ReservaOpcao[]>(`/reserva?data=${data}`)
      .then(setLista)
      .catch(() => setLista([]));
  }, [data]);

  const sugestoes = useMemo(() => {
    const termo = normalizarBusca(nome);
    if (reserva || termo.length < 2) return [];
    return (lista ?? []).filter((r) => normalizarBusca(r.nome).includes(termo)).slice(0, 6);
  }, [lista, nome, reserva]);

  if (reserva) {
    return (
      <div className="rounded-lg border px-3 py-2" style={{ borderColor: "rgba(96,165,250,0.5)", background: "rgba(96,165,250,0.10)" }}>
        <div className="flex items-start justify-between gap-2">
          <span>
            <span className="block text-sm text-white font-semibold">{reserva.nome}</span>
            <span className="block text-[11px] text-white/60">
              Da Reserva Técnica{reserva.matricula ? ` · Mat. ${reserva.matricula}` : ""} · sai da reserva em {dataBr(inicio)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setReserva(null);
              setNome("");
            }}
            className="text-[11px] text-white/60 underline shrink-0"
          >
            Trocar
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder={placeholder} className={estiloCampo} maxLength={120} />
      {sugestoes.length > 0 && (
        <div className="mt-1 rounded-lg border border-white/10 overflow-hidden">
          <p className="text-[10px] uppercase tracking-wider text-white/40 m-0 px-3 pt-2" style={{ fontFamily: FONTES.mono }}>
            Reserva Técnica
          </p>
          {sugestoes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setReserva({ id: r.id, nome: r.nome, matricula: r.matricula ?? null });
                setNome(r.nome);
              }}
              className="w-full text-left px-3 py-2 border-b border-white/5"
            >
              <span className="block text-sm text-white">{r.nome}</span>
              <span className="block text-[11px] text-white/50">
                {ROTULO_AREA[r.area] ?? r.area} · {r.turno === "NOTURNO" ? "Noturno" : "Diurno"}
                {r.horario ? ` · ${r.horario}` : ""}
                {r.cobrindo ? ` · cobrindo ${r.cobrindo}` : ""}
              </span>
            </button>
          ))}
        </div>
      )}
      {nome.trim().length >= 2 && lista !== null && sugestoes.length === 0 && (
        <p className="text-[11px] text-white/40 mt-1 mb-0">Ninguém da Reserva Técnica com esse nome: será incluída uma pessoa nova.</p>
      )}
    </>
  );
}

// ---------------- recolhimento ----------------

// Também usada para a demissão (11/2026): mesma troca, com "Iniciante" entre as coberturas.
function JanelaRecolhimento({
  linha,
  postoId,
  data,
  demissao = false,
  semCobertura = false,
  onFechar,
  onSalvo,
}: {
  linha: LinhaColaborador;
  postoId: string;
  data: string;
  demissao?: boolean;
  semCobertura?: boolean; // Reserva Técnica (12/2026): sem cobertura no dia
  onFechar: () => void;
  onSalvo: () => void;
}) {
  // Cobertura do dia do recolhimento (opcional): mesmas opções da falta.
  const [tipo, setTipo] = useState<TipoCobertura | null>(null);
  const [reservaId, setReservaId] = useState<string | null>(null);
  const [ftId, setFtId] = useState<string | null>(null);
  const [ftRotulo, setFtRotulo] = useState("");
  const [ftFixo, setFtFixo] = useState(false);
  const [outros, setOutros] = useState("");
  const [nomeFree, setNomeFree] = useState("");
  const [valorFree, setValorFree] = useState("");
  const [nome, setNome] = useState("");
  const [reserva, setReserva] = useState<PessoaReserva | null>(null);
  const [matricula, setMatricula] = useState("");
  const [inicio, setInicio] = useState(somarDias(data, 1));
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setErro(null);
    if (!inicio || inicio <= data) return setErro(`A nova pessoa começa depois do dia ${demissao ? "da demissão" : "do recolhimento"}.`);
    if (tipo === "INICIANTE" && !nome.trim()) return setErro("Informe o nome do iniciante que assumiu o posto.");
    if (tipo === "RESERVA" && !reservaId) return setErro("Escolha a pessoa da Reserva Técnica.");
    if (tipo === "FT" && !ftId) return setErro("Escolha o colaborador que fez a FT.");
    if (tipo === "OUTROS" && !outros.trim()) return setErro("Descreva quem cobriu.");
    if (tipo === "FREELANCER" && !nomeFree.trim()) return setErro("Informe o nome do freelancer.");
    const valor = tipo === "FREELANCER" && ehAdminMaster() ? lerValor(valorFree) : undefined;
    if (valor === null) return setErro("Valor da diária inválido.");
    setSalvando(true);
    try {
      await apiPostos("/registros", {
        method: "POST",
        body: JSON.stringify({
          colaboradorId: linha.id,
          data,
          status: demissao ? "DEMITIDO" : "RECOLHIMENTO",
          ...(tipo ? { coberturaTipo: tipo } : {}),
          ...(tipo === "RESERVA" ? { coberturaColaboradorId: reservaId } : {}),
          ...(tipo === "FT" ? { coberturaColaboradorId: ftId } : {}),
          ...(tipo === "OUTROS" ? { coberturaNome: outros.trim() } : {}),
          ...(tipo === "FREELANCER" ? { coberturaNome: nomeFree.trim(), ...(valor !== undefined ? { coberturaValor: valor } : {}) } : {}),
          novoInicio: inicio,
          ...(reserva ? { novoReservaId: reserva.id } : {}),
          ...(!reserva && nome.trim() ? { novoNome: nome.trim() } : {}),
          ...(!reserva && nome.trim() && matricula.trim() ? { novoMatricula: matricula.trim() } : {}),
          ...(motivo.trim() ? { observacao: motivo.trim() } : {}),
        }),
      });
      if (tipo === "FT" && ftId && ftFixo) {
        // FT de quem já é fixo deste posto: fica Confirmado (verde) no dia (11/2026).
        await apiPostos("/registros", {
          method: "POST",
          body: JSON.stringify({ colaboradorId: ftId, data, status: "CONFIRMADO", motivoAlteracao: `FT cobrindo ${linha.nome}` }),
        }).catch(() => undefined);
      }
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={`${demissao ? "Demitido" : "Recolhimento"} — ${linha.nome}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        {linha.nome} {demissao ? "foi demitido(a) e sai" : "sai"} do posto. O último dia dele(a) é {dataBr(data)}. A nova pessoa assume com a mesma escala e o mesmo horário.
      </p>
      {semCobertura ? (
        <p className="text-[11px] text-white/50 mt-2 mb-0">Reserva Técnica não tem cobertura: fica registrada só a {demissao ? "demissão" : "saída"}.</p>
      ) : (
      <>
      <p className="text-[11px] text-white/50 mt-2 mb-0">
        {demissao
          ? `Quem cobriu o posto em ${dataBr(data)}? Reserva Técnica, FT, Freelancer ou o Iniciante que ficou com a vaga.`
          : `Se alguém cobriu o posto em ${dataBr(data)}, registre abaixo (opcional).`}
      </p>
      <EscolhaCobertura
        tipos={demissao ? ["RESERVA", "FT", "FREELANCER", "INICIANTE"] : undefined}
        data={data}
        postoId={postoId}
        faltouId={linha.id}
        tipo={tipo}
        setTipo={setTipo}
        reservaId={reservaId}
        setReservaId={setReservaId}
        ftId={ftId}
        ftRotulo={ftRotulo}
        ftFixo={ftFixo}
        setFtFixo={setFtFixo}
        setFt={(id, rotulo) => {
          setFtId(id);
          setFtRotulo(rotulo);
        }}
        outros={outros}
        setOutros={setOutros}
        nomeFree={nomeFree}
        setNomeFree={setNomeFree}
        valorFree={valorFree}
        setValorFree={setValorFree}
      />
      {tipo && (
        <button type="button" onClick={() => setTipo(null)} className="text-[11px] text-white/60 underline mt-2">
          Ninguém cobriu (limpar)
        </button>
      )}
      </>
      )}
      <Rotulo>{tipo === "INICIANTE" ? "Iniciante que assumiu o posto" : "Nova pessoa no posto"}</Rotulo>
      <CampoNovaPessoa
        data={data}
        inicio={inicio}
        nome={nome}
        setNome={setNome}
        reserva={reserva}
        setReserva={setReserva}
        placeholder={tipo === "INICIANTE" ? "Digite o nome do iniciante" : "Digite o nome (deixe vazio se ainda não souber)"}
      />
      {nome.trim() && !reserva && (
        <>
          <Rotulo>Matrícula (opcional)</Rotulo>
          <input value={matricula} onChange={(e) => setMatricula(e.target.value)} className={estiloCampo} maxLength={30} />
        </>
      )}
      <Rotulo>Começa em</Rotulo>
      <input type="date" value={inicio} min={somarDias(data, 1)} onChange={(e) => setInicio(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
      {!nome.trim() && <p className="text-[11px] text-amber-300/80 mt-2 mb-0">Sem nome, o posto fica como "Vaga em aberto" até alguém informar o iniciante.</p>}
      <Rotulo>Motivo (opcional)</Rotulo>
      <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} className={`${estiloCampo} h-auto py-2`} />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : demissao ? "Confirmar demissão" : "Confirmar recolhimento"}
      </button>
    </Janela>
  );
}

// ---------------- iniciante da vaga ----------------

function JanelaIniciante({ linha, data, onFechar, onSalvo }: { linha: LinhaColaborador; data: string; onFechar: () => void; onSalvo: () => void }) {
  const [nome, setNome] = useState(linha.vaga && linha.nome !== "Vaga em aberto" ? linha.nome : "");
  const [reserva, setReserva] = useState<PessoaReserva | null>(null);
  const [matricula, setMatricula] = useState(linha.matricula ?? "");
  const [inicio, setInicio] = useState(linha.aguardandoInicio ?? (data > linha.inicioEm ? data : linha.inicioEm));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async () => {
    setErro(null);
    if (!nome.trim()) return setErro("Informe o nome.");
    setSalvando(true);
    try {
      await apiPostos(`/colaboradores/${linha.id}/iniciante`, {
        method: "POST",
        body: JSON.stringify({
          nome: nome.trim(),
          inicio,
          ...(reserva ? { reservaId: reserva.id } : {}),
          ...(!reserva && matricula.trim() ? { matricula: matricula.trim() } : {}),
        }),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Informar iniciante" onFechar={onFechar}>
      {linha.substituiNome && <p className="text-xs text-white/60 m-0">No lugar de {linha.substituiNome}.</p>}
      <Rotulo>Nome</Rotulo>
      <CampoNovaPessoa
        data={data}
        inicio={inicio}
        nome={nome}
        setNome={setNome}
        reserva={reserva}
        setReserva={setReserva}
        placeholder="Digite o nome"
      />
      {!reserva && (
        <>
          <Rotulo>Matrícula (opcional)</Rotulo>
          <input value={matricula} onChange={(e) => setMatricula(e.target.value)} className={estiloCampo} maxLength={30} />
        </>
      )}
      <Rotulo>Começa em</Rotulo>
      <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Salvar"}
      </button>
    </Janela>
  );
}

// ---------------- cadastro do colaborador ----------------

function JanelaCadastro({
  linha,
  postoId,
  ehReserva,
  aba,
  data,
  onFechar,
  onSalvo,
}: {
  linha: LinhaColaborador | null; // null = novo
  postoId: string;
  ehReserva: boolean;
  aba: Aba;
  data: string;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [nome, setNome] = useState(linha?.nome ?? "");
  const [matricula, setMatricula] = useState(linha?.matricula ?? "");
  const [area, setArea] = useState(linha?.area ?? (aba === "LIMPEZA" ? "LIMPEZA" : "PORTARIA"));
  const [turno, setTurno] = useState(linha?.turno ?? (aba === "NOTURNO" ? "NOTURNO" : "DIURNO"));
  const [regra, setRegra] = useState(linha?.regraDias ?? "IMPAR");
  const [referencia, setReferencia] = useState(linha?.dataReferencia ?? "");
  const [horario, setHorario] = useState(linha?.horario ?? "");
  const [inicio, setInicio] = useState(data);
  const [retirar, setRetirar] = useState(false);
  const [ultimoDia, setUltimoDia] = useState(data);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const pedeReferencia = REGRAS.find((r) => r.valor === regra)?.referencia;

  const enviar = async (caminho: string, metodo: string, corpo: object) => {
    setErro(null);
    setSalvando(true);
    try {
      await apiPostos(caminho, { method: metodo, body: JSON.stringify(corpo) });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  const salvar = () => {
    if (!nome.trim()) return setErro("Informe o nome.");
    const comum = {
      nome: nome.trim(),
      area,
      turno,
      regraDias: regra,
      horario: horario.trim(),
      matricula: matricula.trim(),
    };
    if (linha) {
      return enviar(`/colaboradores/${linha.id}`, "PATCH", { ...comum, dataReferencia: pedeReferencia ? referencia : "" });
    }
    return enviar("/colaboradores", "POST", {
      ...comum,
      postoId,
      inicioEm: inicio,
      ...(pedeReferencia && referencia ? { dataReferencia: referencia } : {}),
    });
  };

  // Excluir do posto (12/2026): supervisor e Admin Master excluem direto;
  // o motivo é obrigatório e fica registrado no histórico do posto.
  const retirarDoPosto = async () => {
    if (!linha) return;
    if (!motivo.trim()) return setErro("Informe o motivo da exclusão.");
    setErro(null);
    setSalvando(true);
    try {
      await apiPostos(`/colaboradores/${linha.id}/remover`, {
        method: "POST",
        body: JSON.stringify({ ultimoDia, motivo: motivo.trim() }),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={linha ? `Editar — ${linha.nome}` : "Incluir colaborador"} onFechar={onFechar}>
      {!retirar && (
        <>
          <Rotulo>Nome</Rotulo>
          <input value={nome} onChange={(e) => setNome(e.target.value)} className={estiloCampo} maxLength={120} />
          <Rotulo>Matrícula (opcional)</Rotulo>
          <input value={matricula} onChange={(e) => setMatricula(e.target.value)} className={estiloCampo} maxLength={30} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Rotulo>Área</Rotulo>
              <select value={area} onChange={(e) => setArea(e.target.value)} className={estiloCampo}>
                <option value="PORTARIA">Portaria</option>
                <option value="ZELADORIA">Zeladoria e Manutenção</option>
                <option value="LIMPEZA">Limpeza</option>
              </select>
            </div>
            <div>
              <Rotulo>Turno</Rotulo>
              <select value={turno} onChange={(e) => setTurno(e.target.value)} className={estiloCampo}>
                <option value="DIURNO">Diurno</option>
                <option value="NOTURNO">Noturno</option>
              </select>
            </div>
          </div>
          <Rotulo>Escala</Rotulo>
          <select value={regra} onChange={(e) => setRegra(e.target.value)} className={estiloCampo}>
            {REGRAS.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.rotulo}
              </option>
            ))}
          </select>
          {pedeReferencia && (
            <>
              <Rotulo>{pedeReferencia}</Rotulo>
              <input type="date" value={referencia} onChange={(e) => setReferencia(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
            </>
          )}
          <Rotulo>Horário (opcional)</Rotulo>
          <input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="Ex.: 06:00-18:00" className={estiloCampo} maxLength={60} />
          {!linha && (
            <>
              <Rotulo>Começa no posto em</Rotulo>
              <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
            </>
          )}
          {linha?.escalaTexto && <p className="text-[11px] text-white/40 mt-3 mb-0">Escala no RH: {linha.escalaTexto}</p>}
          {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
          <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
            {salvando ? "Salvando..." : linha ? "Salvar alterações" : "Incluir no posto"}
          </button>
          {linha && (
            <button type="button" onClick={() => setRetirar(true)} className="w-full h-10 mt-2 text-xs text-white/50 underline">
              <Emoji>🗑 </Emoji>Excluir do posto
            </button>
          )}
          {linha && (!ehReserva || (linha.remanejadoDe && !linha.remanejadoDe.reserva)) && (
            <button
              type="button"
              disabled={salvando}
              onClick={() => {
                const volta = linha.remanejadoDe && !linha.remanejadoDe.reserva ? linha.remanejadoDe.posto : "a Reserva Técnica";
                if (confirm(`Devolver ${linha.nome} para ${volta}? Use só se o remanejamento foi feito por engano.`)) {
                  enviar(`/colaboradores/${linha.id}/devolver-reserva`, "POST", {});
                }
              }}
              className="w-full h-10 text-xs text-white/50 underline"
            >
              {linha.remanejadoDe && !linha.remanejadoDe.reserva
                ? `Desfazer remanejamento (volta para ${linha.remanejadoDe.posto})`
                : "Devolver para a Reserva Técnica (desfazer remanejamento)"}
            </button>
          )}
        </>
      )}
      {retirar && linha && (
        <>
          <p className="text-xs text-white/60 m-0">
            Use só quando a pessoa não deve mais aparecer neste posto (ex.: posto reduzido, cadastro errado). Para trocar a pessoa, use o botão <b>Recolhimento</b>.
            A pessoa aparece até o último dia informado e some do posto a partir do dia seguinte. O motivo fica registrado no histórico.
          </p>
          <Rotulo>Último dia no posto</Rotulo>
          <input type="date" value={ultimoDia} onChange={(e) => setUltimoDia(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
          <Rotulo>Motivo (obrigatório)</Rotulo>
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={estiloCampo} maxLength={300} />
          {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
          <button type="button" disabled={salvando} onClick={retirarDoPosto} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: CORES.vermelho, opacity: salvando ? 0.6 : 1 }}>
            {salvando ? "Salvando..." : "Excluir do posto"}
          </button>
          <button type="button" onClick={() => setRetirar(false)} className="w-full h-10 mt-2 text-xs text-white/50 underline">
            Voltar
          </button>
        </>
      )}
    </Janela>
  );
}

// ---------------- remanejar (Reserva Técnica -> posto) ----------------

interface ColabPosto {
  id: string;
  nome: string;
  vaga: boolean;
  situacao: string;
  substituiId: string | null;
  area: string;
  turno: string;
}

function JanelaRemanejar({
  linha,
  data,
  postoAtual,
  onFechar,
  onSalvo,
}: {
  linha: LinhaColaborador;
  data: string;
  postoAtual: { id: string; nome: string; reserva: boolean } | null;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const daReserva = postoAtual?.reserva ?? true;
  const [postos, setPostos] = useState<{ id: string; nome: string; reserva?: boolean }[] | null>(null);
  const [busca, setBusca] = useState("");
  const [destino, setDestino] = useState<{ id: string; nome: string; reserva?: boolean } | null>(null);
  const [vagas, setVagas] = useState<{ id: string; rotulo: string }[]>([]);
  const [vagaId, setVagaId] = useState<string>("");
  const [inicio, setInicio] = useState(data);
  const [area, setArea] = useState(linha.area);
  const [turno, setTurno] = useState(linha.turno);
  const [regra, setRegra] = useState(linha.regraDias);
  const [referencia, setReferencia] = useState(linha.dataReferencia ?? "");
  const [horario, setHorario] = useState(linha.horario ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const pedeReferencia = REGRAS.find((r) => r.valor === regra)?.referencia;

  useEffect(() => {
    // Quem é de um posto comum também pode ir para a Reserva Técnica (11/2026).
    const reservas = daReserva
      ? Promise.resolve([] as { id: string; nome: string }[])
      : apiPostos<{ id: string; nome: string }[]>("/reservas-postos").catch(() => [] as { id: string; nome: string }[]);
    Promise.all([
      reservas,
      ...ABAS.map((a) => apiPostos<{ postos: PostoResumo[] }>(`/lista?data=${data}&aba=${a.aba}`).catch(() => ({ postos: [] as PostoResumo[] }))),
    ])
      .then(([rsv, ...rs]) => {
        const mapa = new Map<string, string>();
        (rs as { postos: PostoResumo[] }[]).forEach((r) =>
          r.postos.filter((p) => p.tipo !== "RESERVA" && p.id !== postoAtual?.id).forEach((p) => mapa.set(p.id, p.nome)),
        );
        const comuns = [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        const daReservaLista = (rsv as { id: string; nome: string }[]).filter((p) => p.id !== postoAtual?.id).map((p) => ({ ...p, reserva: true }));
        setPostos([...daReservaLista, ...comuns]);
      })
      .catch(() => setPostos([]));
  }, [data, postoAtual?.id, daReserva]);

  useEffect(() => {
    setVagas([]);
    setVagaId("");
    if (!destino) return;
    apiPostos<ColabPosto[]>(`/postos/${destino.id}/colaboradores`)
      .then((lista) => {
        const nomes = new Map(lista.map((c) => [c.id, c.nome]));
        setVagas(
          lista
            .filter((c) => c.vaga && c.situacao !== "SAIU")
            .map((c) => ({
              id: c.id,
              rotulo: `Vaga em aberto${c.substituiId && nomes.get(c.substituiId) ? ` no lugar de ${nomes.get(c.substituiId)}` : ""} (${ROTULO_AREA[c.area] ?? c.area}, ${c.turno === "NOTURNO" ? "noturno" : "diurno"})`,
            })),
        );
      })
      .catch(() => setVagas([]));
  }, [destino]);

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (postos ?? [])
      .filter((p) => !termo || normalizarBusca(p.nome).includes(termo) || (p.reserva && normalizarBusca("Reserva Técnica").includes(termo)))
      .slice(0, 8);
  }, [postos, busca]);

  const salvar = async () => {
    setErro(null);
    if (!destino) return setErro("Escolha o posto de destino.");
    if (!inicio) return setErro("Informe a data de início.");
    setSalvando(true);
    try {
      await apiPostos(`/colaboradores/${linha.id}/remanejar`, {
        method: "POST",
        body: JSON.stringify(
          vagaId
            ? { postoDestinoId: destino.id, inicio, vagaId }
            : { postoDestinoId: destino.id, inicio, area, turno, regraDias: regra, dataReferencia: pedeReferencia ? referencia : "", horario: horario.trim() },
        ),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={`Remanejar — ${linha.nome}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        {daReserva
          ? "A pessoa sai da Reserva Técnica e passa a fazer parte do posto escolhido a partir da data de início."
          : `A pessoa sai de ${postoAtual?.nome ?? "este posto"} e passa a fazer parte do posto escolhido a partir da data de início. Em ${postoAtual?.nome ?? "este posto"} fica uma Vaga em aberto no lugar dela.`}
      </p>
      <Rotulo>Remanejado para o posto</Rotulo>
      {destino ? (
        <div className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: "rgba(96,165,250,0.5)", background: "rgba(96,165,250,0.10)" }}>
          <span className="text-sm text-white font-semibold">
            {destino.nome}
            {destino.reserva ? <span className="text-[10px] ml-2" style={{ color: "#93c5fd" }}>Reserva Técnica</span> : null}
          </span>
          <button type="button" onClick={() => setDestino(null)} className="text-[11px] text-white/60 underline shrink-0">
            Trocar
          </button>
        </div>
      ) : (
        <>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar condomínio / posto" className={estiloCampo} />
          <div className="mt-1 rounded-lg border border-white/10" style={{ maxHeight: 220, overflowY: "auto" }}>
            {postos === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {filtrados.map((p) => (
              <button key={p.id} type="button" onClick={() => setDestino(p)} className="w-full text-left px-3 py-2 border-b border-white/5 text-sm text-white">
                {p.reserva && <Emoji>🔁 </Emoji>}
                {p.nome}
                {p.reserva ? <span className="text-[10px] ml-2" style={{ color: "#93c5fd" }}>Reserva Técnica</span> : null}
              </button>
            ))}
          </div>
        </>
      )}

      {destino && !destino.reserva && vagas.length > 0 && (
        <>
          <Rotulo>Como entra no posto</Rotulo>
          <select value={vagaId} onChange={(e) => setVagaId(e.target.value)} className={estiloCampo}>
            <option value="">Adicionar ao posto</option>
            {vagas.map((v) => (
              <option key={v.id} value={v.id}>
                Ocupar: {v.rotulo}
              </option>
            ))}
          </select>
        </>
      )}

      <Rotulo>A partir de</Rotulo>
      <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />

      {destino && !vagaId && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Rotulo>Área no posto</Rotulo>
              <select value={area} onChange={(e) => setArea(e.target.value)} className={estiloCampo}>
                <option value="PORTARIA">Portaria</option>
                <option value="ZELADORIA">Zeladoria e Manutenção</option>
                <option value="LIMPEZA">Limpeza</option>
              </select>
            </div>
            <div>
              <Rotulo>Turno</Rotulo>
              <select value={turno} onChange={(e) => setTurno(e.target.value)} className={estiloCampo}>
                <option value="DIURNO">Diurno</option>
                <option value="NOTURNO">Noturno</option>
              </select>
            </div>
          </div>
          <Rotulo>Escala</Rotulo>
          <select value={regra} onChange={(e) => setRegra(e.target.value)} className={estiloCampo}>
            {REGRAS.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.rotulo}
              </option>
            ))}
          </select>
          {pedeReferencia && (
            <>
              <Rotulo>{pedeReferencia}</Rotulo>
              <input type="date" value={referencia} onChange={(e) => setReferencia(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
            </>
          )}
          <Rotulo>Horário (opcional)</Rotulo>
          <input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="Ex.: 06:00-18:00" className={estiloCampo} maxLength={60} />
        </>
      )}
      {destino && vagaId && <p className="text-[11px] text-white/50 mt-2 mb-0">Ocupando a vaga, a pessoa assume a escala e o horário de quem saiu.</p>}

      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Remanejar"}
      </button>
    </Janela>
  );
}

// ---------------- cadastrar iniciante ----------------

// ---------------- Troca de plantão ----------------

// Troca de plantão (11/2026): motivo obrigatório e com quem trocou. No posto,
// a pessoa é obrigatória; na Reserva Técnica é opcional (pode ter sido com
// alguém de outro posto). Quem veio no lugar fica Confirmado (verde) no dia.
// Não conta como falta.
function JanelaTroca({
  linha,
  reserva,
  postoId,
  data,
  onFechar,
  onSalvo,
}: {
  linha: LinhaColaborador;
  reserva: boolean;
  postoId: string;
  data: string;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const r = linha.registro?.status === "TROCA" ? linha.registro : null;
  const [motivo, setMotivo] = useState(r?.observacao ?? "");
  const [comAlguem, setComAlguem] = useState(!reserva || !!r?.coberturaColaboradorId);
  const [outro, setOutro] = useState<{ id: string; rotulo: string } | null>(
    r?.coberturaColaboradorId ? { id: r.coberturaColaboradorId, rotulo: r.coberturaNome ?? "" } : null,
  );
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<FtOpcao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Mesma lista da FT: do mesmo posto só o plantão oposto; outros postos e Reserva.
  useEffect(() => {
    if (!comAlguem) return;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ data, postoId });
      if (busca.trim()) q.set("q", busca.trim());
      apiPostos<FtOpcao[]>(`/ft?${q.toString()}`)
        .then((l) => setLista(l.filter((x) => x.id !== linha.id)))
        .catch(() => setLista([]));
    }, 250);
    return () => clearTimeout(t);
  }, [comAlguem, busca, data, postoId, linha.id]);

  const salvar = async () => {
    setErro(null);
    if (motivo.trim().length < 3) return setErro("Informe o motivo da troca.");
    if (comAlguem && !outro) return setErro("Escolha com quem foi a troca.");
    setSalvando(true);
    try {
      await apiPostos("/registros", {
        method: "POST",
        body: JSON.stringify({
          colaboradorId: linha.id,
          data,
          status: "TROCA",
          observacao: motivo.trim(),
          ...(comAlguem && outro ? { coberturaColaboradorId: outro.id } : {}),
        }),
      });
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo={`Troca de plantão — ${linha.nome}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        {dataBr(data)} · não conta como falta.{comAlguem ? " Quem veio no lugar fica Confirmado (verde) no dia." : ""}
      </p>
      <Rotulo>Motivo da troca</Rotulo>
      <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} rows={2} className={`${estiloCampo} h-auto py-2`} />
      {reserva && (
        <label className="flex items-center gap-2 mt-3 text-xs text-white/80">
          <input type="checkbox" checked={comAlguem} onChange={(e) => setComAlguem(e.target.checked)} />
          Foi com alguém de outro posto
        </label>
      )}
      {comAlguem && (
        <>
          <Rotulo>Trocou com</Rotulo>
          {outro && (
            <div className="rounded-lg border px-3 py-2 mb-2 text-sm text-white" style={{ borderColor: "rgba(52,211,153,0.5)", background: "rgba(52,211,153,0.10)" }}>
              ✓ {outro.rotulo}
            </div>
          )}
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar colaborador ou posto" className={estiloCampo} />
          <div className="mt-2 rounded-lg border border-white/10" style={{ maxHeight: 240, overflowY: "auto" }}>
            {lista === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {lista?.length === 0 && <p className="text-xs text-white/50 p-3 m-0">Ninguém encontrado.</p>}
            {lista?.map((c) => {
              const escolhido = c.id === outro?.id;
              const ocupado = !!c.cobrindo && !escolhido;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={ocupado}
                  onClick={() => setOutro({ id: c.id, rotulo: `${c.nome} (${c.posto})` })}
                  className={`w-full text-left px-3 py-2 border-b border-white/5 ${escolhido ? "bg-emerald-500/15" : ""} ${ocupado ? "opacity-40" : ""}`}
                >
                  <span className="block text-sm text-white">
                    {escolhido ? "✓ " : ""}
                    {c.nome}
                    {c.mesmoPosto && <span className="text-[10px] text-emerald-300 ml-2">plantão oposto</span>}
                  </span>
                  <span className="block text-[11px] text-white/50">
                    {c.posto} · {ROTULO_AREA[c.area] ?? c.area} · {c.turno === "NOTURNO" ? "Noturno" : "Diurno"}
                    {c.cobrindo ? ` · já cobrindo ${c.cobrindo}` : c.situacao ? ` · ${c.situacao} neste dia` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Registrar troca"}
      </button>
    </Janela>
  );
}

// ---------------- Pedidos de exclusão (Admin Master) ----------------

interface PedidoExclusao {
  id: string;
  colaboradorNome: string;
  postoNome: string;
  ultimoDia: string;
  motivo: string;
  status: string;
  solicitadoPorNome: string;
  criadoEm: string;
  decididoPorNome: string | null;
  decididoEm: string | null;
  resposta: string | null;
}

// Supervisor pede para excluir alguém do posto; o Admin Master autoriza ou
// recusa aqui. Só depois de autorizado a pessoa sai do posto (11/2026).
function JanelaExclusoes({ onFechar, onMudou }: { onFechar: () => void; onMudou: () => void }) {
  const [ver, setVer] = useState<"PENDENTE" | "TODOS">("PENDENTE");
  const [lista, setLista] = useState<PedidoExclusao[] | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recusando, setRecusando] = useState<string | null>(null);
  const [resposta, setResposta] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setLista(null);
    apiPostos<PedidoExclusao[]>(`/exclusoes${ver === "PENDENTE" ? "?status=PENDENTE" : ""}`)
      .then(setLista)
      .catch((e) => {
        setErro((e as Error).message);
        setLista([]);
      });
  }, [ver]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const decidir = async (id: string, aprovar: boolean) => {
    setErro(null);
    setOcupado(id);
    try {
      await apiPostos(`/exclusoes/${id}/${aprovar ? "aprovar" : "recusar"}`, {
        method: "POST",
        body: JSON.stringify(aprovar ? {} : resposta.trim() ? { resposta: resposta.trim() } : {}),
      });
      setRecusando(null);
      setResposta("");
      carregar();
      onMudou();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };

  const rotuloStatus: Record<string, string> = { PENDENTE: "Aguardando", APROVADA: "Autorizada", RECUSADA: "Recusada" };

  return (
    <Janela titulo="Pedidos de exclusão" onFechar={onFechar}>
      <div className="flex gap-2 mb-3">
        {(["PENDENTE", "TODOS"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setVer(v)}
            className={`h-9 px-4 rounded-full text-xs font-semibold border ${ver === v ? "bg-white/15 border-white/50 text-white" : "border-white/15 text-white/70"}`}
          >
            {v === "PENDENTE" ? "Aguardando" : "Todos"}
          </button>
        ))}
      </div>
      {erro && <p className="text-sm text-red-400 mt-0">{erro}</p>}
      {lista === null && <p className="text-xs text-white/50 m-0">Carregando...</p>}
      {lista?.length === 0 && <p className="text-xs text-white/50 m-0">Nenhum pedido.</p>}
      <div className="flex flex-col gap-2">
        {lista?.map((p) => (
          <div key={p.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <p className="m-0 text-sm text-white font-semibold">{p.colaboradorNome}</p>
            <p className="m-0 text-[11px] text-white/55">
              {p.postoNome} · último dia {dataBr(p.ultimoDia)}
            </p>
            <p className="m-0 mt-1 text-xs text-white/80">Motivo: {p.motivo}</p>
            <p className="m-0 mt-1 text-[11px] text-white/45">
              Pedido por {p.solicitadoPorNome} em {dataHoraBr(p.criadoEm)}
              {p.status !== "PENDENTE" ? ` · ${rotuloStatus[p.status] ?? p.status} por ${p.decididoPorNome ?? "—"} em ${dataHoraBr(p.decididoEm)}` : ""}
              {p.resposta ? ` · ${p.resposta}` : ""}
            </p>
            {p.status === "PENDENTE" && recusando !== p.id && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  type="button"
                  disabled={!!ocupado}
                  onClick={() => decidir(p.id, true)}
                  className="h-10 rounded-lg text-xs font-bold"
                  style={{ background: CORES_STATUS.verde.fundo, border: `1px solid ${CORES_STATUS.verde.borda}`, color: CORES_STATUS.verde.texto }}
                >
                  {ocupado === p.id ? "..." : limpo("✅ Autorizar exclusão")}
                </button>
                <button
                  type="button"
                  disabled={!!ocupado}
                  onClick={() => setRecusando(p.id)}
                  className="h-10 rounded-lg text-xs font-bold"
                  style={{ background: CORES_STATUS.vermelho.fundo, border: `1px solid ${CORES_STATUS.vermelho.borda}`, color: CORES_STATUS.vermelho.texto }}
                >
                  <Emoji>❌ </Emoji>Recusar
                </button>
              </div>
            )}
            {recusando === p.id && (
              <div className="mt-2">
                <input value={resposta} onChange={(e) => setResposta(e.target.value)} placeholder="Motivo da recusa (opcional)" className={estiloCampo} maxLength={300} />
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button type="button" disabled={!!ocupado} onClick={() => decidir(p.id, false)} className="h-10 rounded-full text-white text-xs font-bold" style={{ background: CORES.vermelho }}>
                    {ocupado === p.id ? "..." : "Confirmar recusa"}
                  </button>
                  <button type="button" onClick={() => setRecusando(null)} className="h-10 text-white/60 text-xs underline">
                    Voltar
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </Janela>
  );
}

// ---------------- Motivo da alteração ----------------

// Marcação já feita: antes de mudar ou desmarcar, pede o motivo (fica no histórico).
function JanelaMotivo({ linha, onFechar, onConfirmar }: { linha: LinhaColaborador; onFechar: () => void; onConfirmar: (motivo: string) => void }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const reg = linha.registro;
  const confirmar = () => {
    const t = texto.replace(/\s+/g, " ").trim();
    if (t.length < 5) return setErro("Escreva o motivo (pelo menos 5 letras).");
    onConfirmar(t);
  };
  return (
    <Janela titulo={`Alterar marcação — ${linha.nome}`} onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">
        Já marcado como <b>{reg ? ROTULO_STATUS[reg.status] ?? reg.status : ""}</b>
        {reg?.registradoPorNome ? ` por ${reg.registradoPorNome}` : ""}
        {reg?.atualizadoEm ? ` em ${dataHoraBr(reg.atualizadoEm)}` : ""}. Para mudar ou desmarcar, informe o motivo — ele fica no histórico.
      </p>
      <Rotulo>Motivo da alteração</Rotulo>
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        maxLength={300}
        rows={3}
        autoFocus
        className={`${estiloCampo} h-auto py-2`}
        placeholder="Ex.: marquei a pessoa errada; o colaborador chegou depois"
      />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" onClick={confirmar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao }}>
        Continuar
      </button>
    </Janela>
  );
}

// ---------------- Novo posto (só Admin Master) ----------------

// Cria um posto vazio ligado a um condomínio (quem tem o condomínio liberado
// passa a ver). As pessoas entram depois pelo próprio posto (11/2026).
function JanelaNovoPosto({ onFechar, onCriado }: { onFechar: () => void; onCriado: (id: string) => void }) {
  const [condominios, setCondominios] = useState<{ id: string; nome: string }[] | null>(null);
  const [busca, setBusca] = useState("");
  const [cond, setCond] = useState<{ id: string; nome: string } | null>(null);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/api/condominios`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((j: unknown) => {
        const lista = Array.isArray(j) ? (j as { id: string; nome: string }[]) : [];
        setCondominios(lista.map((c) => ({ id: c.id, nome: c.nome })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")));
      })
      .catch(() => setCondominios([]));
  }, []);

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (condominios ?? []).filter((c) => !termo || normalizarBusca(c.nome).includes(termo)).slice(0, 8);
  }, [condominios, busca]);

  const escolher = (c: { id: string; nome: string }) => {
    setCond(c);
    if (!nome.trim()) setNome(c.nome);
  };

  const salvar = async () => {
    setErro(null);
    if (!nome.trim()) return setErro("Informe o nome do posto.");
    setSalvando(true);
    try {
      const r = await apiPostos<{ id: string }>("/postos", {
        method: "POST",
        body: JSON.stringify({ nome: nome.trim(), ...(cond ? { condominioId: cond.id } : {}) }),
      });
      onCriado(r.id);
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Novo posto" onFechar={onFechar}>
      <p className="text-xs text-white/60 m-0">O posto nasce vazio e aparece nas abas Diurno, Limpeza e Noturno até você incluir as pessoas.</p>
      <Rotulo>Condomínio</Rotulo>
      {cond ? (
        <div className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: "rgba(96,165,250,0.5)", background: "rgba(96,165,250,0.10)" }}>
          <span className="text-sm text-white font-semibold">{cond.nome}</span>
          <button type="button" onClick={() => setCond(null)} className="text-[11px] text-white/60 underline shrink-0">
            Trocar
          </button>
        </div>
      ) : (
        <>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar condomínio" className={estiloCampo} />
          <div className="mt-1 rounded-lg border border-white/10" style={{ maxHeight: 200, overflowY: "auto" }}>
            {condominios === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {condominios !== null && filtrados.length === 0 && (
              <p className="text-xs text-white/50 p-3 m-0">Nenhum condomínio encontrado. Cadastre primeiro em Condomínios.</p>
            )}
            {filtrados.map((c) => (
              <button key={c.id} type="button" onClick={() => escolher(c)} className="w-full text-left px-3 py-2 border-b border-white/5 text-sm text-white">
                {c.nome}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-white/45 mt-1 mb-0">Sem condomínio, só o Admin Master vê o posto (supervisor vê pelos condomínios liberados).</p>
        </>
      )}
      <Rotulo>Nome do posto</Rotulo>
      <input value={nome} onChange={(e) => setNome(e.target.value)} className={estiloCampo} maxLength={120} placeholder="Ex.: Zingaro" />
      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Criando..." : "Criar posto"}
      </button>
    </Janela>
  );
}

function JanelaNovoIniciante({
  postoInicial,
  aba,
  data,
  onFechar,
  onSalvo,
}: {
  postoInicial: { id: string; nome: string } | null;
  aba: Aba;
  data: string;
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [postos, setPostos] = useState<{ id: string; nome: string }[] | null>(null);
  const [busca, setBusca] = useState("");
  const [destino, setDestino] = useState<{ id: string; nome: string } | null>(postoInicial);
  const [vagas, setVagas] = useState<{ id: string; rotulo: string }[]>([]);
  const [vagaId, setVagaId] = useState("");
  const [nome, setNome] = useState("");
  const [matricula, setMatricula] = useState("");
  const [inicio, setInicio] = useState(data);
  const [area, setArea] = useState(aba === "LIMPEZA" ? "LIMPEZA" : "PORTARIA");
  const [turno, setTurno] = useState(aba === "NOTURNO" ? "NOTURNO" : "DIURNO");
  const [regra, setRegra] = useState("IMPAR");
  const [referencia, setReferencia] = useState("");
  const [horario, setHorario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const pedeReferencia = REGRAS.find((r) => r.valor === regra)?.referencia;

  useEffect(() => {
    if (postoInicial) return;
    Promise.all(ABAS.map((a) => apiPostos<{ postos: PostoResumo[] }>(`/lista?data=${data}&aba=${a.aba}`).catch(() => ({ postos: [] as PostoResumo[] }))))
      .then((rs) => {
        const mapa = new Map<string, string>();
        rs.forEach((r) => r.postos.filter((p) => p.tipo !== "RESERVA").forEach((p) => mapa.set(p.id, p.nome)));
        const normais = [...mapa.entries()].map(([id, n]) => ({ id, nome: n })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        // Todos os postos, com a Reserva Técnica no topo (11/2026).
        apiPostos<{ id: string; nome: string }[]>("/reservas-postos")
          .catch(() => [] as { id: string; nome: string }[])
          .then((res) => setPostos([...res.map((p) => ({ id: p.id, nome: limpo(`🔁 ${p.nome}`) })), ...normais]));
      })
      .catch(() => setPostos([]));
  }, [data, postoInicial]);

  useEffect(() => {
    setVagas([]);
    setVagaId("");
    if (!destino) return;
    apiPostos<ColabPosto[]>(`/postos/${destino.id}/colaboradores`)
      .then((lista) => {
        const nomes = new Map(lista.map((c) => [c.id, c.nome]));
        setVagas(
          lista
            .filter((c) => c.vaga && c.situacao !== "SAIU")
            .map((c) => ({
              id: c.id,
              rotulo: `vaga${c.substituiId && nomes.get(c.substituiId) ? ` de ${nomes.get(c.substituiId)}` : ""} (${ROTULO_AREA[c.area] ?? c.area}, ${c.turno === "NOTURNO" ? "noturno" : "diurno"})`,
            })),
        );
      })
      .catch(() => setVagas([]));
  }, [destino]);

  const filtrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (postos ?? []).filter((p) => !termo || normalizarBusca(p.nome).includes(termo));
  }, [postos, busca]);

  const salvar = async () => {
    setErro(null);
    if (!nome.trim()) return setErro("Informe o nome do iniciante.");
    if (!destino) return setErro("Escolha o posto.");
    if (!inicio) return setErro("Informe a data de início.");
    setSalvando(true);
    try {
      if (vagaId) {
        await apiPostos(`/colaboradores/${vagaId}/iniciante`, {
          method: "POST",
          body: JSON.stringify({ nome: nome.trim(), inicio, ...(matricula.trim() ? { matricula: matricula.trim() } : {}) }),
        });
      } else {
        await apiPostos("/colaboradores", {
          method: "POST",
          body: JSON.stringify({
            postoId: destino.id,
            nome: nome.trim(),
            ...(matricula.trim() ? { matricula: matricula.trim() } : {}),
            area,
            turno,
            regraDias: regra,
            ...(pedeReferencia && referencia ? { dataReferencia: referencia } : {}),
            ...(horario.trim() ? { horario: horario.trim() } : {}),
            inicioEm: inicio,
            iniciante: true,
          }),
        });
      }
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };

  return (
    <Janela titulo="Cadastrar iniciante" onFechar={onFechar}>
      <Rotulo>Nome</Rotulo>
      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome completo" className={estiloCampo} maxLength={120} />
      <Rotulo>Matrícula (opcional)</Rotulo>
      <input value={matricula} onChange={(e) => setMatricula(e.target.value)} className={estiloCampo} maxLength={30} />

      <Rotulo>Posto</Rotulo>
      {destino ? (
        <div className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2" style={{ borderColor: "rgba(96,165,250,0.5)", background: "rgba(96,165,250,0.10)" }}>
          <span className="text-sm text-white font-semibold">{destino.nome}</span>
          {!postoInicial && (
            <button type="button" onClick={() => setDestino(null)} className="text-[11px] text-white/60 underline shrink-0">
              Trocar
            </button>
          )}
        </div>
      ) : (
        <>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar condomínio / posto" className={estiloCampo} />
          <div className="mt-1 rounded-lg border border-white/10" style={{ maxHeight: 220, overflowY: "auto" }}>
            {postos === null && <p className="text-xs text-white/50 p-3 m-0">Carregando...</p>}
            {filtrados.map((p) => (
              <button key={p.id} type="button" onClick={() => setDestino(p)} className="w-full text-left px-3 py-2 border-b border-white/5 text-sm text-white">
                {p.nome}
              </button>
            ))}
          </div>
        </>
      )}

      {destino && vagas.length > 0 && (
        <>
          <Rotulo>Como entra no posto</Rotulo>
          <select value={vagaId} onChange={(e) => setVagaId(e.target.value)} className={estiloCampo}>
            <option value="">Nova pessoa no posto</option>
            {vagas.map((v) => (
              <option key={v.id} value={v.id}>
                Ocupar a {v.rotulo}
              </option>
            ))}
          </select>
        </>
      )}

      <Rotulo>Começa em</Rotulo>
      <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />

      {destino && !vagaId && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Rotulo>Área</Rotulo>
              <select value={area} onChange={(e) => setArea(e.target.value)} className={estiloCampo}>
                <option value="PORTARIA">Portaria</option>
                <option value="ZELADORIA">Zeladoria e Manutenção</option>
                <option value="LIMPEZA">Limpeza</option>
              </select>
            </div>
            <div>
              <Rotulo>Turno</Rotulo>
              <select value={turno} onChange={(e) => setTurno(e.target.value)} className={estiloCampo}>
                <option value="DIURNO">Diurno</option>
                <option value="NOTURNO">Noturno</option>
              </select>
            </div>
          </div>
          <Rotulo>Escala</Rotulo>
          <select value={regra} onChange={(e) => setRegra(e.target.value)} className={estiloCampo}>
            {REGRAS.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.rotulo}
              </option>
            ))}
          </select>
          {pedeReferencia && (
            <>
              <Rotulo>{pedeReferencia}</Rotulo>
              <input type="date" value={referencia} onChange={(e) => setReferencia(e.target.value)} className={estiloCampo} style={{ colorScheme: "dark" }} />
            </>
          )}
          <Rotulo>Horário (opcional)</Rotulo>
          <input value={horario} onChange={(e) => setHorario(e.target.value)} placeholder="Ex.: 06:00-18:00" className={estiloCampo} maxLength={60} />
        </>
      )}
      {destino && vagaId && <p className="text-[11px] text-white/50 mt-2 mb-0">Ocupando a vaga, o iniciante assume a escala e o horário de quem saiu.</p>}

      {erro && <p className="text-sm text-red-400 mt-3 mb-0">{erro}</p>}
      <button type="button" disabled={salvando} onClick={salvar} className="w-full h-12 rounded-full mt-4 text-white font-bold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
        {salvando ? "Salvando..." : "Cadastrar iniciante"}
      </button>
    </Janela>
  );
}

// ---------------- cartão do colaborador ----------------

type Acao =
  | { tipo: "cobertura"; linha: LinhaColaborador; status: "FALTA" | "VAGO" | "FERIAS" }
  | { tipo: "reservaDestino"; linha: LinhaColaborador }
  | { tipo: "recolhimento"; linha: LinhaColaborador }
  | { tipo: "demissao"; linha: LinhaColaborador }
  | { tipo: "iniciante"; linha: LinhaColaborador }
  | { tipo: "remanejar"; linha: LinhaColaborador }
  | { tipo: "novoIniciante"; posto: { id: string; nome: string } | null }
  | { tipo: "cadastro"; linha: LinhaColaborador | null }
  | { tipo: "novoPosto" }
  | { tipo: "troca"; linha: LinhaColaborador }
  | { tipo: "apoio"; posto: { id: string; nome: string } };

// Situação do colaborador no dia (12/2026, modernização): define em qual
// bloco ele aparece — aguardando confirmação, com ocorrência, confirmado
// ou de folga pela escala.
type Situacao = "pendente" | "ocorrencia" | "confirmado" | "folga";
function situacaoDa(l: LinhaColaborador): Situacao {
  const st = l.registro?.status;
  if (st === "CONFIRMADO") return "confirmado";
  if (st === "FOLGA") return "folga";
  if (st || l.vaga) return "ocorrencia";
  if (l.plantao === false) return "folga";
  return "pendente";
}
// Pode entrar na confirmação em lote: pendente de plantão, fora da Reserva
// Técnica (lá confirmar pergunta para qual posto foi) e ainda no posto.
function podeLote(l: LinhaColaborador, reserva: boolean) {
  return !reserva && situacaoDa(l) === "pendente" && l.plantao === true && !l.remanejadoPara;
}

function CartaoColaborador({
  linha,
  reserva,
  podeMarcar,
  ocupado,
  selecionado,
  onSelecionar,
  onMarcar,
  onAcao,
  onDesmarcar,
}: {
  linha: LinhaColaborador;
  reserva: boolean;
  podeMarcar: boolean;
  ocupado: boolean;
  selecionado?: boolean;
  onSelecionar?: (l: LinhaColaborador) => void;
  onMarcar: (l: LinhaColaborador, s: Status) => void;
  onAcao: (a: Acao) => void;
  onDesmarcar: (l: LinhaColaborador) => void;
}) {
  const [mostrarMesmoAssim, setMostrarMesmoAssim] = useState(false);
  const [verSituacoes, setVerSituacoes] = useState(false);
  const reg = linha.registro;
  const cor = corDoStatus(reg?.status);
  const folga = linha.plantao === false && !reg;
  const botoesVisiveis = podeMarcar && !linha.vaga && (!folga || mostrarMesmoAssim);
  const pendente = !reg && !linha.vaga;

  // Mesma regra de antes para cada situação (janelas e gravação iguais).
  const escolher = (s: Status) => {
    const ativo = reg?.status === s;
    if (s === "FALTA") return onAcao({ tipo: "cobertura", linha, status: "FALTA" });
    if (s === "FERIAS") return onAcao({ tipo: "cobertura", linha, status: "FERIAS" });
    // Reserva Técnica: confirmar pergunta para qual posto foi (11/2026).
    if (s === "CONFIRMADO" && reserva && !ativo) return onAcao({ tipo: "reservaDestino", linha });
    if (s === "RECOLHIMENTO") return onAcao({ tipo: "recolhimento", linha });
    if (s === "DEMITIDO") return onAcao({ tipo: "demissao", linha });
    if (s === "TROCA") return onAcao({ tipo: "troca", linha });
    if (!ativo) onMarcar(linha, s);
  };

  const botao = (s: Status, rotulo: string, verde: boolean) => {
    const ativo = reg?.status === s;
    const c = ativo ? (verde ? CORES_STATUS.verde : s === "FOLGA" ? CORES_STATUS.cinza : s === "FERIAS" || s === "TROCA" ? CORES_STATUS.amarelo : CORES_STATUS.vermelho) : null;
    return (
      <button
        key={s}
        type="button"
        disabled={ocupado}
        onClick={() => escolher(s)}
        className="h-11 rounded-lg text-[13px] font-semibold"
        style={{
          background: c ? c.fundo : "rgba(255,255,255,0.05)",
          border: `1px solid ${c ? c.borda : "rgba(255,255,255,0.12)"}`,
          color: c ? c.texto : "rgba(255,255,255,0.85)",
          opacity: ocupado ? 0.5 : 1,
        }}
      >
        {rotulo}
      </button>
    );
  };

  const fundoCartao = cor ? cor.fundo : pendente && !folga ? "rgba(245,158,11,0.06)" : "rgba(255,255,255,0.03)";
  const bordaCartao = cor ? cor.borda : pendente && !folga ? "rgba(245,158,11,0.35)" : folga ? "rgba(255,255,255,0.06)" : CORES.borda;

  return (
    <div
      className="rounded-xl p-3 mb-2"
      style={{
        background: fundoCartao,
        border: `1px solid ${selecionado ? STATUS.acaoClaro : bordaCartao}`,
        opacity: folga && !mostrarMesmoAssim ? 0.6 : 1,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3" style={{ minWidth: 0 }}>
          {onSelecionar && (
            <input
              type="checkbox"
              checked={!!selecionado}
              onChange={() => onSelecionar(linha)}
              aria-label={`Selecionar ${linha.nome} para confirmar em lote`}
              className="mt-1 shrink-0"
              style={{ width: 20, height: 20, accentColor: STATUS.acao }}
            />
          )}
          <div style={{ minWidth: 0 }}>
            <p className="m-0 text-white font-semibold text-[15px] break-words">
              {linha.vaga ? (linha.aguardandoInicio ? "Posto vago" : "Vaga em aberto") : linha.nome}
            </p>
            <p className="m-0 text-xs text-white/55 mt-0.5">
              {[linha.horario, rotuloRegra(linha.regraDias), linha.matricula ? `Mat. ${linha.matricula}` : null].filter(Boolean).join(" · ")}
            </p>
            {linha.vaga && (
              <p className="m-0 text-xs text-amber-300/90 mt-1">
                {linha.aguardandoInicio ? `${linha.nome} começa em ${dataBr(linha.aguardandoInicio)}` : "Iniciante a definir"}
                {linha.substituiNome ? ` · no lugar de ${linha.substituiNome}` : ""}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {reg && (
            <span className="text-xs font-bold rounded-full px-2 py-0.5" style={{ color: cor?.texto, border: `1px solid ${cor?.borda}` }}>
              {ROTULO_STATUS[reg.status] ?? reg.status}
            </span>
          )}
          {pendente && !folga && linha.plantao !== null && (
            <span className="text-xs font-bold rounded-full px-2 py-0.5" style={{ color: STATUS.pendenteTexto, border: "1px solid rgba(245,158,11,0.5)" }}>
              A confirmar
            </span>
          )}
          {linha.iniciante && (
            <span className="text-[11px] font-bold rounded-full px-2 py-0.5" style={{ color: "#fbbf24", border: "1px solid rgba(251,191,36,0.5)" }}>
              Iniciante
            </span>
          )}
          {!reg && folga && <span className="text-xs text-white/50">Folga pela escala</span>}
          {!reg && linha.plantao === null && !linha.vaga && <span className="text-xs text-amber-300">Escala a definir</span>}
          {!linha.vaga && (
            <button type="button" onClick={() => onAcao({ tipo: "cadastro", linha })} className="text-xs text-white/45 underline py-1">
              Editar
            </button>
          )}
        </div>
      </div>

      {linha.remanejadoDe && (
        <p className="m-0 mt-2 text-xs" style={{ color: "#93c5fd" }}>
          Remanejado(a) {linha.remanejadoDe.reserva ? "da Reserva Técnica" : `de ${linha.remanejadoDe.posto}`} a partir de {dataBr(linha.remanejadoDe.inicio)}
          <span className="block text-white/45">
            por {linha.remanejadoDe.usuarioNome ?? "—"} em {dataHoraBr(linha.remanejadoDe.criadoEm)}
          </span>
        </p>
      )}
      {linha.exclusaoPendente && (
        <p className="m-0 mt-2 text-xs" style={{ color: "#ff6b6b" }}>
          Exclusão pedida por {linha.exclusaoPendente.solicitadoPorNome} (último dia {dataBr(linha.exclusaoPendente.ultimoDia)}) — aguardando o Admin Master
          <span className="block text-white/45">Motivo: {linha.exclusaoPendente.motivo}</span>
        </p>
      )}
      {linha.remanejadoPara && (
        <p className="m-0 mt-2 text-xs" style={{ color: "#93c5fd" }}>
          Remanejado(a) para {linha.remanejadoPara.posto} a partir de {dataBr(linha.remanejadoPara.inicio)}
          <span className="block text-white/45">
            por {linha.remanejadoPara.usuarioNome ?? "—"} em {dataHoraBr(linha.remanejadoPara.criadoEm)}
          </span>
        </p>
      )}

      {reg?.cobrindoPostoNome && (
        <p className="m-0 mt-2 text-xs" style={{ color: "#93c5fd" }}>
          Foi para <b>{reg.cobrindoPostoNome}</b> — {ROTULO_MOTIVO_RESERVA[reg.cobrindoMotivo ?? ""] ?? reg.cobrindoMotivo}
          {reg.cobrindoNome ? (reg.cobrindoMotivo === "APOIO" || reg.cobrindoMotivo === "TREINAMENTO" || reg.cobrindoMotivo === "VAGO" || reg.cobrindoMotivo === "DEMITIDO" ? `: ${reg.cobrindoNome}` : ` de ${reg.cobrindoNome}`) : ""}
        </p>
      )}
      {reg && (reg.coberturaTipo || reg.observacao) && (
        <p className="m-0 mt-2 text-xs text-white/75">
          {reg.coberturaTipo && (
            <>
              Quem cobriu: <b>{ROTULO_COBERTURA[reg.coberturaTipo]}</b>
              {reg.coberturaNome ? ` — ${reg.coberturaNome}` : ""}
              {reg.coberturaValor != null ? ` (${moeda(reg.coberturaValor)})` : ""}
            </>
          )}
          {reg.observacao && <span className="block text-white/55">Obs.: {reg.observacao}</span>}
        </p>
      )}

      {/* Ação principal: Confirmar (grande) + as demais situações num menu só */}
      {botoesVisiveis && !reg && (
        <div className="grid gap-2 mt-3" style={{ gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr)" }}>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => escolher("CONFIRMADO")}
            className="h-12 rounded-xl text-sm font-bold text-white"
            style={{ background: STATUS.acao, opacity: ocupado ? 0.5 : 1 }}
          >
            ✓ Confirmar {reserva ? "(informar posto)" : ""}
          </button>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => setVerSituacoes((v) => !v)}
            aria-expanded={verSituacoes}
            className="h-12 rounded-xl text-[13px] font-semibold"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)", color: "rgba(255,255,255,0.88)" }}
          >
            Outra situação {verSituacoes ? "▴" : "▾"}
          </button>
        </div>
      )}
      {botoesVisiveis && reg && !verSituacoes && (
        <button type="button" disabled={ocupado} onClick={() => setVerSituacoes(true)} className="mt-2 mr-5 text-xs underline py-1" style={{ color: STATUS.acaoClaro }}>
          Alterar situação
        </button>
      )}
      {botoesVisiveis && verSituacoes && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
          {reg && botao("CONFIRMADO", "Confirmado", true)}
          {botao("FALTA", "Falta", false)}
          {botao("FERIAS", "Férias", false)}
          {botao("RECOLHIMENTO", "Recolhimento", false)}
          {botao("DEMITIDO", "Demitido", false)}
          {botao("FOLGA", "Folga", false)}
          {botao("TROCA", "Troca de plantão", false)}
        </div>
      )}

      {podeMarcar && linha.vaga && (
        <div className="grid grid-cols-2 gap-2 mt-3">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onAcao({ tipo: "cobertura", linha, status: "VAGO" })}
            className="h-11 rounded-lg text-[13px] font-bold"
            style={{ background: CORES_STATUS.vermelho.fundo, border: `1px solid ${CORES_STATUS.vermelho.borda}`, color: CORES_STATUS.vermelho.texto }}
          >
            {reserva ? (reg ? "Alterar" : "Registrar vaga em aberto") : reg ? "Alterar cobertura" : "Registrar cobertura"}
          </button>
          <button type="button" onClick={() => onAcao({ tipo: "iniciante", linha })} className="h-11 rounded-lg text-[13px] font-bold border border-white/15 text-white/85">
            Informar iniciante
          </button>
        </div>
      )}

      {reserva && !linha.vaga && !linha.remanejadoPara && (
        <button
          type="button"
          onClick={() => onAcao({ tipo: "remanejar", linha })}
          className="w-full h-11 rounded-lg mt-2 text-[13px] font-bold border"
          style={{ borderColor: "rgba(96,165,250,0.5)", color: "#93c5fd", background: "rgba(96,165,250,0.08)" }}
        >
          Remanejado para posto
        </button>
      )}
      {!reserva && !linha.vaga && !linha.remanejadoPara && (
        <button type="button" onClick={() => onAcao({ tipo: "remanejar", linha })} className="mt-2 text-xs underline py-1" style={{ color: "#93c5fd" }}>
          Remanejar para outro posto
        </button>
      )}

      {podeMarcar && folga && !mostrarMesmoAssim && !linha.vaga && (
        <button type="button" onClick={() => setMostrarMesmoAssim(true)} className="mt-2 ml-3 text-xs text-white/55 underline py-1">
          Trabalhou mesmo assim? Marcar
        </button>
      )}

      {reg && podeMarcar && (
        <div className="flex items-center justify-between gap-2 mt-2">
          <span className="text-[11px] text-white/45">
            {ROTULO_STATUS[reg.status] ?? reg.status} por {reg.registradoPorNome} · {new Date(reg.atualizadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
          </span>
          <button type="button" disabled={ocupado} onClick={() => onDesmarcar(linha)} className="text-xs text-white/55 underline py-1">
            {reg.status === "RECOLHIMENTO" ? "Desfazer recolhimento" : reg.status === "DEMITIDO" ? "Desfazer demissão" : reg.cobrindoPostoNome ? "Desmarcar (desfaz no posto também)" : "Desmarcar"}
          </button>
        </div>
      )}
      {reg && !podeMarcar && (
        <p className="m-0 mt-2 text-[11px] text-white/45">
          por {reg.registradoPorNome} · {new Date(reg.atualizadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}
        </p>
      )}
    </div>
  );
}

// ---------------- página ----------------

// ---------------- Desativar / reativar posto (12/2026) ----------------

// Só o Admin Master. O posto sai da Confirmação de posto; colaboradores e
// histórico ficam guardados e o posto pode ser reativado depois.
function DesativarPosto({ posto, onFeito }: { posto: DiaResposta["posto"]; onFeito: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const desativar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await apiPostos(`/postos/${posto.id}`, { method: "PATCH", body: JSON.stringify({ ativo: false }) }, "Não foi possível desativar o posto.");
      onFeito();
    } catch (e) {
      setErro((e as Error).message);
      setSalvando(false);
    }
  };
  if (!confirmar) {
    return (
      <button type="button" onClick={() => setConfirmar(true)} className="w-full mt-3 text-[12px] text-white/45 underline">
        <Emoji>🚫 </Emoji>Desativar este posto
      </button>
    );
  }
  return (
    <div className="rounded-xl border px-3 py-3 mt-3 text-xs" style={{ borderColor: "rgba(255,59,59,0.4)", background: "rgba(255,59,59,0.06)" }}>
      <p className="m-0 text-white/85">
        <b>{posto.nome}</b> sai da Confirmação de posto (todas as abas). Os colaboradores e o histórico ficam guardados, e dá para reativar em “Postos desativados”.
      </p>
      {erro && <p className="text-red-400 m-0 mt-2">{erro}</p>}
      <div className="flex gap-2 mt-3">
        <button type="button" disabled={salvando} onClick={desativar} className="h-9 px-4 rounded-full text-white text-xs font-semibold" style={{ background: CORES.vermelho, opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Desativando..." : "Desativar posto"}
        </button>
        <button type="button" onClick={() => setConfirmar(false)} className="h-9 px-3 text-white/60 text-xs underline">
          Cancelar
        </button>
      </div>
    </div>
  );
}

interface PostoCadastro {
  id: string;
  nome: string;
  tipo: string;
  ativo: boolean;
  colaboradores: number;
}

function JanelaPostosDesativados({ onFechar, onMudou }: { onFechar: () => void; onMudou: () => void }) {
  const [lista, setLista] = useState<PostoCadastro[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const carregar = useCallback(() => {
    apiPostos<PostoCadastro[]>("/postos", {}, "Não foi possível carregar os postos.")
      .then((r) => setLista(r.filter((p) => !p.ativo)))
      .catch((e) => setErro((e as Error).message));
  }, []);
  useEffect(() => carregar(), [carregar]);
  const reativar = async (p: PostoCadastro) => {
    setOcupado(p.id);
    setErro(null);
    try {
      await apiPostos(`/postos/${p.id}`, { method: "PATCH", body: JSON.stringify({ ativo: true }) }, "Não foi possível reativar o posto.");
      carregar();
      onMudou();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(null);
    }
  };
  return (
    <Janela titulo="Postos desativados" onFechar={onFechar}>
      {erro && <p className="text-red-400 text-xs m-0 mb-2">{erro}</p>}
      {!lista && !erro && <p className="text-sm text-white/50 m-0">Carregando...</p>}
      {lista && lista.length === 0 && <p className="text-sm text-white/50 m-0">Nenhum posto desativado.</p>}
      {lista?.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-3 py-2 border-b border-white/10 text-sm">
          <span className="text-white/85">
            {p.nome}
            <span className="block text-[11px] text-white/40">{p.colaboradores} colaborador(es) no cadastro</span>
          </span>
          <button type="button" disabled={ocupado === p.id} onClick={() => reativar(p)} className="h-9 px-4 rounded-full border border-white/20 text-white/85 text-xs shrink-0">
            {ocupado === p.id ? "Reativando..." : "Reativar"}
          </button>
        </div>
      ))}
    </Janela>
  );
}

// ---------------- Limite de porteiros noturnos ----------------

// Máximo de porteiros noturnos por plantão (11/2026). Pessoa a mais só como
// apoio extra; o servidor bloqueia incluir/remanejar acima do limite.
function LimiteNoturno({ posto, onSalvo }: { posto: DiaResposta["posto"]; onSalvo: () => void }) {
  const [editando, setEditando] = useState(false);
  const [imp, setImp] = useState(posto.limiteNoturnoImpar == null ? "" : String(posto.limiteNoturnoImpar));
  const [par, setPar] = useState(posto.limiteNoturnoPar == null ? "" : String(posto.limiteNoturnoPar));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const n = posto.noturnos ?? { IMPAR: 0, PAR: 0 };
  const semLimite = posto.limiteNoturnoImpar == null && posto.limiteNoturnoPar == null;
  const item = (rotulo: string, atual: number, limite: number | null | undefined) => {
    const passou = limite != null && atual > limite;
    return (
      <span style={{ color: passou ? "#f87171" : "#e5e7eb", fontWeight: passou ? 700 : 400 }}>
        {rotulo} {atual}
        {limite != null ? ` de ${limite}` : ""}
        {passou ? " — acima do limite" : ""}
      </span>
    );
  };
  const salvar = async () => {
    const ler = (t: string) => (t.trim() === "" ? null : Number(t));
    const a = ler(imp);
    const b = ler(par);
    if ([a, b].some((v) => v !== null && (!Number.isInteger(v) || v < 0 || v > 20))) return setErro("Use números de 0 a 20 (vazio = sem limite).");
    setErro(null);
    setSalvando(true);
    try {
      await apiPostos(`/postos/${posto.id}`, { method: "PATCH", body: JSON.stringify({ limiteNoturnoImpar: a, limiteNoturnoPar: b }) });
      setEditando(false);
      onSalvo();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <div className="rounded-lg border border-white/10 px-3 py-2 mb-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-white/50">Porteiros noturnos por plantão:</span>
        {item(`Turma 1 (dias ${diasDaTurma("IMPAR")})`, n.IMPAR, posto.limiteNoturnoImpar)}
        <span className="text-white/30">·</span>
        {item(`Turma 2 (dias ${diasDaTurma("PAR")})`, n.PAR, posto.limiteNoturnoPar)}
        {semLimite && <span className="text-white/40">(sem limite definido)</span>}
        {ehAdminMaster() && !editando && (
          <button type="button" onClick={() => setEditando(true)} className="underline text-white/50 ml-auto">
            Editar limite
          </button>
        )}
      </div>
      {editando && (
        <div className="flex flex-wrap items-end gap-2 mt-2">
          <label className="text-[11px] text-white/50 flex flex-col gap-1">
            Máx. turma 1
            <input value={imp} onChange={(e) => setImp(e.target.value)} inputMode="numeric" className={`${estiloCampo} w-24`} />
          </label>
          <label className="text-[11px] text-white/50 flex flex-col gap-1">
            Máx. turma 2
            <input value={par} onChange={(e) => setPar(e.target.value)} inputMode="numeric" className={`${estiloCampo} w-24`} />
          </label>
          <button type="button" disabled={salvando} onClick={salvar} className="h-10 px-4 rounded-full text-white text-xs font-semibold" style={{ background: STATUS.acao, opacity: salvando ? 0.6 : 1 }}>
            {salvando ? "Salvando..." : "Salvar"}
          </button>
          <button type="button" onClick={() => setEditando(false)} className="h-10 px-3 text-white/60 text-xs underline">
            Cancelar
          </button>
        </div>
      )}
      {erro && <p className="text-red-400 m-0 mt-1">{erro}</p>}
      <p className="m-0 mt-1 text-[11px] text-white/40">Pessoa a mais no plantão só como apoio extra. Escalas 5x1, 6x1 e seg-sáb contam nos dois plantões.</p>
    </div>
  );
}

interface DiaResposta {
  posto: {
    id: string;
    nome: string;
    tipo: string;
    limiteNoturnoImpar?: number | null;
    limiteNoturnoPar?: number | null;
    noturnos?: { IMPAR: number; PAR: number };
  };
  data: string;
  podeMarcar: boolean;
  colaboradores: LinhaColaborador[];
}

export default function ConfirmacaoPosto() {
  // Vindo da busca geral (12/2026): #/confirmacao-posto?posto=ID&aba=X abre o posto.
  const [paramsBusca] = useState(() => new URLSearchParams(window.location.hash.split("?")[1] ?? ""));
  const [aba, setAbaEstado] = useState<Aba>(() => {
    const a = paramsBusca.get("aba");
    return a === "DIURNO" || a === "LIMPEZA" || a === "NOTURNO" ? (a as Aba) : lerAba();
  });
  const procurarPosto = useRef<{ id: string; tentativas: number } | null>(paramsBusca.get("posto") ? { id: paramsBusca.get("posto") as string, tentativas: 0 } : null);
  const [data, setData] = useState(hojeBrasilia());
  const [postos, setPostos] = useState<PostoResumo[] | null>(null);
  const [postoId, setPostoId] = useState<string | null>(null);
  const [dia, setDia] = useState<DiaResposta | null>(null);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [acao, setAcao] = useState<Acao | null>(null);
  // Pedidos de exclusão aguardando o Admin Master (11/2026).
  const [verExclusoes, setVerExclusoes] = useState(false);
  const [verDesativados, setVerDesativados] = useState(false);
  const [exclusoesPendentes, setExclusoesPendentes] = useState(0);
  // Aba Limpeza só para o Admin Master e a supervisão da limpeza (12/2026):
  // o servidor responde abaBloqueada para os demais.
  const [semLimpeza, setSemLimpeza] = useState(false);
  useEffect(() => {
    if (ehAdminMaster()) return;
    apiPostos<{ abaBloqueada?: boolean }>(`/lista?data=${hojeBrasilia()}&aba=LIMPEZA`)
      .then((r) => {
        if (r.abaBloqueada) setSemLimpeza(true);
      })
      .catch(() => undefined);
  }, []);
  const contarExclusoes = useCallback(() => {
    if (!ehAdminMaster()) return;
    apiPostos<{ id: string }[]>("/exclusoes?status=PENDENTE")
      .then((l) => setExclusoesPendentes(l.length))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    contarExclusoes();
  }, [contarExclusoes]);
  const hoje = hojeBrasilia();

  const setAba = (a: Aba) => {
    setAbaEstado(a);
    try {
      localStorage.setItem(CHAVE_ABA, a);
    } catch {
      // sem armazenamento
    }
  };

  const carregarPostos = useCallback(async () => {
    try {
      const r = await apiPostos<{ postos: PostoResumo[]; abaBloqueada?: boolean }>(`/lista?data=${data}&aba=${aba}`, {}, "Não foi possível carregar os postos.");
      if (r.abaBloqueada) {
        setSemLimpeza(true);
        setAba("DIURNO");
        return;
      }
      setPostos(r.postos);
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
      setPostos([]);
    }
  }, [data, aba]);

  const carregarDia = useCallback(async () => {
    if (!postoId) return setDia(null);
    try {
      const r = await apiPostos<DiaResposta>(`/dia?postoId=${postoId}&data=${data}&aba=${aba}`, {}, "Não foi possível carregar o posto.");
      setDia(r);
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
      setDia(null);
    }
  }, [postoId, data, aba]);

  useEffect(() => {
    setPostos(null);
    carregarPostos();
  }, [carregarPostos]);

  useEffect(() => {
    carregarDia();
  }, [carregarDia]);

  // Posto que não aparece na aba escolhida: volta para a lista.
  useEffect(() => {
    if (postoId && postos && !postos.some((p) => p.id === postoId)) setPostoId(null);
  }, [postos, postoId]);

  // Posto pedido pela busca: abre se estiver na aba; senão tenta as outras abas.
  useEffect(() => {
    const alvo = procurarPosto.current;
    if (!alvo || !postos) return;
    if (postos.some((p) => p.id === alvo.id)) {
      procurarPosto.current = null;
      setPostoId(alvo.id);
      setTimeout(() => document.getElementById(`posto-${alvo.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
      return;
    }
    if (alvo.tentativas >= ABAS.length - 1) {
      procurarPosto.current = null;
      return;
    }
    alvo.tentativas += 1;
    const i = ABAS.findIndex((x) => x.aba === aba);
    setAbaEstado(ABAS[(i + 1) % ABAS.length].aba);
  }, [postos, aba]);

  const recarregar = async () => {
    await Promise.all([carregarDia(), carregarPostos()]);
  };

  // Seleção para confirmar em lote e aviso de sucesso (12/2026).
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<{ texto: string; desfazerId?: string } | null>(null);
  const temporizadorAviso = useRef<number | null>(null);
  const diaAtual = useRef<DiaResposta | null>(null);
  diaAtual.current = dia;
  useEffect(() => setSelecionados([]), [postoId, data, aba]);
  const mostrarAviso = (texto: string, desfazerId?: string) => {
    if (temporizadorAviso.current) window.clearTimeout(temporizadorAviso.current);
    setAviso({ texto, desfazerId });
    temporizadorAviso.current = window.setTimeout(() => setAviso(null), 9000);
  };
  const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

  const marcar = async (linha: LinhaColaborador, status: Status) => {
    setOcupado(true);
    try {
      await apiPostos("/registros", { method: "POST", body: JSON.stringify({ colaboradorId: linha.id, data, status }) });
      await recarregar();
      setSelecionados((sel) => sel.filter((x) => x !== linha.id));
      mostrarAviso(`${ROTULO_STATUS[status] ?? status}: ${linha.nome} — registrado às ${horaAgora()}.`, status === "CONFIRMADO" ? linha.id : undefined);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  // Confirmação em lote: grava uma pessoa de cada vez, pela mesma rota do
  // botão Confirmar (o servidor confere as regras e o histórico de cada uma).
  const confirmarLote = async () => {
    const linhas = (dia?.colaboradores ?? []).filter((l) => selecionados.includes(l.id) && podeLote(l, dia?.posto.tipo === "RESERVA"));
    if (!linhas.length) return;
    setOcupado(true);
    const falhas: string[] = [];
    let ok = 0;
    for (const l of linhas) {
      try {
        await apiPostos("/registros", { method: "POST", body: JSON.stringify({ colaboradorId: l.id, data, status: "CONFIRMADO" }) });
        ok += 1;
      } catch (e) {
        falhas.push(`${l.nome}: ${(e as Error).message}`);
      }
    }
    await recarregar();
    setSelecionados([]);
    setOcupado(false);
    mostrarAviso(`${ok} ${ok === 1 ? "colaborador confirmado" : "colaboradores confirmados"} às ${horaAgora()}.${falhas.length ? ` Não foi possível confirmar ${falhas.length}.` : ""}`);
    if (falhas.length) alert(`Não foi possível confirmar:\n${falhas.join("\n")}`);
  };

  const desmarcar = async (linha: LinhaColaborador) => {
    if (!linha.registro) return;
    const recolhimento = linha.registro.status === "RECOLHIMENTO";
    const demissao = linha.registro.status === "DEMITIDO";
    if (recolhimento && !confirm(`Desfazer o recolhimento de ${linha.nome}? A pessoa volta para o posto e o substituto sai.`)) return;
    if (demissao && !confirm(`Desfazer a demissão de ${linha.nome}? A pessoa volta para o posto e o substituto sai.`)) return;
    setOcupado(true);
    try {
      await apiPostos(`/registros/${linha.registro.id}`, { method: "DELETE" });
      await recarregar();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const fecharAcao = useCallback(() => {
    motivoAlteracaoAtual = null;
    setAcao(null);
  }, []);

  // Marcação já feita (11/2026): pede o motivo antes de mudar ou desmarcar.
  const [pedirMotivo, setPedirMotivo] = useState<{ linha: LinhaColaborador; seguir: () => void } | null>(null);
  const comMotivo = (linha: LinhaColaborador, seguir: () => void) => {
    motivoAlteracaoAtual = null;
    if (linha.registro) setPedirMotivo({ linha, seguir });
    else seguir();
  };
  const limparMotivo = () => {
    motivoAlteracaoAtual = null;
  };
  const acaoComMotivo = (a: Acao) => {
    if (a.tipo === "cobertura" || a.tipo === "reservaDestino" || a.tipo === "recolhimento" || a.tipo === "demissao" || a.tipo === "troca") comMotivo(a.linha, () => setAcao(a));
    else setAcao(a);
  };
  const [versaoApoios, setVersaoApoios] = useState(0);
  const salvoAcao = async () => {
    motivoAlteracaoAtual = null;
    setAcao(null);
    setVersaoApoios((v) => v + 1);
    await recarregar();
  };

  const criadoPosto = async (id: string) => {
    setAcao(null);
    setBusca("");
    await carregarPostos();
    setPostoId(id);
  };

  const postosFiltrados = useMemo(() => {
    const termo = normalizarBusca(busca);
    return (postos ?? []).filter((p) => !termo || normalizarBusca(p.nome).includes(termo));
  }, [postos, busca]);

  const totais = useMemo(() => {
    const lista = postos ?? [];
    return {
      pendentes: lista.reduce((s, p) => s + p.pendentes, 0),
      vermelhos: lista.reduce((s, p) => s + p.vermelhos, 0),
      completos: lista.filter((p) => p.pendentes === 0).length,
    };
  }, [postos]);

  // Dentro de cada área: primeiro quem falta confirmar, depois as
  // ocorrências, os confirmados e, por último, quem está de folga.
  const ORDEM_SITUACAO: Record<Situacao, number> = { pendente: 0, ocorrencia: 1, confirmado: 2, folga: 3 };
  const grupos = useMemo(() => {
    const mapa = new Map<string, LinhaColaborador[]>();
    for (const l of dia?.colaboradores ?? []) {
      const chave = ROTULO_AREA[l.area] ?? l.area;
      mapa.set(chave, [...(mapa.get(chave) ?? []), l]);
    }
    return [...mapa.entries()].map(([area, linhas]) => [area, [...linhas].sort((a, b) => ORDEM_SITUACAO[situacaoDa(a)] - ORDEM_SITUACAO[situacaoDa(b)])] as [string, LinhaColaborador[]]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dia]);
  const contagem = useMemo(() => {
    const c = { pendente: 0, ocorrencia: 0, confirmado: 0, folga: 0 };
    for (const l of dia?.colaboradores ?? []) c[situacaoDa(l)] += 1;
    return c;
  }, [dia]);
  const elegiveisLote = useMemo(
    () => (dia && dia.podeMarcar ? dia.colaboradores.filter((l) => podeLote(l, dia.posto.tipo === "RESERVA")).map((l) => l.id) : []),
    [dia],
  );
  const alternarSelecao = (l: LinhaColaborador) => setSelecionados((sel) => (sel.includes(l.id) ? sel.filter((x) => x !== l.id) : [...sel, l.id]));

  // Efetivo do posto aberto: aparece logo abaixo da linha do posto (seta).
  const detalhe = postoId ? (
            <>
              {(!dia || dia.posto.id !== postoId) && !erro && <p className="text-sm text-white/50 m-0">Carregando...</p>}
              {dia && dia.posto.id === postoId && (
                <>
                  {!dia.podeMarcar && (
                    <p className="text-xs text-amber-300 mt-1">
                      {data > hoje ? "Dia futuro: só consulta." : "Só consulta: o supervisor marca até 7 dias para trás."}
                    </p>
                  )}
                  {aba === "NOTURNO" && dia.posto.tipo !== "RESERVA" && (
                    <LimiteNoturno
                      key={`${dia.posto.id}-${dia.posto.limiteNoturnoImpar}-${dia.posto.limiteNoturnoPar}`}
                      posto={dia.posto}
                      onSalvo={recarregar}
                    />
                  )}
                  {dia.colaboradores.length === 0 && <p className="text-sm text-white/50">Ninguém nesta aba neste dia.</p>}
                  {dia.colaboradores.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      <span className="text-xs font-bold rounded-lg px-3 py-1.5" style={{ background: STATUS.pendenteSuave, color: STATUS.pendenteTexto }}>
                        {contagem.pendente} a confirmar
                      </span>
                      <span className="text-xs font-bold rounded-lg px-3 py-1.5" style={{ background: STATUS.atencaoSuave, color: STATUS.atencaoTexto }}>
                        {contagem.ocorrencia} com ocorrência
                      </span>
                      <span className="text-xs font-bold rounded-lg px-3 py-1.5" style={{ background: STATUS.concluidoSuave, color: STATUS.concluidoTexto }}>
                        {contagem.confirmado} confirmados
                      </span>
                      {contagem.folga > 0 && (
                        <span className="text-xs font-bold rounded-lg px-3 py-1.5" style={{ background: STATUS.neutroSuave, color: "#D4D4D8" }}>
                          {contagem.folga} de folga
                        </span>
                      )}
                    </div>
                  )}
                  {elegiveisLote.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2 mt-3 rounded-xl p-3" style={{ background: STATUS.acaoSuave }}>
                      <span className="text-[13px] text-white/90 flex-1" style={{ minWidth: 160 }}>
                        {selecionados.length ? `${selecionados.length} selecionado${selecionados.length > 1 ? "s" : ""}` : "Confirmar vários de uma vez"}
                      </span>
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => setSelecionados(selecionados.length === elegiveisLote.length ? [] : elegiveisLote)}
                        className="h-11 px-3 rounded-lg text-[13px] font-semibold border border-white/20 text-white/90"
                      >
                        {selecionados.length === elegiveisLote.length ? "Limpar seleção" : `Selecionar os ${elegiveisLote.length} pendentes`}
                      </button>
                      <button
                        type="button"
                        disabled={ocupado || !selecionados.length}
                        onClick={confirmarLote}
                        className="h-11 px-4 rounded-lg text-[13px] font-bold text-white disabled:opacity-40"
                        style={{ background: STATUS.acao }}
                      >
                        ✓ Confirmar {selecionados.length || ""} selecionado{selecionados.length === 1 ? "" : "s"}
                      </button>
                    </div>
                  )}
                  {grupos.map(([area, linhas]) => (
                    <div key={area} className="mt-3">
                      <p className="text-[11px] uppercase tracking-wider text-white/45 mb-2" style={{ fontFamily: FONTES.mono }}>
                        {area}
                      </p>
                      {linhas.map((l) => (
                        <CartaoColaborador
                          key={l.id}
                          linha={l}
                          reserva={dia.posto.tipo === "RESERVA"}
                          podeMarcar={dia.podeMarcar}
                          ocupado={ocupado}
                          selecionado={selecionados.includes(l.id)}
                          onSelecionar={elegiveisLote.length > 1 && elegiveisLote.includes(l.id) ? alternarSelecao : undefined}
                          onMarcar={(l, s) => comMotivo(l, () => marcar(l, s).finally(limparMotivo))}
                          onAcao={acaoComMotivo}
                          onDesmarcar={(l) => comMotivo(l, () => desmarcar(l).finally(limparMotivo))}
                        />
                      ))}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAcao({ tipo: "novoIniciante", posto: { id: dia.posto.id, nome: dia.posto.nome } })}
                    className="w-full h-11 rounded-xl border border-dashed border-white/20 text-white/70 text-sm mt-3"
                  >
                    ＋ Cadastrar iniciante neste posto
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcao({ tipo: "cadastro", linha: null })}
                    className="w-full h-11 rounded-xl border border-dashed border-white/20 text-white/70 text-sm mt-2"
                  >
                    ＋ Incluir colaborador neste posto
                  </button>
                  {ehAdminMaster() && dia.posto.tipo !== "RESERVA" && (
                    <DesativarPosto
                      key={dia.posto.id}
                      posto={dia.posto}
                      onFeito={() => {
                        setPostoId(null);
                        carregarPostos();
                      }}
                    />
                  )}
                  {dia.posto.tipo !== "RESERVA" && (
                    <SecaoApoios
                      postoId={dia.posto.id}
                      data={data}
                      aba={aba}
                      podeMarcar={dia.podeMarcar}
                      versao={versaoApoios}
                      onNovo={() => setAcao({ tipo: "apoio", posto: { id: dia.posto.id, nome: dia.posto.nome } })}
                    />
                  )}
                </>
              )}
            </>
  ) : null;

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "1.5rem 1rem 4rem", minWidth: 0 }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="uz-titulo" style={{ fontSize: 22, fontWeight: 900, color: CORES.texto, margin: 0, fontFamily: FONTES.titulo, letterSpacing: "-0.02em" }}>
              Confirmação de posto
            </p>
            <div className="flex flex-wrap gap-2">
            <Link to="/confirmacao-posto/historico" className="uz-voltar h-9 px-4 rounded-full border border-white/15 text-white/80 text-xs inline-flex items-center">
              <Emoji>📋 </Emoji>Histórico
            </Link>
            {ehAdminMaster() && (
              <Link
                to="/confirmacao-posto/movimentacoes"
                className="uz-voltar h-9 px-4 rounded-full border text-xs inline-flex items-center font-semibold"
                style={{ borderColor: "rgba(251,191,36,0.5)", color: "#fbbf24", background: "rgba(251,191,36,0.08)" }}
              >
                <Emoji>🕓 </Emoji>Movimentações (Excel)
              </Link>
            )}
            {ehAdminMaster() && (
              <button
                type="button"
                onClick={() => setVerExclusoes(true)}
                className="h-9 px-4 rounded-full border text-xs inline-flex items-center font-semibold"
                style={{ borderColor: exclusoesPendentes ? "rgba(255,59,59,0.6)" : "rgba(255,255,255,0.15)", color: exclusoesPendentes ? "#ff6b6b" : "rgba(255,255,255,0.8)" }}
              >
                <Emoji>🗑 </Emoji>Exclusões{exclusoesPendentes ? ` (${exclusoesPendentes})` : ""}
              </button>
            )}
            {ehAdminMaster() && (
              <button
                type="button"
                onClick={() => setVerDesativados(true)}
                className="h-9 px-4 rounded-full border border-white/15 text-white/80 text-xs inline-flex items-center"
              >
                <Emoji>🚫 </Emoji>Postos desativados
              </button>
            )}
            {/* Master (12/2026): cadastros ao lado do título, não mais em botões largos no meio da lista. */}
            {ehAdminMaster() && (
              <>
                <button type="button" onClick={() => setAcao({ tipo: "novoPosto" })} className="h-9 px-4 rounded-full border border-white/15 text-white/80 text-xs inline-flex items-center">
                  Novo posto
                </button>
                <button type="button" onClick={() => setAcao({ tipo: "novoIniciante", posto: null })} className="h-9 px-4 rounded-full text-xs inline-flex items-center font-semibold text-white" style={{ background: "#2563EB" }}>
                  Cadastrar iniciante
                </button>
              </>
            )}
            </div>
          </div>
          <p style={{ fontSize: 12, color: "#8a8a8a", margin: "4px 0 16px" }}>Confirme diariamente quem está no posto.</p>
          <AvisoNotificacoes />

          <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            {ABAS.filter((a) => !(semLimpeza && a.aba === "LIMPEZA")).map((a) => {
              const ativa = a.aba === aba;
              return (
                <button
                  key={a.aba}
                  type="button"
                  onClick={() => setAba(a.aba)}
                  style={{
                    flex: "1 1 100px",
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 12,
                    cursor: "pointer",
                    background: ativa ? "rgba(96,165,250,0.14)" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${ativa ? "rgba(96,165,250,0.5)" : CORES.borda}`,
                    color: ativa ? CORES.texto : CORES.textoSecundario,
                    fontFamily: FONTES.corpo,
                  }}
                >
                  <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{a.titulo}</span>
                  <span style={{ display: "block", fontSize: 11, color: CORES.textoMuted, marginTop: 2 }}>{a.subtitulo}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 mb-4">
            <button type="button" onClick={() => setData(somarDias(data, -1))} aria-label="Dia anterior" className="h-11 w-11 rounded-lg border border-white/15 text-white text-lg">
              ‹
            </button>
            <label className="flex-1 h-11 rounded-lg border border-white/15 bg-white/5 flex items-center justify-center gap-2 text-sm text-white relative">
              <span>
                {data === hoje ? "Hoje, " : ""}
                {diaDaSemana(data)} {dataBr(data)}
              </span>
              <input
                type="date"
                value={data}
                max={hoje}
                onChange={(e) => e.target.value && setData(e.target.value)}
                style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer", colorScheme: "dark" }}
                aria-label="Escolher data"
              />
            </label>
            <button
              type="button"
              disabled={data >= hoje}
              onClick={() => setData(somarDias(data, 1))}
              aria-label="Dia seguinte"
              className="h-11 w-11 rounded-lg border border-white/15 text-white text-lg disabled:opacity-30"
            >
              ›
            </button>
            {data !== hoje && (
              <button type="button" onClick={() => setData(hoje)} className="h-11 px-3 rounded-lg border border-white/15 text-white/80 text-xs">
                Hoje
              </button>
            )}
          </div>

          {erro && <p className="text-sm text-red-400">{erro}</p>}

          {(
            <>
              {!ehAdminMaster() && (
                <button
                  type="button"
                  onClick={() => setAcao({ tipo: "novoIniciante", posto: null })}
                  className="w-full h-11 rounded-xl mb-3 text-sm font-bold"
                  style={{ background: "rgba(251,191,36,0.10)", border: "1px solid rgba(251,191,36,0.45)", color: "#fbbf24" }}
                >
                  ＋ Cadastrar iniciante
                </button>
              )}
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={limpo("🔎 Pesquisar condomínio / posto")} className={`${estiloCampo} mb-3`} />
              {postos && postos.length > 0 && (
                <p className="text-xs text-white/50 mt-0 mb-3">
                  {postos.length} postos · {totais.completos} completos · {totais.pendentes} a confirmar
                  {totais.vermelhos ? ` · ${totais.vermelhos} em vermelho` : ""}
                </p>
              )}
              {postos === null && <p className="text-sm text-white/50">Carregando...</p>}
              {postos?.length === 0 && !erro && (
                <p className="text-sm text-white/50">Nenhum posto com colaboradores nesta aba{busca ? "" : " para você"}.</p>
              )}
              <div className="flex flex-col gap-2">
                {postosFiltrados.map((p) => {
                  const completo = p.pendentes === 0;
                  const c = p.total === 0 ? CORES_STATUS.cinza : p.vermelhos ? CORES_STATUS.vermelho : completo ? CORES_STATUS.verde : CORES_STATUS.amarelo;
                  const aberto = p.id === postoId;
                  return (
                    <div
                      key={p.id}
                      id={`posto-${p.id}`}
                      className="rounded-xl"
                      style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${aberto ? "rgba(96,165,250,0.45)" : CORES.borda}`, scrollMarginTop: 72 }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPostoId(aberto ? null : p.id);
                          if (!aberto) setTimeout(() => document.getElementById(`posto-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
                        }}
                        aria-expanded={aberto}
                        className="w-full text-left rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                      >
                      <span className="uz-cresce" style={{ minWidth: 0 }}>
                        <span className="block text-sm text-white font-semibold break-words">{p.nome}</span>
                        <span className="block text-[11px] text-white/45 mt-0.5">
                          {p.total === 0 ? "Sem colaboradores — abra para incluir" : `${p.total} ${p.total === 1 ? "pessoa" : "pessoas"} · ${p.dePlantao} no plantão`}
                          {p.tipo === "RESERVA" ? " · Reserva Técnica" : ""}
                        </span>
                      </span>
                      <span className="text-[11px] font-bold rounded-full px-2 py-1 shrink-0" style={{ color: c.texto, border: `1px solid ${c.borda}`, background: c.fundo }}>
                        {p.total === 0 ? "Vazio" : completo ? (p.vermelhos ? `✓ ${p.vermelhos} vermelho${p.vermelhos > 1 ? "s" : ""}` : "✓ Completo") : `${p.pendentes} a confirmar`}
                      </span>
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-white/60"
                        style={{ fontSize: 18, lineHeight: 1, display: "inline-block", transition: "transform .2s", transform: aberto ? "rotate(180deg)" : "none" }}
                      >
                        ▾
                      </span>
                      </button>
                      {aberto && <div className="px-3 pb-3">{detalhe}</div>}
                    </div>
                  );
                })}
              </div>
            </>
          )}

        </div>
      </div>

      {aviso && (
        <div
          role="status"
          className="fixed left-1/2 flex items-center gap-3 rounded-xl px-4 py-3 shadow-lg"
          style={{ transform: "translateX(-50%)", bottom: "calc(84px + env(safe-area-inset-bottom))", zIndex: 70, width: "min(560px, calc(100vw - 24px))", background: "#0F2A18", border: "1px solid #166534", color: "#BBF7D0" }}
        >
          <span aria-hidden="true" style={{ fontSize: 18 }}>✓</span>
          <span className="flex-1 text-[13px] font-semibold">{aviso.texto}</span>
          {aviso.desfazerId && (
            <button
              type="button"
              className="text-[13px] font-bold underline px-1 py-2"
              onClick={() => {
                const l = diaAtual.current?.colaboradores.find((x) => x.id === aviso.desfazerId);
                setAviso(null);
                if (l?.registro) comMotivo(l, () => desmarcar(l).finally(limparMotivo));
              }}
            >
              Desfazer
            </button>
          )}
          <button type="button" aria-label="Fechar aviso" className="text-[15px] px-1 py-2" onClick={() => setAviso(null)}>
            ✕
          </button>
        </div>
      )}
      {acao?.tipo === "cobertura" && <JanelaCobertura linha={acao.linha} postoId={postoId ?? ""} data={data} status={acao.status} semCobertura={dia?.posto.tipo === "RESERVA"} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "reservaDestino" && <JanelaReservaDestino linha={acao.linha} data={data} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "apoio" && (
        <JanelaApoio postoId={acao.posto.id} postoNome={acao.posto.nome} data={data} aba={aba} onFechar={fecharAcao} onSalvo={salvoAcao} />
      )}
      {acao?.tipo === "recolhimento" && <JanelaRecolhimento linha={acao.linha} postoId={postoId ?? ""} data={data} semCobertura={dia?.posto.tipo === "RESERVA"} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "demissao" && <JanelaRecolhimento demissao linha={acao.linha} postoId={postoId ?? ""} data={data} semCobertura={dia?.posto.tipo === "RESERVA"} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "iniciante" && <JanelaIniciante linha={acao.linha} data={data} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "remanejar" && (
        <JanelaRemanejar
          linha={acao.linha}
          data={data}
          postoAtual={dia ? { id: dia.posto.id, nome: dia.posto.nome, reserva: dia.posto.tipo === "RESERVA" } : null}
          onFechar={fecharAcao}
          onSalvo={salvoAcao}
        />
      )}
      {acao?.tipo === "novoIniciante" && <JanelaNovoIniciante postoInicial={acao.posto} aba={aba} data={data} onFechar={fecharAcao} onSalvo={salvoAcao} />}
      {acao?.tipo === "novoPosto" && <JanelaNovoPosto onFechar={fecharAcao} onCriado={criadoPosto} />}
      {verDesativados && <JanelaPostosDesativados onFechar={() => setVerDesativados(false)} onMudou={carregarPostos} />}
      {verExclusoes && (
        <JanelaExclusoes
          onFechar={() => setVerExclusoes(false)}
          onMudou={() => {
            contarExclusoes();
            recarregar();
          }}
        />
      )}
      {acao?.tipo === "troca" && (
        <JanelaTroca linha={acao.linha} reserva={dia?.posto.tipo === "RESERVA"} postoId={postoId ?? ""} data={data} onFechar={fecharAcao} onSalvo={salvoAcao} />
      )}
      {pedirMotivo && (
        <JanelaMotivo
          linha={pedirMotivo.linha}
          onFechar={() => setPedirMotivo(null)}
          onConfirmar={(motivo) => {
            const seguir = pedirMotivo.seguir;
            setPedirMotivo(null);
            motivoAlteracaoAtual = motivo;
            seguir();
          }}
        />
      )}
      {acao?.tipo === "cadastro" && postoId && (
        <JanelaCadastro linha={acao.linha} postoId={postoId} ehReserva={dia?.posto.tipo === "RESERVA"} aba={aba} data={data} onFechar={fecharAcao} onSalvo={salvoAcao} />
      )}
    </div>
  );
}
