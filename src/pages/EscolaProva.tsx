import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useParams } from "react-router-dom";
import logoUlrik from "../assets/ulrik-logo.png";
import { CORES, FONTES, estiloBotaoPrimario, estiloBotaoSecundario, estiloCartaoVidro } from "../theme";
import { LETRAS, apiProva, json, nota } from "../lib/escola";

// ESCOLA ULRIK — prova pelo QR Code do condomínio (12/2026). Sem login:
// o colaborador escolhe o nome na lista do posto, responde as questões
// (uma por tela) e vê a nota na hora, com a correção. A correção é feita
// no servidor.

interface Colab {
  id: string;
  nome: string;
  area: string;
  areaNome: string;
  posto: string;
  temProva: boolean;
}
interface Publico {
  condominio: { id: string; nome: string };
  notaMinima: number;
  colaboradores: Colab[];
}
interface Prova {
  avaliacaoId: string;
  token: string;
  colaboradorNome: string;
  condominioNome: string;
  areaNome: string;
  notaMinima: number;
  questoes: { enunciado: string; alternativas: string[] }[];
}
interface Resultado {
  acertos: number;
  total: number;
  nota: number;
  aprovado: boolean;
  notaMinima: number;
  correcao: { enunciado: string; alternativas: string[]; correta: number; resposta: number }[];
}

const pagina: CSSProperties = { background: CORES.fundo, minHeight: "100vh", color: CORES.texto, fontFamily: FONTES.corpo };
const miolo: CSSProperties = { maxWidth: 560, margin: "0 auto", padding: "1.25rem 1rem 3rem" };
const campo: CSSProperties = {
  height: 46,
  width: "100%",
  boxSizing: "border-box",
  borderRadius: 12,
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  padding: "0 14px",
  fontSize: 15,
  fontFamily: FONTES.corpo,
};

