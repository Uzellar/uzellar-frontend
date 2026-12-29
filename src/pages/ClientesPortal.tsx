import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import NavAdmin from "../components/NavAdmin";
import { API_URL, authHeaders } from "../lib/api";
import { CORES, FONTES, estiloBotaoSecundario, estiloCartaoVidro, estiloBotaoAcao } from "../theme";
import { NOME_MODULO, apiPortal, corpo, dataHoraBr, type ClientePortal, type HistoricoCliente, type Modulos } from "../lib/portalCliente";
import Emoji, { limpo } from "../components/Emoji";
import { destaque } from "../lib/destaque";

// CLIENTES DO PORTAL (12/2026) — só Administrador Master.
// Cadastro dos clientes da Ulrik que entram no Portal do Cliente:
// dados, condomínios vinculados, módulos liberados (cada um separado),
// senha, suspender/reativar e histórico de tudo o que foi alterado.

const campo: CSSProperties = {
  height: 40,
  borderRadius: 8,
  background: "rgba(255,255,255,0.04)",
  border: `1px solid ${CORES.borda}`,
  color: CORES.texto,
  padding: "0 10px",
  fontSize: 14,
  fontFamily: FONTES.corpo,
  colorScheme: "dark",
  boxSizing: "border-box",
  width: "100%",
};
const areaTexto: CSSProperties = { ...campo, height: 70, padding: "8px 10px", resize: "vertical" };
const rotulo: CSSProperties = { fontSize: 12, color: CORES.textoSecundario, margin: "0 0 6px", display: "block", fontFamily: FONTES.corpo };
const bloco: CSSProperties = { marginBottom: 12 };

const MODULOS: (keyof Modulos)[] = ["solicita", "zellarhub", "visitas"];

function Janela({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  return (
    <div
      onClick={aoFechar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 12px", overflowY: "auto" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ background: CORES.superficie, border: `1px solid ${CORES.borda}`, borderRadius: 16, width: "100%", maxWidth: 680, padding: "18px 20px", color: CORES.texto, fontFamily: FONTES.corpo }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10 }}>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 800, fontFamily: FONTES.titulo }}>{titulo}</p>
          <button type="button" onClick={aoFechar} style={{ ...estiloBotaoSecundario, height: 34, padding: "0 14px", fontSize: 13 }}>
            Fechar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Interruptor({ ligado, onChange, texto, detalhe }: { ligado: boolean; onChange: (v: boolean) => void; texto: string; detalhe?: string }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!ligado)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        textAlign: "left",
        padding: "10px 12px",
        borderRadius: 10,
        border: `1px solid ${ligado ? "rgba(34,197,94,0.45)" : CORES.borda}`,
        background: ligado ? "rgba(34,197,94,0.08)" : "transparent",
        color: CORES.texto,
        cursor: "pointer",
        fontFamily: FONTES.corpo,
        marginBottom: 8,
      }}
    >
      <span style={{ width: 38, height: 22, borderRadius: 999, background: ligado ? "#22c55e" : "rgba(255,255,255,0.15)", position: "relative", flexShrink: 0 }}>
        <span style={{ position: "absolute", top: 3, left: ligado ? 19 : 3, width: 16, height: 16, borderRadius: 999, background: "#fff", transition: "left .15s" }} />
      </span>
      <span style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 14, fontWeight: 700 }}>
          {texto} <span style={{ fontSize: 12, fontWeight: 600, color: ligado ? "#22c55e" : CORES.textoMuted }}>{ligado ? "liberado" : "bloqueado"}</span>
        </span>
        {detalhe && <span style={{ fontSize: 12, color: CORES.textoMuted }}>{detalhe}</span>}
      </span>
    </button>
  );
}

