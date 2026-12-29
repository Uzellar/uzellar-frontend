// Tela inicial (12/2026): "Precisa de atenção", resumo do dia e últimas
// telas abertas. Tudo vem das MESMAS rotas do servidor que as telas já
// usam, e só para as telas que estão no menu da pessoa — então cada
// perfil vê apenas o que já tinha permissão de ver. Se uma consulta
// falhar, aquele item simplesmente não aparece (nada é inventado).

import { API_URL, authHeaders, getToken } from "./api";
import { consultar } from "./consulta";
import { hojeBr, somarDiasBr } from "./supervisao";
import { ABAS, BASE_POSTOS, hojeBrasilia } from "./postos";
import type { TomStatus } from "../theme";
import type { NomeIcone } from "../components/Icone";

export function usuarioAtual(): string {
  try {
    const parte = (getToken() ?? "").split(".")[1];
    const dados = JSON.parse(atob(parte.replace(/-/g, "+").replace(/_/g, "/")));
    return String(dados.sub ?? dados.id ?? "anonimo");
  } catch {
    return "anonimo";
  }
}

// ---------------------------------------------------------------- recentes
export interface Recente {
  rota: string;
  em: number;
}

const chaveRecentes = () => `uzellar_recentes_${usuarioAtual()}`;

export function lerRecentes(): Recente[] {
  try {
    const v = JSON.parse(localStorage.getItem(chaveRecentes()) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.rota === "string" && typeof r.em === "number") : [];
  } catch {
    return [];
  }
}

export function registrarRecente(rota: string) {
  try {
    const lista = [{ rota, em: Date.now() }, ...lerRecentes().filter((r) => r.rota !== rota)].slice(0, 8);
    localStorage.setItem(chaveRecentes(), JSON.stringify(lista));
  } catch {
    /* sem armazenamento */
  }
}

