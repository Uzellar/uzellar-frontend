// Portal de RH — SLA de 10 dias por vaga (12/2026).
// Verde 0–5 dias · Amarelo 6–10 · Vermelho mais de 10 (atrasada).

export interface Sla {
  dias: number;
  cor: "VERDE" | "AMARELO" | "VERMELHO";
  emAberto: boolean;
  prazo: number;
}

export const COR_SLA: Record<Sla["cor"], string> = {
  VERDE: "#16a34a",
  AMARELO: "#eab308",
  VERMELHO: "#dc2626",
};

export function textoSla(sla: Sla) {
  const dias = `${sla.dias} dia${sla.dias === 1 ? "" : "s"}`;
  if (!sla.emAberto) return `Preenchida em ${dias}`;
  if (sla.cor === "VERMELHO") return `${dias} · atrasada`;
  return `${dias} de ${sla.prazo}`;
}

export default function SlaSelo({ sla, compacto = false }: { sla: Sla | null | undefined; compacto?: boolean }) {
  if (!sla) return null;
  const cor = COR_SLA[sla.cor];
  return (
    <span
      title={`SLA de ${sla.prazo} dias: verde até 5, amarelo de 6 a 10, vermelho acima de 10`}
      className="uz-manter-cor"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: compacto ? "1px 7px" : "2px 9px",
        borderRadius: 999,
        fontSize: compacto ? 11 : 12,
        fontWeight: 700,
        color: "#fff",
        background: cor,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: 999, background: "rgba(255,255,255,.85)" }} />
      {textoSla(sla)}
    </span>
  );
}