function EscolhaCondominios({ todos, escolhidos, onChange }: { todos: { id: string; nome: string }[]; escolhidos: string[]; onChange: (ids: string[]) => void }) {
  const [busca, setBusca] = useState("");
  const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const lista = todos.filter((c) => normal(c.nome).includes(normal(busca)));
  const alternar = (id: string) => onChange(escolhidos.includes(id) ? escolhidos.filter((x) => x !== id) : [...escolhidos, id]);
  return (
    <div>
      <input style={{ ...campo, marginBottom: 8 }} placeholder={limpo("🔍 Buscar condomínio")} value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div style={{ maxHeight: 220, overflowY: "auto", border: `1px solid ${CORES.borda}`, borderRadius: 10, padding: 6 }}>
        {lista.map((c) => (
          <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 6px", fontSize: 13, cursor: "pointer" }}>
            <input type="checkbox" checked={escolhidos.includes(c.id)} onChange={() => alternar(c.id)} />
            {c.nome}
          </label>
        ))}
        {lista.length === 0 && <p style={{ fontSize: 12, color: CORES.textoMuted, margin: 6 }}>Nenhum condomínio encontrado.</p>}
      </div>
      <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "6px 0 0" }}>{escolhidos.length} condomínio(s) escolhido(s)</p>
    </div>
  );
}

interface Formulario {
  nome: string;
  email: string;
  telefone: string;
  documento: string;
  cargo: string;
  observacao: string;
  senha: string;
  condominioIds: string[];
  modulos: Modulos;
}

const VAZIO: Formulario = {
  nome: "",
  email: "",
  telefone: "",
  documento: "",
  cargo: "",
  observacao: "",
  senha: "",
  condominioIds: [],
  modulos: { solicita: true, zellarhub: false, visitas: false },
};

function FormCliente({
  inicial,
  novo,
  condominios,
  salvando,
  erro,
  onSalvar,
}: {
  inicial: Formulario;
  novo: boolean;
  condominios: { id: string; nome: string }[];
  salvando: boolean;
  erro: string | null;
  onSalvar: (f: Formulario) => void;
}) {
  const [f, setF] = useState<Formulario>(inicial);
  const mudar = (campoNome: keyof Formulario, valor: unknown) => setF((a) => ({ ...a, [campoNome]: valor }));
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <div style={bloco}>
          <span style={rotulo}>Nome *</span>
          <input style={campo} value={f.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={120} placeholder="Ex.: Maria Souza (síndica)" />
        </div>
        <div style={bloco}>
          <span style={rotulo}>E-mail (login) *</span>
          <input style={campo} type="email" value={f.email} onChange={(e) => mudar("email", e.target.value)} maxLength={160} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Telefone</span>
          <input style={campo} value={f.telefone} onChange={(e) => mudar("telefone", e.target.value)} maxLength={30} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>CPF/CNPJ</span>
          <input style={campo} value={f.documento} onChange={(e) => mudar("documento", e.target.value)} maxLength={30} />
        </div>
        <div style={bloco}>
          <span style={rotulo}>Cargo / função</span>
          <input style={campo} value={f.cargo} onChange={(e) => mudar("cargo", e.target.value)} maxLength={80} placeholder="Síndico, administradora, gerente predial..." />
        </div>
        {novo && (
          <div style={bloco}>
            <span style={rotulo}>Senha inicial * (mín. 6)</span>
            <input style={campo} type="text" value={f.senha} onChange={(e) => mudar("senha", e.target.value)} maxLength={100} autoComplete="new-password" />
          </div>
        )}
      </div>
      <div style={bloco}>
        <span style={rotulo}>Observação interna</span>
        <textarea style={areaTexto} value={f.observacao} onChange={(e) => mudar("observacao", e.target.value)} maxLength={500} />
      </div>

      <p style={{ fontSize: 14, fontWeight: 700, margin: "6px 0 8px" }}>Módulos liberados</p>
      {MODULOS.map((m) => (
        <Interruptor
          key={m}
          ligado={f.modulos[m]}
          onChange={(v) => mudar("modulos", { ...f.modulos, [m]: v })}
          texto={NOME_MODULO[m]}
          detalhe={m === "zellarhub" ? "Em construção (fase 2): o cliente verá \"Em breve\"." : m === "visitas" ? "Só visitas concluídas registradas no sistema." : "Somente leitura: o cliente acompanha, não altera."}
        />
      ))}

      <p style={{ fontSize: 14, fontWeight: 700, margin: "12px 0 8px" }}>Condomínios vinculados *</p>
      <EscolhaCondominios todos={condominios} escolhidos={f.condominioIds} onChange={(ids) => mudar("condominioIds", ids)} />

      {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "12px 0 0" }}>{erro}</p>}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
        <button type="button" disabled={salvando} onClick={() => onSalvar(f)} style={{ ...estiloBotaoAcao, height: 42, padding: "0 22px", fontSize: 14, opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Salvando..." : novo ? "Criar acesso" : "Salvar alterações"}
        </button>
      </div>
    </div>
  );
}

