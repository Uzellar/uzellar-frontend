import { API_URL } from "./api";
import { consultar } from "./consulta";
import { BASE_MAPAS, formatarKm, hora, type MapaRonda } from "./mapaRonda";
import { BASE_POSTOS, type Aba, type PostoResumo } from "./postos";
import { hojeBr, segundaDaSemana, somarDiasBr, type Area, type CartaoSupervisor, type Categoria, type Painel } from "./supervisao";
import type { TomStatus } from "../theme";

// Acompanhamento Operacional (12/2026) — painel inicial do Administrador
// Master. Só LÊ rotas que já existiam e aplica as regras já em vigor:
// - meta de visitas: a do servidor (/api/visitas/gestao);
// - confirmação de posto: área do supervisor + condomínios liberados para ele;
//   atrasada 45 min depois do horário (08:45 no dia, 18:45 à noite); sem
//   nenhuma atividade no dia = possível folga, então não fica vermelho;
// - mapa de ronda: só para quem usa veículo.
// Nada é gravado. Consulta que falhar aparece como "Sem informação".

export type Periodo = "hoje" | "semana" | "semanaPassada";

export interface Celula {
  tom: TomStatus;
  texto: string;
  nota?: string;
}

export interface PostoPendente {
  id: string;
  nome: string;
  aba: Aba;
  pendentes: number;
}

export interface LinhaSupervisor {
  id: string;
  nome: string;
  area: Area | null;
  condominios: number;
  meta: Celula;
  postos: Celula;
  mapa: Celula;
  abertas: number;
  semTratativa: number;
  situacao: Celula;
  dias: { rotulo: string; texto: string; tom: TomStatus }[];
  postosPendentes: PostoPendente[];
  mapas: string[];
}

export interface CartaoIndicador {
  id: string;
  rotulo: string;
  valor: string;
  nota: string;
  tom: TomStatus;
  rota: string;
}

export interface Acompanhamento {
  periodo: Periodo;
  de: string; // intervalo das pendências mostradas
  ate: string;
  linhas: LinhaSupervisor[];
  indicadores: CartaoIndicador[];
  falhas: string[];
  plantaoDeOntem: boolean;
}

interface Meta {
  turno: Area;
  meta: number;
  total: number;
  diasAvaliados: number;
  diasAtingidos: number;
  atingida: boolean;
  dias: { rotulo: string; feitas: number; atingida: boolean; emAndamento: boolean }[];
}
interface Gestao {
  metas: Partial<Record<Area, number>>;
  supervisores: { nome: string; total: number; metas: Meta[] }[];
}
interface UsuarioLista {
  id: string;
  condominios?: { condominio: { id: string } }[];
}