export function quandoFoi(em: number): string {
  const min = Math.round((Date.now() - em) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

// ---------------------------------------------------------------- painel
export interface Pendencia {
  id: string;
  tom: TomStatus;
  icone: NomeIcone;
  titulo: string;
  detalhe: string;
  rota: string;
  acao: string;
}

export interface Indicador {
  id: string;
  rotulo: string;
  valor: string;
  complemento: string;
  tom: TomStatus;
  rota: string;
  progresso?: number; // 0 a 1
}

export interface Painel {
  indicadores: Indicador[];
  pendencias: Pendencia[];
  falhas: string[]; // nomes das consultas que não responderam
  atualizadoEm: number;
}

// Consulta compartilhada com o Acompanhamento Operacional (lib/consulta.ts).
const obter = <T,>(url: string) => consultar<T>(url);

// Executa consultas em lotes pequenos (não sobrecarrega o servidor).
async function emLotes<E, R>(itens: E[], tamanho: number, fn: (e: E) => Promise<R>): Promise<(R | null)[]> {
  const saida: (R | null)[] = [];
  for (let i = 0; i < itens.length; i += tamanho) {
    const parte = await Promise.all(itens.slice(i, i + tamanho).map((e) => fn(e).catch(() => null)));
    saida.push(...parte);
  }
  return saida;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function listaCurta(nomes: string[], max = 3): string {
  if (nomes.length <= max) return nomes.join(" · ");
  return `${nomes.slice(0, max).join(" · ")} e mais ${nomes.length - max}`;
}

interface PostoResumoInicio {
  nome: string;
  pendentes: number;
  vermelhos: number;
  total: number;
}

async function painelPostos(ind: Indicador[], pend: Pendencia[]) {
  const hoje = hojeBrasilia();
  const porAba = await Promise.all(
    ABAS.map((a) => obter<{ postos: PostoResumoInicio[] }>(`${BASE_POSTOS}/lista?data=${hoje}&aba=${a.aba}`).then((d) => ({ aba: a, postos: d.postos ?? [] }))),
  );
  let pendentes = 0;
  let total = 0;
  const comPendencia: string[] = [];
  const partes: string[] = [];
  for (const { aba, postos } of porAba) {
    const p = postos.reduce((s, x) => s + (x.pendentes || 0), 0);
    pendentes += p;
    total += postos.reduce((s, x) => s + (x.total || 0), 0);
    if (p > 0) partes.push(`${aba.titulo.replace(/^[^\p{L}]+/u, "")}: ${p}`);
    for (const x of postos) if (x.pendentes > 0 && !comPendencia.includes(x.nome)) comPendencia.push(x.nome);
  }
  ind.push({
    id: "postos",
    rotulo: "Postos a confirmar hoje",
    valor: String(pendentes),
    complemento: pendentes === 0 ? "Tudo confirmado" : plural(comPendencia.length, "posto com pendência", "postos com pendência"),
    tom: pendentes === 0 ? "concluido" : "pendente",
    rota: "/confirmacao-posto",
  });
  if (pendentes > 0) {
    pend.push({
      id: "postos",
      tom: "pendente",
      icone: "escudo",
      titulo: `${plural(pendentes, "colaborador aguardando", "colaboradores aguardando")} confirmação`,
      detalhe: `${listaCurta(comPendencia)}${partes.length ? ` — ${partes.join(" · ")}` : ""}`,
      rota: "/confirmacao-posto",
      acao: "Confirmar",
    });
  }
  void total;
}

interface GestaoInicio {
  semana: { rotulo: string; encerrada: boolean; total: number; visitados: number; pendentes: number; condominios: { nome: string; visitado: boolean }[] };
}

async function painelVisitas(ind: Indicador[], pend: Pendencia[]) {
  const params = new URLSearchParams({ periodo: "semana", data: hojeBrasilia() });
  const d = await obter<GestaoInicio>(`${API_URL}/api/visitas/gestao?${params.toString()}`);
  const s = d.semana;
  if (!s || !s.total) return;
  const faltam = s.condominios.filter((c) => !c.visitado).map((c) => c.nome);
  ind.push({
    id: "visitas",
    rotulo: "Visitas da semana",
    valor: `${s.visitados} / ${s.total}`,
    complemento: s.pendentes === 0 ? "Todos os condomínios visitados" : `${plural(s.pendentes, "condomínio falta", "condomínios faltam")}`,
    tom: s.pendentes === 0 ? "concluido" : "pendente",
    rota: "/dashboard-supervisao",
    progresso: s.total ? s.visitados / s.total : 0,
  });
  if (s.pendentes > 0) {
    pend.push({
      id: "visitas",
      tom: "atencao",
      icone: "visitas",
      titulo: `${plural(s.pendentes, "condomínio", "condomínios")} sem visita nesta semana`,
      detalhe: `${listaCurta(faltam)} — a semana fecha no domingo`,
      rota: "/dashboard-supervisao",
      acao: "Ver",
    });
  }
}

// Pendências dos supervisores (12/2026) — só Administrador Master (a rota
// só está no menu dele). Mesmo resumo da tela do painel.
interface PainelSupervisaoInicio {
  indicadores: { comPendencias: number; naoRegularizadas: number; tratadas: number; semConfiguracao: number; totalSupervisores: number };
  supervisores: { nome: string; semTratativa: number; abertas: number; configurado: boolean }[];
}

async function painelSupervisores(ind: Indicador[], pend: Pendencia[]) {
  // Últimos 7 dias, igual ao painel inicial (antes: semana atual, que
  // zerava toda segunda-feira com pendências ainda em aberto).
  const ate = hojeBr();
  const d = await obter<PainelSupervisaoInicio>(`${API_URL}/api/supervisao/painel?${new URLSearchParams({ de: somarDiasBr(ate, -6), ate })}`);
  const i = d.indicadores;
  if (!i || !i.totalSupervisores) return;
  const semTratativa = d.supervisores.reduce((t, s) => t + s.semTratativa, 0);
  const comSemTratativa = d.supervisores.filter((s) => s.semTratativa > 0).sort((a, b) => b.semTratativa - a.semTratativa);
  ind.push({
    id: "supervisores",
    rotulo: "Pendências dos supervisores",
    valor: String(i.naoRegularizadas),
    complemento:
      i.naoRegularizadas === 0
        ? "Nenhuma em aberto nos últimos 7 dias"
        : `${plural(i.comPendencias, "supervisor", "supervisores")} · ${semTratativa} sem tratativa`,
    tom: i.naoRegularizadas === 0 ? "concluido" : semTratativa > 0 ? "atencao" : "pendente",
    rota: "/pendencias-supervisores",
  });
  if (semTratativa > 0) {
    pend.push({
      id: "supervisores",
      tom: "atencao",
      icone: "alerta",
      titulo: `${plural(semTratativa, "pendência de supervisor", "pendências de supervisores")} sem tratativa`,
      detalhe: listaCurta(comSemTratativa.map((s) => `${s.nome} (${s.semTratativa})`), 3),
      rota: "/pendencias-supervisores",
      acao: "Tratar",
    });
  } else if (i.naoRegularizadas > 0) {
    pend.push({
      id: "supervisores",
      tom: "pendente",
      icone: "alerta",
      titulo: `${plural(i.naoRegularizadas, "pendência de supervisor tratada", "pendências de supervisores tratadas")}, aguardando regularização`,
      detalhe: "Já conversado ou orientado — falta regularizar",
      rota: "/pendencias-supervisores",
      acao: "Ver",
    });
  }
  if (i.semConfiguracao > 0) {
    const nomes = d.supervisores.filter((s) => !s.configurado).map((s) => s.nome);
    pend.push({
      id: "supervisores",
      tom: "pendente",
      icone: "ajustes",
      titulo: `${plural(i.semConfiguracao, "supervisor sem área definida", "supervisores sem área definida")} no painel`,
      detalhe: listaCurta(nomes, 3),
      rota: "/pendencias-supervisores",
      acao: "Configurar",
    });
  }
}

interface SolicitacaoInicio {
  protocolo: string;
  criadoEm: string;
}

interface ResumoSolicitacoes {
  abertas: number;
  maisAntiga: string | null;
  condominios: { id: string; nome: string; abertas: number }[];
}

// Resumo das solicitações abertas numa consulta só (GET /api/painel/
// solicitacoes-abertas, 12/2026). Se o servidor ainda não tiver essa rota,
// usa o jeito antigo (uma consulta por condomínio).
async function resumoSolicitacoes(): Promise<{ abertas: number; maisAntiga: number | null; onde: string[] }> {
  const r = await fetch(`${API_URL}/api/painel/solicitacoes-abertas`, { headers: authHeaders() });
  if (r.ok) {
    const d = (await r.json()) as ResumoSolicitacoes;
    return { abertas: d.abertas, maisAntiga: d.maisAntiga ? Date.parse(d.maisAntiga) : null, onde: d.condominios.map((c) => c.nome) };
  }
  if (r.status !== 404) throw new Error(String(r.status));
  return resumoSolicitacoesAntigo();
}

async function painelSolicitacoes(ind: Indicador[], pend: Pendencia[]) {
  const { abertas, maisAntiga, onde } = await resumoSolicitacoes();
  montarSolicitacoes(ind, pend, abertas, maisAntiga, onde);
}

async function resumoSolicitacoesAntigo(): Promise<{ abertas: number; maisAntiga: number | null; onde: string[] }> {
  const condominios = await obter<{ id: string; nome: string }[]>(`${API_URL}/api/condominios`);
  const resultados = await emLotes(condominios, 6, (c) =>
    obter<SolicitacaoInicio[]>(`${API_URL}/api/solicitacoes?${new URLSearchParams({ condominioId: c.id, status: "ABERTA" }).toString()}`).then((lista) => ({ c, lista: Array.isArray(lista) ? lista : [] })),
  );
  if (resultados.every((r) => r === null) && condominios.length > 0) throw new Error("sem resposta");
  let abertas = 0;
  let maisAntiga: number | null = null;
  const onde: string[] = [];
  for (const r of resultados) {
    if (!r || r.lista.length === 0) continue;
    abertas += r.lista.length;
    onde.push(r.c.nome);
    for (const s of r.lista) {
      const t = Date.parse(s.criadoEm);
      if (!Number.isNaN(t) && (maisAntiga === null || t < maisAntiga)) maisAntiga = t;
    }
  }
  return { abertas, maisAntiga, onde };
}

function montarSolicitacoes(ind: Indicador[], pend: Pendencia[], abertas: number, maisAntiga: number | null, onde: string[]) {
  ind.push({
    id: "solicitacoes",
    rotulo: "Solicitações abertas",
    valor: String(abertas),
    complemento: abertas === 0 ? "Nenhuma aguardando" : `em ${plural(onde.length, "condomínio", "condomínios")}`,
    tom: abertas === 0 ? "concluido" : "pendente",
    rota: "/solicitacoes",
  });
  if (abertas > 0) {
    const dias = maisAntiga === null ? null : Math.floor((Date.now() - maisAntiga) / 86400000);
    pend.push({
      id: "solicitacoes",
      tom: dias !== null && dias >= 2 ? "atencao" : "pendente",
      icone: "mensagem",
      titulo: `${plural(abertas, "solicitação aguardando", "solicitações aguardando")} atendimento`,
      detalhe: `Solicita Rápido — ${listaCurta(onde)}${dias !== null && dias >= 1 ? ` · a mais antiga há ${plural(dias, "dia", "dias")}` : ""}`,
      rota: "/solicitacoes",
      acao: "Atender",
    });
  }
}

interface UniformeInicio {
  nome: string;
  tamanho: string;
  saldo: number;
  estoqueMinimo: number;
  ativo: boolean;
  estoqueBaixo: boolean;
  linha?: string;
}

async function painelEstoque(ind: Indicador[], pend: Pendencia[]) {
  const lista = await obter<UniformeInicio[]>(`${API_URL}/api/estoque/uniformes`);
  // Só conta uniformes com estoque mínimo cadastrado (mínimo 0 não é alerta).
  const baixos = lista.filter((u) => u.ativo !== false && u.estoqueBaixo && u.estoqueMinimo > 0);
  const zerados = baixos.filter((u) => u.saldo <= 0);
  ind.push({
    id: "estoque",
    rotulo: "Uniformes com estoque baixo",
    valor: String(baixos.length),
    complemento: baixos.length === 0 ? "Nenhum abaixo do mínimo" : zerados.length ? `${plural(zerados.length, "zerado", "zerados")}` : "abaixo do mínimo",
    tom: baixos.length === 0 ? "concluido" : zerados.length ? "atencao" : "pendente",
    rota: "/estoque/uniformes",
  });
  if (baixos.length > 0) {
    const nomes = baixos
      .sort((a, b) => a.saldo - a.estoqueMinimo - (b.saldo - b.estoqueMinimo))
      .map((u) => `${u.nome} ${u.tamanho} (${u.saldo}/${u.estoqueMinimo})`);
    pend.push({
      id: "estoque",
      tom: zerados.length ? "atencao" : "pendente",
      icone: "estoque",
      titulo: `${plural(baixos.length, "uniforme", "uniformes")} abaixo do estoque mínimo`,
      detalhe: listaCurta(nomes, 2),
      rota: "/estoque/uniformes",
      acao: "Repor",
    });
  }

  // Estoque de materiais (12/2026): só entra em "Precisa de atenção".
  // Confere a linha de cada item (servidor antigo ignora o filtro).
  try {
    const mats = (await obter<UniformeInicio[]>(`${API_URL}/api/estoque/uniformes?linha=MATERIAL`)).filter((u) => u.linha === "MATERIAL");
    const mBaixos = mats.filter((u) => u.ativo !== false && u.estoqueBaixo && u.estoqueMinimo > 0);
    if (mBaixos.length > 0) {
      const mZerados = mBaixos.filter((u) => u.saldo <= 0);
      pend.push({
        id: "estoque-materiais",
        tom: mZerados.length ? "atencao" : "pendente",
        icone: "estoque",
        titulo: `${plural(mBaixos.length, "material", "materiais")} abaixo do estoque mínimo`,
        detalhe: listaCurta(
          mBaixos.sort((a, b) => a.saldo - a.estoqueMinimo - (b.saldo - b.estoqueMinimo)).map((u) => `${u.nome} ${u.tamanho} (${u.saldo}/${u.estoqueMinimo})`),
          2,
        ),
        rota: "/estoque/uniformes?linha=MATERIAL",
        acao: "Repor",
      });
    }
  } catch {
    /* sem materiais ou servidor antigo: não mostra nada */
  }
}

const CACHE_MS = 3 * 60 * 1000;
const chavePainel = () => `uzellar_inicio_painel_${usuarioAtual()}`;

export function painelEmCache(): Painel | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(chavePainel()) ?? "null");
    if (v && typeof v.atualizadoEm === "number" && Date.now() - v.atualizadoEm < CACHE_MS) return v as Painel;
  } catch {
    /* sem armazenamento */
  }
  return null;
}