function DetalheCliente({
  cliente,
  condominios,
  aoFechar,
  aoMudar,
}: {
  cliente: ClientePortal;
  condominios: { id: string; nome: string }[];
  aoFechar: () => void;
  aoMudar: (c: ClientePortal) => void;
}) {
  const [aba, setAba] = useState<"dados" | "acesso" | "historico">("dados");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [historico, setHistorico] = useState<HistoricoCliente[] | null>(null);
  const [senha, setSenha] = useState("");
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    if (aba === "historico") apiPortal<HistoricoCliente[]>(`/admin/clientes/${cliente.id}/historico`).then(setHistorico).catch((e) => setErro(e.message));
  }, [aba, cliente.id]);

  const salvar = async (f: Formulario) => {
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const c = await apiPortal<ClientePortal>(
        `/admin/clientes/${cliente.id}`,
        corpo("PATCH", {
          nome: f.nome,
          email: f.email,
          telefone: f.telefone,
          documento: f.documento,
          cargo: f.cargo,
          observacao: f.observacao,
          condominioIds: f.condominioIds,
          modulos: f.modulos,
        }),
      );
      aoMudar(c);
      setAviso("Alterações salvas.");
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  const acao = async (caminho: string, dados: unknown, mensagem: string) => {
    setSalvando(true);
    setErro(null);
    setAviso(null);
    try {
      const r = await apiPortal<any>(`/admin/clientes/${cliente.id}/${caminho}`, corpo("POST", dados));
      if (r && r.id) aoMudar(r as ClientePortal);
      setAviso(mensagem);
      setSenha("");
      setMotivo("");
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setSalvando(false);
    }
  };

  const botaoAba = (valor: typeof aba, texto: string) => (
    <button
      type="button"
      onClick={() => setAba(valor)}
      style={{ fontSize: 12, padding: "7px 12px", borderRadius: 999, border: aba === valor ? "1px solid transparent" : `1px solid ${CORES.borda}`, background: aba === valor ? destaque().forte : "transparent", color: aba === valor ? "#fff" : CORES.textoSecundario, cursor: "pointer", fontWeight: 600 }}
    >
      {texto}
    </button>
  );

  return (
    <Janela titulo={cliente.nome} aoFechar={aoFechar}>
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {botaoAba("dados", "Dados e permissões")}
        {botaoAba("acesso", "Senha e suspensão")}
        {botaoAba("historico", "Histórico")}
      </div>
      {aviso && <p style={{ fontSize: 13, color: "#22c55e", margin: "0 0 10px" }}>{aviso}</p>}

      {aba === "dados" && (
        <FormCliente
          novo={false}
          condominios={condominios}
          salvando={salvando}
          erro={erro}
          onSalvar={salvar}
          inicial={{
            nome: cliente.nome,
            email: cliente.email,
            telefone: cliente.telefone ?? "",
            documento: cliente.documento ?? "",
            cargo: cliente.cargo ?? "",
            observacao: cliente.observacao ?? "",
            senha: "",
            condominioIds: cliente.condominios.map((c) => c.id),
            modulos: cliente.modulos,
          }}
        />
      )}

      {aba === "acesso" && (
        <div>
          <p style={{ fontSize: 14, fontWeight: 700, margin: "0 0 8px" }}>Redefinir senha</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20 }}>
            <input style={{ ...campo, maxWidth: 280 }} placeholder="Nova senha (mín. 6)" value={senha} onChange={(e) => setSenha(e.target.value)} maxLength={100} autoComplete="new-password" />
            <button
              type="button"
              disabled={salvando}
              onClick={() => (senha.trim().length >= 6 ? acao("senha", { senha: senha.trim() }, "Senha redefinida. Passe a nova senha ao cliente.") : setErro("A senha precisa ter pelo menos 6 caracteres."))}
              style={{ ...estiloBotaoSecundario, height: 40, padding: "0 16px", fontSize: 13 }}
            >
              Salvar senha
            </button>
          </div>

          <p style={{ fontSize: 14, fontWeight: 700, margin: "0 0 4px" }}>{cliente.ativo ? "Suspender acesso" : "Reativar acesso"}</p>
          <p style={{ fontSize: 12, color: CORES.textoMuted, margin: "0 0 8px" }}>
            {cliente.ativo
              ? "O cliente deixa de entrar na hora. Cadastro, condomínios e permissões ficam guardados."
              : "O acesso está suspenso. Ao reativar, o cliente volta a entrar com a mesma senha."}
          </p>
          <textarea style={areaTexto} placeholder="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
            {cliente.ativo ? (
              <button type="button" disabled={salvando} onClick={() => acao("suspender", { motivo: motivo.trim() || undefined }, "Acesso suspenso.")} style={{ ...estiloBotaoAcao, background: "#dc2626", boxShadow: "none", height: 40, padding: "0 18px", fontSize: 13 }}>
                <Emoji>🚫 </Emoji>Suspender acesso
              </button>
            ) : (
              <button type="button" disabled={salvando} onClick={() => acao("reativar", { motivo: motivo.trim() || undefined }, "Acesso reativado.")} style={{ ...estiloBotaoAcao, background: "#16a34a", boxShadow: "none", height: 40, padding: "0 18px", fontSize: 13 }}>
                <Emoji>✅ </Emoji>Reativar acesso
              </button>
            )}
          </div>
          {erro && <p style={{ fontSize: 13, color: "#f87171", margin: "10px 0 0" }}>{erro}</p>}
        </div>
      )}

      {aba === "historico" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {!historico ? (
            <p style={{ fontSize: 13, color: CORES.textoSecundario }}>{erro ?? "Carregando..."}</p>
          ) : historico.length === 0 ? (
            <p style={{ fontSize: 13, color: CORES.textoSecundario }}>Sem registros.</p>
          ) : (
            historico.map((h, i) => (
              <div key={i} style={{ fontSize: 13, color: CORES.textoSecundario, borderLeft: `2px solid ${CORES.borda}`, paddingLeft: 10 }}>
                <span style={{ fontSize: 12, color: CORES.textoMuted }}>
                  {dataHoraBr(h.criadoEm)} · {h.usuarioNome ?? "Sistema"}
                </span>
                <br />
                {h.descricao}
              </div>
            ))
          )}
        </div>
      )}
    </Janela>
  );
}

