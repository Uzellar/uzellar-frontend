import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icone, { type NomeIcone } from "./Icone";
import { API_URL, authHeaders } from "../lib/api";
import { CORES, FONTES, STATUS, SUPERFICIE } from "../theme";
import { infoTela, simboloTela } from "../lib/telas";
import { lerRecentes } from "../lib/inicio";
import { nomeCompleto, type SecaoMenu } from "../lib/menuMaster";

// Busca geral (12/2026, modernização). Procura condomínios, postos,
// colaboradores, solicitações (protocolo) e contratos do estoque numa
// consulta só (GET /api/painel/busca). O servidor só devolve o que o
// perfil da pessoa já pode ver; aqui só montamos a lista por categoria e
// levamos para a tela certa, entre as que estão no menu dela.

interface Resultado {
  termo: string;
  condominios: { id: string; nome: string; endereco: string }[];
  postos: { id: string; nome: string; tipo: string }[];
  colaboradores: { id: string; nome: string; matricula: string | null; area: string; turno: string; posto: { id: string; nome: string; tipo: string } }[];
  solicitacoes: { id: string; protocolo: string; status: string; tipo: string; criadoEm: string; condominio: { id: string; nome: string } }[];
  contratos: { id: string; nome: string; codigo: string | null; setor: string }[];
}

interface Item {
  chave: string;
  categoria: string;
  icone: NomeIcone;
  titulo: string;
  detalhe: string;
  rota: string;
}

const STATUS_SOLICITACAO: Record<string, string> = {
  ABERTA: "Aberta",
  RECEBIDA: "Recebida",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
  CANCELADA: "Cancelada",
};

function abaDoColaborador(turno: string, area: string) {
  if (turno === "NOTURNO") return "NOTURNO";
  if (area === "LIMPEZA") return "LIMPEZA";
  return "DIURNO";
}