function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default function EscolaProva() {
  const { condominioId = "" } = useParams();
  const [dados, setDados] = useState<Publico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<Colab | null>(null);
  const [prova, setProva] = useState<Prova | null>(null);
  const [atual, setAtual] = useState(0);
  const [respostas, setRespostas] = useState<number[]>([]);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    apiProva<Publico>(`/${condominioId}`)
      .then(setDados)
      .catch((e) => setErro(e.message));
  }, [condominioId]);

  const lista = useMemo(() => {
    const t = normalizar(busca.trim());
    const todos = dados?.colaboradores ?? [];
    return t ? todos.filter((c) => normalizar(c.nome).includes(t)) : todos;
  }, [busca, dados]);

  const comecar = async () => {
    if (!escolhido) return;
    setOcupado(true);
    setErro(null);
    try {
      const p = await apiProva<Prova>(`/${condominioId}/iniciar`, json("POST", { colaboradorId: escolhido.id }));
      setProva(p);
      setRespostas(p.questoes.map(() => -1));
      setAtual(0);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const enviar = async () => {
    if (!prova) return;
    if (respostas.some((r) => r < 0)) {
      setAtual(respostas.findIndex((r) => r < 0));
      return setErro("Responda todas as questões antes de enviar.");
    }
    setOcupado(true);
    setErro(null);
    try {
      const r = await apiProva<Resultado>(`/avaliacoes/${prova.avaliacaoId}/responder`, json("POST", { token: prova.token, respostas }));
      setResultado(r);
      window.scrollTo(0, 0);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  };

  const cabecalho = (
    <div style={{ background: "#141414", padding: "18px 16px 16px", textAlign: "center", borderBottom: `1px solid ${CORES.borda}` }}>
      <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 34, width: "auto" }} />
      <p style={{ margin: "8px 0 0", fontSize: 13, fontWeight: 800, color: CORES.vermelho, letterSpacing: "0.08em", textTransform: "uppercase" }}>🎓 Escola Ulrik</p>
      {dados && <p style={{ margin: "4px 0 0", fontSize: 15, fontWeight: 700 }}>{dados.condominio.nome}</p>}
    </div>
  );

  // ---------- resultado ----------
  if (resultado && prova) {
    return (
      <div style={pagina}>
        {cabecalho}
        <div style={miolo}>
          <div style={{ ...estiloCartaoVidro, padding: "1.4rem", textAlign: "center", border: `1px solid ${resultado.aprovado ? "rgba(34,197,94,0.45)" : "rgba(245,158,11,0.45)"}` }}>
            <p style={{ margin: 0, fontSize: 40 }}>{resultado.aprovado ? "🎉" : "📚"}</p>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: CORES.textoSecundario }}>{prova.colaboradorNome}, sua nota</p>
            <p style={{ margin: "2px 0", fontSize: 54, fontWeight: 900, fontFamily: FONTES.titulo, color: resultado.aprovado ? "#22c55e" : "#f59e0b" }}>{nota(resultado.nota)}</p>
            <p style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{resultado.aprovado ? "Aprovado" : "Precisa de reforço"}</p>
            <p style={{ margin: "8px 0 0", fontSize: 13, color: CORES.textoSecundario }}>
              {resultado.acertos} de {resultado.total} questões certas · nota mínima {resultado.notaMinima}
            </p>
            {!resultado.aprovado && (
              <p style={{ margin: "10px 0 0", fontSize: 13, color: CORES.textoSecundario }}>Veja abaixo as respostas certas e converse com o seu supervisor sobre o reforço.</p>
            )}
          </div>

          <p style={{ fontSize: 15, fontWeight: 800, margin: "22px 0 10px" }}>Correção</p>
          {resultado.correcao.map((q, i) => {
            const acertou = q.resposta === q.correta;
            return (
              <div key={i} style={{ ...estiloCartaoVidro, padding: "14px", marginBottom: 10, borderLeft: `4px solid ${acertou ? "#22c55e" : "#f87171"}` }}>
                <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700 }}>
                  {acertou ? "✅" : "❌"} {i + 1}. {q.enunciado}
                </p>
                {q.alternativas.map((a, j) => (
                  <p
                    key={j}
                    style={{
                      margin: "4px 0",
                      fontSize: 13,
                      color: j === q.correta ? "#22c55e" : j === q.resposta ? "#f87171" : CORES.textoSecundario,
                      fontWeight: j === q.correta || j === q.resposta ? 700 : 400,
                    }}
                  >
                    {LETRAS[j]}) {a}
                    {j === q.correta ? " — certa" : j === q.resposta ? " — sua resposta" : ""}
                  </p>
                ))}
              </div>
            );
          })}
          <p style={{ fontSize: 12, color: CORES.textoMuted, textAlign: "center", marginTop: 16 }}>Prova registrada. Pode fechar esta página.</p>
        </div>
      </div>
    );
  }

  // ---------- prova ----------
  if (prova) {
    const q = prova.questoes[atual];
    const respondidas = respostas.filter((r) => r >= 0).length;
    const ultima = atual === prova.questoes.length - 1;
    return (
      <div style={pagina}>
        {cabecalho}
        <div style={miolo}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: CORES.textoSecundario, marginBottom: 8 }}>
            <span>
              Questão {atual + 1} de {prova.questoes.length}
            </span>
            <span>{respondidas} respondida(s)</span>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", marginBottom: 16, overflow: "hidden" }}>
            <div style={{ width: `${(respondidas / prova.questoes.length) * 100}%`, height: "100%", background: CORES.vermelho, transition: "width 0.2s" }} />
          </div>
          <div style={{ ...estiloCartaoVidro, padding: "1.2rem" }}>
            <p style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 700, lineHeight: 1.4 }}>{q.enunciado}</p>
            {q.alternativas.map((a, j) => {
              const marcada = respostas[atual] === j;
              return (
                <button
                  key={j}
                  type="button"
                  onClick={() => {
                    setErro(null);
                    setRespostas((r) => r.map((x, i) => (i === atual ? j : x)));
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    padding: "13px 14px",
                    marginBottom: 8,
                    borderRadius: 12,
                    cursor: "pointer",
                    fontSize: 15,
                    fontFamily: FONTES.corpo,
                    color: CORES.texto,
                    background: marcada ? "rgba(255,59,59,0.14)" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${marcada ? CORES.vermelho : CORES.borda}`,
                  }}
                >
                  <b style={{ color: marcada ? CORES.vermelho : CORES.textoSecundario, minWidth: 18 }}>{LETRAS[j]}</b>
                  <span>{a}</span>
                </button>
              );
            })}
          </div>
          {erro && <p style={{ color: "#f87171", fontSize: 13, margin: "12px 0 0" }}>{erro}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="button" disabled={atual === 0} onClick={() => setAtual((a) => a - 1)} style={{ ...estiloBotaoSecundario, flex: 1, height: 48, opacity: atual === 0 ? 0.4 : 1 }}>
              ← Anterior
            </button>
            {ultima ? (
              <button type="button" disabled={ocupado} onClick={enviar} style={{ ...estiloBotaoPrimario, flex: 1.4, height: 48, opacity: ocupado ? 0.6 : 1 }}>
                {ocupado ? "Enviando..." : "Enviar prova"}
              </button>
            ) : (
              <button type="button" disabled={respostas[atual] < 0} onClick={() => setAtual((a) => a + 1)} style={{ ...estiloBotaoPrimario, flex: 1.4, height: 48, opacity: respostas[atual] < 0 ? 0.5 : 1 }}>
                Próxima →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- escolher o nome ----------
  return (
    <div style={pagina}>
      {cabecalho}
      <div style={miolo}>
        {!dados ? (
          <p style={{ fontSize: 14, color: erro ? "#f87171" : CORES.textoSecundario, textAlign: "center", marginTop: 30 }}>{erro ?? "Carregando..."}</p>
        ) : escolhido ? (
          <div style={{ ...estiloCartaoVidro, padding: "1.3rem" }}>
            <p style={{ margin: "0 0 4px", fontSize: 13, color: CORES.textoSecundario }}>Você é</p>
            <p style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>{escolhido.nome}</p>
            <p style={{ margin: "2px 0 14px", fontSize: 13, color: CORES.textoSecundario }}>
              {escolhido.areaNome} · {escolhido.posto}
            </p>
            <div style={{ fontSize: 14, lineHeight: 1.6, color: CORES.texto, margin: "0 0 14px" }}>
              <p style={{ margin: 0 }}>📋 A prova tem até 10 perguntas sobre o regimento do condomínio e as normas da Ulrik.</p>
              <p style={{ margin: 0 }}>✅ Para ser aprovado, a nota precisa ser {dados.notaMinima} ou mais.</p>
              <p style={{ margin: 0 }}>🕑 Não tem tempo limite. Leia com calma.</p>
            </div>
            {erro && <p style={{ color: "#f87171", fontSize: 13, margin: "0 0 10px" }}>{erro}</p>}
            <button type="button" disabled={ocupado} onClick={comecar} style={{ ...estiloBotaoPrimario, width: "100%", height: 50, fontSize: 16, opacity: ocupado ? 0.6 : 1 }}>
              {ocupado ? "Preparando..." : "Começar a prova"}
            </button>
            <button type="button" onClick={() => { setEscolhido(null); setErro(null); }} style={{ background: "none", border: "none", color: CORES.textoSecundario, textDecoration: "underline", width: "100%", marginTop: 10, fontSize: 13, cursor: "pointer" }}>
              Não sou eu — voltar
            </button>
          </div>
        ) : (
          <>
            <p style={{ fontSize: 18, fontWeight: 800, margin: "4px 0 4px" }}>Quem é você?</p>
            <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 12px" }}>Procure o seu nome na lista da equipe deste condomínio.</p>
            <input style={campo} placeholder="🔍 Digite o seu nome" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {lista.length === 0 && <p style={{ fontSize: 13, color: CORES.textoSecundario }}>Nenhum nome encontrado. Se o seu nome não está na lista, avise o seu supervisor.</p>}
              {lista.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => c.temProva && setEscolhido(c)}
                  style={{ ...estiloCartaoVidro, padding: "12px 14px", textAlign: "left", cursor: c.temProva ? "pointer" : "default", color: CORES.texto, fontFamily: FONTES.corpo, opacity: c.temProva ? 1 : 0.55 }}
                >
                  <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>{c.nome}</span>
                  <span style={{ display: "block", fontSize: 12, color: CORES.textoSecundario, marginTop: 2 }}>
                    {c.areaNome} · {c.posto}
                    {!c.temProva && " · prova da área ainda não liberada"}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