export default function ClientesPortal() {
  const [clientes, setClientes] = useState<ClientePortal[]>([]);
  const [condominios, setCondominios] = useState<{ id: string; nome: string }[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [erroNovo, setErroNovo] = useState<string | null>(null);
  const [salvandoNovo, setSalvandoNovo] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      setClientes(await apiPortal<ClientePortal[]>("/admin/clientes"));
      setErro(null);
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
    fetch(`${API_URL}/api/condominios`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: any[]) =>
        setCondominios(
          (Array.isArray(lista) ? lista : [])
            .map((c) => ({ id: c.id, nome: c.nome }))
            .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
        ),
      )
      .catch(() => setCondominios([]));
  }, [carregar]);

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return clientes;
    return clientes.filter((c) => [c.nome, c.email, c.cargo, ...c.condominios.map((x) => x.nome)].some((x) => (x ?? "").toLowerCase().includes(t)));
  }, [busca, clientes]);

  const criar = async (f: Formulario) => {
    if (!f.nome.trim() || !f.email.trim()) return setErroNovo("Informe o nome e o e-mail.");
    if (f.senha.trim().length < 6) return setErroNovo("A senha precisa ter pelo menos 6 caracteres.");
    if (!f.condominioIds.length) return setErroNovo("Escolha pelo menos um condomínio.");
    setSalvandoNovo(true);
    setErroNovo(null);
    try {
      const c = await apiPortal<ClientePortal>(
        "/admin/clientes",
        corpo("POST", {
          nome: f.nome.trim(),
          email: f.email.trim(),
          telefone: f.telefone.trim() || undefined,
          documento: f.documento.trim() || undefined,
          cargo: f.cargo.trim() || undefined,
          observacao: f.observacao.trim() || undefined,
          senha: f.senha.trim(),
          condominioIds: f.condominioIds,
          modulos: f.modulos,
        }),
      );
      setNovo(false);
      await carregar();
      setAberto(c.id);
    } catch (e: any) {
      setErroNovo(e.message);
    } finally {
      setSalvandoNovo(false);
    }
  };

  const clienteAberto = clientes.find((c) => c.id === aberto) ?? null;
  const ativos = clientes.filter((c) => c.ativo).length;

  return (
    <div style={{ background: CORES.fundo, minHeight: "100vh", display: "flex" }}>
      <NavAdmin />
      <div style={{ flex: 1, padding: "2.5rem 1.5rem", minWidth: 0 }}>
        <div style={{ maxWidth: 1060, margin: "0 auto", fontFamily: FONTES.corpo }}>
          <p className="uz-titulo" style={{ fontSize: 26, fontWeight: 900, color: CORES.texto, margin: "0 0 4px", fontFamily: FONTES.titulo, letterSpacing: "-0.03em" }}>Clientes do portal</p>
          <p style={{ fontSize: 13, color: CORES.textoSecundario, margin: "0 0 16px" }}>
            Quem entra no Portal do Cliente, em quais condomínios e com quais módulos. {clientes.length > 0 && `${ativos} ativo(s) de ${clientes.length}.`}
          </p>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
            <button type="button" onClick={() => { setErroNovo(null); setNovo(true); }} style={{ ...estiloBotaoAcao, height: 42, padding: "0 20px", fontSize: 14 }}>
              ＋ Novo cliente
            </button>
            <input style={{ ...campo, maxWidth: 360 }} placeholder={limpo("🔍 Buscar por nome, e-mail ou condomínio")} value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>

          {erro && <p style={{ fontSize: 13, color: "#f87171" }}>{erro}</p>}
          {carregando && clientes.length === 0 ? (
            <p style={{ fontSize: 13, color: CORES.textoSecundario }}>Carregando...</p>
          ) : lista.length === 0 ? (
            <div style={{ ...estiloCartaoVidro, padding: "2rem", textAlign: "center", color: CORES.textoSecundario, fontSize: 14 }}>
              {clientes.length === 0 ? "Nenhum cliente cadastrado ainda." : "Nenhum cliente encontrado."}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {lista.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setAberto(c.id)}
                  style={{ ...estiloCartaoVidro, padding: "14px 16px", textAlign: "left", cursor: "pointer", color: CORES.texto, fontFamily: FONTES.corpo, display: "flex", flexDirection: "column", gap: 6, opacity: c.ativo ? 1 : 0.65 }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 15, fontWeight: 700 }}>{c.nome}</span>
                    {c.cargo && <span style={{ fontSize: 12, color: CORES.textoSecundario }}>{c.cargo}</span>}
                    {!c.ativo && <span style={{ fontSize: 11, fontWeight: 700, color: "#f87171", border: "1px solid rgba(248,113,113,0.4)", borderRadius: 999, padding: "2px 8px" }}>Suspenso</span>}
                  </div>
                  <span style={{ fontSize: 12, color: CORES.textoMuted }}>
                    {c.email} · {c.condominios.length === 1 ? c.condominios[0].nome : `${c.condominios.length} condomínios`}
                  </span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {MODULOS.map((m) => (
                      <span
                        key={m}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          borderRadius: 999,
                          padding: "2px 9px",
                          color: c.modulos[m] ? "#22c55e" : CORES.textoMuted,
                          border: `1px solid ${c.modulos[m] ? "rgba(34,197,94,0.4)" : CORES.borda}`,
                          textDecoration: c.modulos[m] ? "none" : "line-through",
                        }}
                      >
                        {NOME_MODULO[m]}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {novo && (
        <Janela titulo="Novo cliente do portal" aoFechar={() => setNovo(false)}>
          <FormCliente inicial={VAZIO} novo condominios={condominios} salvando={salvandoNovo} erro={erroNovo} onSalvar={criar} />
        </Janela>
      )}
      {clienteAberto && (
        <DetalheCliente
          key={clienteAberto.id}
          cliente={clienteAberto}
          condominios={condominios}
          aoFechar={() => setAberto(null)}
          aoMudar={(c) => setClientes((lista) => lista.map((x) => (x.id === c.id ? c : x)))}
        />
      )}
    </div>
  );
}