function primeiraRota(rotas: Set<string>, opcoes: string[]) {
  return opcoes.find((r) => rotas.has(r)) ?? null;
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Telas do menu (12/2026, só para quem passa "secoes" = Administrador
// Master): sem nada digitado, mostra as últimas abertas e todas as telas
// por seção; digitando, filtra pelo nome, pela seção ou pela descrição.
function telasDaBusca(secoes: SecaoMenu[], termo: string): Item[] {
  const todas = secoes.flatMap((s) => s.telas.map((t) => ({ secao: s.titulo, rota: t.rota, nome: nomeCompleto(t), curto: t.rotulo, antes: t.antes })));
  const item = (t: (typeof todas)[number], categoria: string): Item => ({ chave: `${categoria}-${t.rota}`, categoria, icone: simboloTela(t.rota), titulo: t.nome, detalhe: categoria === "Telas" ? `${t.secao}${t.antes ? ` · antes: ${t.antes}` : ""}` : infoTela(t.rota).descricao, rota: t.rota });
  const palavras = semAcento(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) {
    const recentes = lerRecentes().flatMap((r) => todas.filter((t) => t.rota === r.rota)).slice(0, 4);
    return [...recentes.map((t) => item(t, "Abertas recentemente")), ...todas.map((t) => item(t, t.secao))];
  }
  const nota = (t: (typeof todas)[number]) => {
    const nome = semAcento(`${t.nome} ${t.curto} ${t.antes ?? ""}`);
    if (palavras.every((p) => nome.includes(p))) return 2;
    return palavras.every((p) => semAcento(`${nome} ${t.secao} ${infoTela(t.rota).descricao}`).includes(p)) ? 1 : 0;
  };
  return todas
    .filter((t) => nota(t) > 0)
    .sort((a, b) => nota(b) - nota(a))
    .slice(0, 6)
    .map((t) => item(t, "Telas"));
}

export default function BuscaGeral({ rotas, secoes, onFechar }: { rotas: Set<string>; secoes?: SecaoMenu[]; onFechar: () => void }) {
  const navigate = useNavigate();
  const [termo, setTermo] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    campo.current?.focus();
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  // Espera a pessoa parar de digitar (300 ms) antes de consultar.
  useEffect(() => {
    const t = termo.trim();
    if (t.length < 2) {
      setResultado(null);
      setErro(null);
      return;
    }
    const controle = new AbortController();
    const espera = window.setTimeout(() => {
      setCarregando(true);
      fetch(`${API_URL}/api/painel/busca?${new URLSearchParams({ q: t }).toString()}`, { headers: authHeaders(), signal: controle.signal })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        })
        .then((d: Resultado) => {
          setResultado(d);
          setErro(null);
        })
        .catch((e) => {
          if ((e as Error).name !== "AbortError") setErro("Não foi possível buscar agora. Tente de novo em instantes.");
        })
        .finally(() => setCarregando(false));
    }, 300);
    return () => {
      window.clearTimeout(espera);
      controle.abort();
    };
  }, [termo]);

  const itens = useMemo<Item[]>(() => {
    const lista: Item[] = secoes ? telasDaBusca(secoes, termo) : [];
    if (!resultado) return lista;
    const rotaCondominio = primeiraRota(rotas, ["/condominios", "/rotas", "/anotacoes", "/solicitacoes"]);
    if (rotaCondominio) {
      for (const c of resultado.condominios)
        lista.push({ chave: `c-${c.id}`, categoria: "Condomínios", icone: "condominios", titulo: c.nome, detalhe: c.endereco, rota: rotaCondominio });
    }
    if (rotas.has("/confirmacao-posto")) {
      for (const p of resultado.postos)
        lista.push({ chave: `p-${p.id}`, categoria: "Postos", icone: "escudo", titulo: p.nome, detalhe: p.tipo === "RESERVA" ? "Reserva Técnica" : "Abrir na Confirmação de posto", rota: `/confirmacao-posto?posto=${p.id}` });
      for (const c of resultado.colaboradores)
        lista.push({
          chave: `l-${c.id}`,
          categoria: "Colaboradores",
          icone: "usuario",
          titulo: c.nome,
          detalhe: [c.posto.nome, c.matricula ? `Mat. ${c.matricula}` : null].filter(Boolean).join(" · "),
          rota: `/confirmacao-posto?posto=${c.posto.id}&aba=${abaDoColaborador(c.turno, c.area)}`,
        });
    }
    if (rotas.has("/solicitacoes")) {
      for (const s of resultado.solicitacoes)
        lista.push({
          chave: `s-${s.id}`,
          categoria: "Solicitações",
          icone: "mensagem",
          titulo: `Protocolo ${s.protocolo}`,
          detalhe: `${s.condominio.nome} · ${STATUS_SOLICITACAO[s.status] ?? s.status} · ${new Date(s.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
          rota: `/solicitacoes?condominio=${s.condominio.id}`,
        });
    }
    if (rotas.has("/estoque/contratos") || rotas.has("/estoque/requisicoes")) {
      const rotaContrato = rotas.has("/estoque/contratos") ? "/estoque/contratos" : "/estoque/requisicoes";
      for (const c of resultado.contratos)
        lista.push({ chave: `k-${c.id}`, categoria: "Contratos", icone: "contrato", titulo: c.nome, detalhe: [c.codigo, c.setor === "PUBLICO" ? "Setor público" : "Setor privado"].filter(Boolean).join(" · "), rota: rotaContrato });
    }
    return lista;
  }, [resultado, rotas, secoes, termo]);

  const categorias = useMemo(() => {
    const mapa = new Map<string, Item[]>();
    for (const i of itens) mapa.set(i.categoria, [...(mapa.get(i.categoria) ?? []), i]);
    return [...mapa.entries()];
  }, [itens]);

  const abrir = (i: Item) => {
    onFechar();
    // Já está nessa tela (ex.: outro posto na Confirmação de posto): recarrega
    // para a tela abrir no item escolhido.
    const destino = i.rota.split("?")[0];
    const atual = window.location.hash.replace(/^#/, "").split("?")[0];
    if (destino === atual) {
      window.location.hash = i.rota;
      window.location.reload();
      return;
    }
    navigate(i.rota);
  };

  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, zIndex: 1100, background: "rgba(0,0,0,0.6)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: "max(5vh, 12px) 12px 12px" }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca geral"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 620, maxHeight: "85vh", display: "flex", flexDirection: "column", background: SUPERFICIE.cartao, borderRadius: 16, overflow: "hidden", fontFamily: FONTES.corpo, border: `1px solid ${SUPERFICIE.linha}` }}
      >
        <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 14px", minHeight: 56, borderBottom: `1px solid ${SUPERFICIE.linha}`, color: "#A1A1AA" }}>
          <Icone nome="busca" tamanho={20} />
          <input
            ref={campo}
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder={secoes ? "Buscar tela, condomínio, posto, colaborador, protocolo…" : "Buscar condomínio, posto, colaborador, protocolo…"}
            aria-label="O que você procura?"
            style={{ flex: 1, minWidth: 0, height: 54, background: "transparent", border: "none", outline: "none", color: CORES.texto, fontSize: 16, fontFamily: FONTES.corpo }}
          />
          <button type="button" onClick={onFechar} aria-label="Fechar busca" style={{ width: 40, height: 40, borderRadius: 10, border: "none", background: SUPERFICIE.cartaoElevado, color: CORES.texto, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </label>

        <div style={{ overflowY: "auto", padding: 8 }}>
          {!secoes && termo.trim().length < 2 && <p style={{ margin: 0, padding: "14px 10px", fontSize: 14, color: "#A1A1AA" }}>Digite pelo menos 2 letras. Ex.: nome do condomínio, do colaborador ou o protocolo de uma solicitação.</p>}
          {carregando && termo.trim().length >= 2 && !resultado && <p style={{ margin: 0, padding: "14px 10px", fontSize: 14, color: "#A1A1AA" }}>Buscando…</p>}
          {erro && <p style={{ margin: 0, padding: "14px 10px", fontSize: 14, color: STATUS.atencaoTexto }}>{erro}</p>}
          {resultado && !erro && itens.length === 0 && termo.trim().length >= 2 && !carregando && (
            <p style={{ margin: 0, padding: "14px 10px", fontSize: 14, color: "#A1A1AA" }}>Nada encontrado para “{resultado.termo}”.</p>
          )}
          {categorias.map(([cat, lista]) => (
            <div key={cat} style={{ marginBottom: 6 }}>
              <p style={{ margin: "8px 10px 4px", fontSize: 11.5, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#A1A1AA" }}>{cat}</p>
              {lista.map((i) => (
                <button
                  key={i.chave}
                  type="button"
                  onClick={() => abrir(i)}
                  style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "10px", minHeight: 52, borderRadius: 10, border: "none", background: "transparent", color: CORES.texto, cursor: "pointer", textAlign: "left", fontFamily: FONTES.corpo }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = SUPERFICIE.cartaoElevado)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <span style={{ width: 34, height: 34, borderRadius: 9, background: STATUS.acaoSuave, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                    <Icone nome={i.icone} tamanho={17} cor={STATUS.acaoClaro} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.titulo}</span>
                    <span style={{ display: "block", fontSize: 12.5, color: "#A1A1AA", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.detalhe}</span>
                  </span>
                  <Icone nome="seta" tamanho={14} cor="#71717A" />
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