// rotas = telas que estão no menu da pessoa.
export async function carregarPainel(rotas: Set<string>): Promise<Painel> {
  const indicadores: Indicador[] = [];
  const pendencias: Pendencia[] = [];
  const falhas: string[] = [];
  const tarefas: [string, boolean, () => Promise<void>][] = [
    ["Confirmação de posto", rotas.has("/confirmacao-posto"), () => painelPostos(indicadores, pendencias)],
    ["Visitas", rotas.has("/dashboard-supervisao"), () => painelVisitas(indicadores, pendencias)],
    ["Pendências dos supervisores", rotas.has("/pendencias-supervisores"), () => painelSupervisores(indicadores, pendencias)],
    ["Solicita Rápido", rotas.has("/solicitacoes"), () => painelSolicitacoes(indicadores, pendencias)],
    ["Estoque de uniformes", rotas.has("/estoque/uniformes"), () => painelEstoque(indicadores, pendencias)],
  ];
  await Promise.all(tarefas.filter(([, ok]) => ok).map(([nome, , fn]) => fn().catch(() => falhas.push(nome))));
  const ordemInd = ["postos", "visitas", "supervisores", "solicitacoes", "estoque"];
  indicadores.sort((a, b) => ordemInd.indexOf(a.id) - ordemInd.indexOf(b.id));
  const peso: Record<TomStatus, number> = { atencao: 0, pendente: 1, acao: 2, neutro: 3, concluido: 4 };
  pendencias.sort((a, b) => peso[a.tom] - peso[b.tom] || ordemInd.indexOf(a.id) - ordemInd.indexOf(b.id));
  const painel: Painel = { indicadores, pendencias, falhas, atualizadoEm: Date.now() };
  try {
    sessionStorage.setItem(chavePainel(), JSON.stringify(painel));
  } catch {
    /* sem armazenamento */
  }
  window.dispatchEvent(new CustomEvent("uzellar-painel"));
  return painel;
}

// Uma carga por vez (Início e sino de pendências usam a mesma): se já há
// uma em andamento, devolve a mesma promessa; se há resumo recente, usa-o.
let cargaEmAndamento: Promise<Painel> | null = null;
export function obterPainel(rotas: Set<string>, forcar = false): Promise<Painel> {
  if (!forcar) {
    const c = painelEmCache();
    if (c) return Promise.resolve(c);
  }
  if (!cargaEmAndamento) cargaEmAndamento = carregarPainel(rotas).finally(() => (cargaEmAndamento = null));
  return cargaEmAndamento;
}

// Rotas do menu que têm pendências no painel.
export const ROTAS_PAINEL = ["/confirmacao-posto", "/dashboard-supervisao", "/pendencias-supervisores", "/solicitacoes", "/estoque/uniformes"];