const SEM_INFO: Celula = { tom: "neutro", texto: "Sem informação", nota: "não foi possível consultar" };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// Mesma comparação de nomes do servidor (sem acento, maiúsculas e espaços extras).
const chaveNome = (n: string) => (n ?? "").trim().replace(/\s+/g, " ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Minutos desde a meia-noite em Brasília.
function minutosAgora() {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Sao_Paulo" }).format(new Date()).split(":").map(Number);
  return h * 60 + m;
}

const INICIO_ABA: Record<Aba, { comeca: number; atrasa: number; hora: string }> = {
  DIURNO: { comeca: 6 * 60, atrasa: 8 * 60 + 45, hora: "06h" },
  LIMPEZA: { comeca: 8 * 60, atrasa: 8 * 60 + 45, hora: "08h" },
  NOTURNO: { comeca: 18 * 60, atrasa: 18 * 60 + 45, hora: "18h" },
};

// Categoria do painel de pendências → célula (semana).
function celulaCategoria(c: Categoria, texto: string): Celula {
  if (c.abertas > 0) return { tom: c.semTratativa > 0 ? "atencao" : "pendente", texto, nota: c.semTratativa > 0 ? undefined : "já tratado, falta regularizar" };
  return { tom: "concluido", texto: c.total > 0 ? "Regularizado" : "Em dia" };
}

function situacaoGeral(s: CartaoSupervisor, celulas: Celula[]): Celula {
  if (!s.configurado) return { tom: "neutro", texto: "Falta configurar" };
  const tons = celulas.map((c) => c.tom);
  if (s.semTratativa > 0 || tons.includes("atencao")) return { tom: "atencao", texto: "Precisa de ação" };
  if (s.abertas > 0 || tons.includes("pendente")) return { tom: "pendente", texto: "Acompanhar" };
  if (tons.includes("concluido")) return { tom: "concluido", texto: "Em dia" };
  return { tom: "neutro", texto: "Aguardando" };
}

export async function carregarAcompanhamento(periodo: Periodo): Promise<Acompanhamento> {
  const hoje = hojeBr();
  const min = minutosAgora();
  // De madrugada (até 6h) ainda vale o plantão noturno que começou ontem.
  const plantaoDeOntem = periodo === "hoje" && min < 6 * 60;
  const dia = plantaoDeOntem ? somarDiasBr(hoje, -1) : hoje;
  const minutos = plantaoDeOntem ? min + 24 * 60 : min;

  let de = somarDiasBr(hoje, -6);
  let ate = hoje;
  let referencia = dia;
  if (periodo === "semana") de = segundaDaSemana(hoje);
  if (periodo === "semanaPassada") {
    de = somarDiasBr(segundaDaSemana(hoje), -7);
    ate = somarDiasBr(de, 6);
    referencia = de;
  }

  const falhas: string[] = [];
  const tentar = <T,>(nome: string, p: Promise<T>) => p.catch(() => (falhas.push(nome), null));
  const doDia = periodo === "hoje";
  // O painel de pendências é a base (lista de supervisores): sem ele, erro.
  const [painel, gestao, usuarios, mapas, ...abas] = await Promise.all([
    consultar<Painel>(`${API_URL}/api/supervisao/painel?${new URLSearchParams({ de, ate })}`),
    tentar("Visitas", consultar<Gestao>(`${API_URL}/api/visitas/gestao?${new URLSearchParams({ periodo: doDia ? "dia" : "semana", data: referencia })}`)),
    doDia ? tentar("Condomínios dos supervisores", consultar<UsuarioLista[]>(`${API_URL}/api/usuarios`)) : null,
    doDia ? tentar("Mapas de ronda", consultar<{ mapas: MapaRonda[] }>(`${BASE_MAPAS}?${new URLSearchParams({ de: dia, ate: dia })}`)) : null,
    ...(["DIURNO", "LIMPEZA", "NOTURNO"] as Aba[]).map((aba) =>
      doDia ? tentar("Confirmação de posto", consultar<{ postos: PostoResumo[] }>(`${BASE_POSTOS}/lista?data=${dia}&aba=${aba}`)).then((r) => (r ? { aba, postos: r.postos ?? [] } : null)) : null,
    ),
  ]);
  const porAba = new Map(abas.flatMap((a) => (a ? [[a.aba, a.postos] as const] : [])));

  const semAvaliacao = !doDia && painel.avaliadoAte < painel.de; // ex.: segunda-feira

  const linhas = painel.supervisores.map((s): LinhaSupervisor => {
    const g = gestao?.supervisores.find((x) => chaveNome(x.nome) === chaveNome(s.nome));
    const m = g?.metas.find((x) => x.turno === s.area) ?? null;
    const metaDia = s.area ? (gestao?.metas[s.area] ?? null) : null;
    const base = { id: s.id, nome: s.nome, area: s.area, condominios: s.condominios, abertas: s.abertas, semTratativa: s.semTratativa };
    let meta: Celula;
    let postos: Celula;
    let mapa: Celula;
    let postosPendentes: PostoPendente[] = [];
    let listaMapas: string[] = [];

    // Meta de visitas
    if (s.area === "LIMPEZA") meta = { tom: "neutro", texto: "Sem meta", nota: g?.total ? plural(g.total, "visita feita", "visitas feitas") : undefined };
    else if (!gestao) meta = SEM_INFO;
    else if (!s.area) meta = { tom: "neutro", texto: "—" };
    else if (doDia) {
      const feitas = m?.total ?? 0;
      const alvo = m?.meta ?? metaDia ?? 0;
      meta = m?.atingida ? { tom: "concluido", texto: `${feitas} de ${alvo}`, nota: "meta atingida" } : { tom: feitas > 0 ? "pendente" : "neutro", texto: `${feitas} de ${alvo}`, nota: feitas > 0 ? "em andamento" : "nenhuma visita ainda" };
    } else if (!m || m.diasAvaliados === 0) meta = { tom: s.visitas.abertas > 0 ? celulaCategoria(s.visitas, "").tom : "neutro", texto: s.visitas.abertas > 0 ? `${plural(s.visitas.abertas, "dia", "dias")} abaixo` : "Sem dias avaliados" };
    else {
      const texto = `${m.diasAtingidos} de ${plural(m.diasAvaliados, "dia", "dias")}`;
      meta = m.atingida ? { tom: "concluido", texto, nota: "meta atingida" } : { ...celulaCategoria(s.visitas, texto), texto, nota: s.visitas.abertas > 0 ? "dias com meta atingida" : "regularizado" };
    }

    // Confirmação de postos
    if (!s.area) postos = { tom: "neutro", texto: "—" };
    else if (doDia) {
      const aba: Aba = s.area;
      const lista = porAba.get(aba);
      const liberados = usuarios?.find((u) => u.id === s.id)?.condominios?.map((c) => c.condominio.id);
      if (!lista || !liberados) postos = SEM_INFO;
      else {
        const ids = new Set(liberados);
        const meus = lista.filter((p) => p.condominioId && ids.has(p.condominioId));
        const total = meus.reduce((t, p) => t + p.dePlantao, 0);
        const falta = meus.reduce((t, p) => t + p.pendentes, 0);
        const h = INICIO_ABA[aba];
        if (total === 0) postos = { tom: "neutro", texto: "Sem plantão" };
        else if (falta === 0) postos = { tom: "concluido", texto: `${total} de ${total}`, nota: "tudo confirmado" };
        else if (minutos < h.comeca) postos = { tom: "neutro", texto: "Aguardando", nota: `começa às ${h.hora}` };
        else {
          const atrasado = minutos >= h.atrasa;
          // Dia sem nenhuma atividade no app conta como folga (regra do painel
          // de pendências): nesse caso avisa em amarelo, não cobra em vermelho.
          const semAtividade = !!gestao && !!mapas && !(g?.total ?? 0) && !mapas.mapas.some((x) => x.supervisorId === s.id);
          postos = { tom: atrasado && !semAtividade ? "atencao" : "pendente", texto: `${Math.max(0, total - falta)} de ${total}`, nota: `${falta} sem confirmar${semAtividade ? " · sem atividade" : ""}` };
          postosPendentes = meus.filter((p) => p.pendentes > 0).map((p) => ({ id: p.id, nome: p.nome, aba, pendentes: p.pendentes }));
        }
      }
    } else postos = semAvaliacao ? { tom: "neutro", texto: "Aguardando", nota: "avaliado amanhã às 7h" } : celulaCategoria(s.confirmacoes, plural(s.confirmacoes.abertas, "pendência", "pendências"));

    // Mapa de ronda
    if (!s.usaVeiculo) mapa = { tom: "neutro", texto: "Não se aplica" };
    else if (doDia) {
      if (!mapas) mapa = SEM_INFO;
      else {
        const meus = mapas.mapas.filter((x) => x.supervisorId === s.id);
        const abertos = meus.filter((x) => !x.encerradoEm);
        listaMapas = meus.map((x) => `${x.veiculoModelo} · aberto às ${hora(x.iniciadoEm)}${x.encerradoEm ? `, encerrado às ${hora(x.encerradoEm)} · ${formatarKm((x.kmFinal ?? x.kmInicial) - x.kmInicial)} km` : ", ainda não encerrado"}`);
        if (abertos.length > 0) mapa = { tom: "pendente", texto: "Em aberto", nota: "falta encerrar" };
        else if (meus.length > 0) mapa = { tom: "concluido", texto: "Enviado" };
        else if ((g?.total ?? 0) > 0) mapa = { tom: "atencao", texto: "Pendente", nota: "já fez visita e não abriu" };
        else mapa = { tom: "neutro", texto: "Aguardando", nota: "sem atividade ainda" };
      }
    } else mapa = semAvaliacao ? { tom: "neutro", texto: "Aguardando", nota: "avaliado amanhã às 7h" } : celulaCategoria(s.mapas, plural(s.mapas.abertas, "pendente", "pendentes"));

    const dias = doDia
      ? []
      : (m?.dias ?? []).map((d) => ({ rotulo: d.rotulo, texto: `${d.feitas} de ${m!.meta}`, tom: (d.atingida ? "concluido" : d.emAndamento ? "neutro" : "atencao") as TomStatus }));
    return { ...base, meta, postos, mapa, situacao: situacaoGeral(s, [meta, postos, mapa]), dias, postosPendentes, mapas: listaMapas };
  });

  // Quem precisa de ação primeiro.
  const peso: Record<TomStatus, number> = { atencao: 0, pendente: 1, acao: 2, neutro: 3, concluido: 4 };
  linhas.sort((a, b) => peso[a.situacao.tom] - peso[b.situacao.tom] || b.abertas - a.abertas || a.nome.localeCompare(b.nome, "pt-BR"));

  return { periodo, de, ate, linhas, falhas: [...new Set(falhas)], plantaoDeOntem, indicadores: indicadores() };

  function indicadores(): CartaoIndicador[] {
    const i = painel.indicadores;
    const consulta = new URLSearchParams({ de, ate }).toString();
    const rotaPend = `/pendencias-supervisores?${consulta}`;
    const comMeta = linhas.filter((l) => l.area && l.area !== "LIMPEZA");
    const metasOk = comMeta.filter((l) => l.meta.tom === "concluido" && l.meta.nota === "meta atingida").length;
    const tomParte = (ok: number, total: number): TomStatus => (total === 0 ? "neutro" : ok >= total ? "concluido" : "pendente");
    const lista: CartaoIndicador[] = [
      {
        id: "supervisores",
        rotulo: "Supervisores ativos",
        valor: String(i.totalSupervisores),
        nota: doDia && gestao ? `${linhas.filter((l) => (gestao.supervisores.find((x) => chaveNome(x.nome) === chaveNome(l.nome))?.total ?? 0) > 0).length} com visita hoje` : `${i.comPendencias} com pendência`,
        tom: "acao",
        rota: rotaPend,
      },
      gestao
        ? { id: "metas", rotulo: "Metas atingidas", valor: `${metasOk} de ${comMeta.length}`, nota: doDia ? "supervisores com meta hoje" : "supervisores na meta", tom: tomParte(metasOk, comMeta.length), rota: "/dashboard-supervisao" }
        : { id: "metas", rotulo: "Metas atingidas", valor: "—", nota: "não foi possível consultar", tom: "neutro", rota: "/dashboard-supervisao" },
    ];
    if (doDia) {
      // Só os turnos que já começaram (o noturno entra a partir das 18h).
      const valendo = [...porAba].filter(([aba]) => minutos >= INICIO_ABA[aba].comeca);
      const total = valendo.reduce((t, [, ps]) => t + ps.reduce((n, p) => n + p.dePlantao, 0), 0);
      const falta = valendo.reduce((t, [, ps]) => t + ps.reduce((n, p) => n + p.pendentes, 0), 0);
      const atrasada = valendo.some(([aba, ps]) => minutos >= INICIO_ABA[aba].atrasa && ps.some((p) => p.pendentes > 0));
      lista.push(
        porAba.size < 3
          ? { id: "postos", rotulo: "Confirmações realizadas", valor: "—", nota: "não foi possível consultar", tom: "neutro", rota: "/confirmacao-posto" }
          : {
              id: "postos",
              rotulo: "Confirmações realizadas",
              valor: `${Math.max(0, total - falta)} de ${total}`,
              nota: falta === 0 ? "tudo confirmado até agora" : `${plural(falta, "pessoa", "pessoas")} sem confirmar`,
              tom: total === 0 ? "neutro" : falta === 0 ? "concluido" : atrasada ? "atencao" : "pendente",
              rota: "/confirmacao-posto",
            },
      );
    } else {
      const n = i.confirmacoesNaoRealizadas;
      lista.push({ id: "postos", rotulo: "Confirmações pendentes", valor: String(n), nota: semAvaliacao ? "avaliado a partir de amanhã" : "no período", tom: semAvaliacao ? "neutro" : n > 0 ? "atencao" : "concluido", rota: `${rotaPend}&tipo=CONFIRMACAO_POSTO` });
    }
    const sem = linhas.reduce((t, l) => t + l.semTratativa, 0);
    lista.push({
      id: "pendencias",
      rotulo: "Pendências em aberto",
      valor: String(i.naoRegularizadas),
      nota: i.naoRegularizadas === 0 ? (doDia ? "nos últimos 7 dias" : "no período") : `${sem} sem tratativa${doDia ? " · 7 dias" : ""}`,
      tom: i.naoRegularizadas === 0 ? "concluido" : sem > 0 ? "atencao" : "pendente",
      rota: rotaPend,
    });
    if (doDia) {
      const atrasados = linhas.filter((l) => l.mapa.tom === "atencao").length;
      const abertos = linhas.filter((l) => l.mapa.tom === "pendente").length;
      lista.push(
        mapas
          ? { id: "mapas", rotulo: "Mapas de ronda pendentes", valor: String(atrasados + abertos), nota: atrasados + abertos === 0 ? "nenhum hoje" : [atrasados && `${atrasados} sem abrir`, abertos && `${abertos} em aberto`].filter(Boolean).join(" · "), tom: atrasados ? "atencao" : abertos ? "pendente" : "concluido", rota: "/mapas-ronda" }
          : { id: "mapas", rotulo: "Mapas de ronda pendentes", valor: "—", nota: "não foi possível consultar", tom: "neutro", rota: "/mapas-ronda" },
      );
    } else lista.push({ id: "mapas", rotulo: "Mapas de ronda pendentes", valor: String(i.mapasPendentes), nota: "no período", tom: semAvaliacao ? "neutro" : i.mapasPendentes > 0 ? "atencao" : "concluido", rota: `${rotaPend}&tipo=MAPA` });
    return lista;
  }
}
