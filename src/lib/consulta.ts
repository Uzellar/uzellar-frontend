import { authHeaders } from "./api";

// Consulta (GET) compartilhada: o painel inicial, o sino e o acompanhamento
// pedem as mesmas informações ao abrir; a mesma consulta feita quase ao mesmo
// tempo vai uma vez só ao servidor (que limita consultas por minuto).
const VALE_MS = 4000;
const emUso = new Map<string, { em: number; dados: Promise<unknown> }>();

export function consultar<T>(url: string): Promise<T> {
  const chave = `${authHeaders().Authorization ?? ""}|${url}`;
  const atual = emUso.get(chave);
  if (atual && Date.now() - atual.em < VALE_MS) return atual.dados as Promise<T>;
  const dados = fetch(url, { headers: authHeaders() }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  });
  emUso.set(chave, { em: Date.now(), dados });
  dados.catch(() => emUso.delete(chave));
  setTimeout(() => emUso.get(chave)?.dados === dados && emUso.delete(chave), VALE_MS);
  return dados as Promise<T>;
}
