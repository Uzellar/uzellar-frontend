import { useEffect, useState } from "react";
import { CORES } from "../theme";
import { getTema, setTema, type Tema } from "../lib/tema";

// Chave ☀️ / 🌙 para trocar entre tema claro e escuro.
export default function BotaoTema({ compacto = false }: { compacto?: boolean }) {
  const [tema, setEstado] = useState<Tema>(getTema());
  useEffect(() => {
    const aoMudar = () => setEstado(getTema());
    window.addEventListener("uzellar-tema", aoMudar);
    return () => window.removeEventListener("uzellar-tema", aoMudar);
  }, []);
  const claro = tema === "claro";
  const tamanho = compacto ? 30 : 34;
  const opcao = (ativo: boolean, icone: string, rotulo: string, valor: Tema) => (
    <button
      type="button"
      onClick={() => setTema(valor)}
      aria-label={rotulo}
      title={rotulo}
      aria-pressed={ativo}
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: 999,
        border: "none",
        cursor: "pointer",
        fontSize: compacto ? 14 : 16,
        lineHeight: 1,
        background: ativo ? CORES.vermelho : "transparent",
        color: ativo ? "#fff" : CORES.textoSecundario,
        transition: "background 0.15s",
      }}
    >
      <span className="uz-manter-cor">{icone}</span>
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Tema"
      style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 999, background: "rgba(255,255,255,0.05)", border: `1px solid ${CORES.borda}` }}
    >
      {opcao(claro, "☀️", "Tema claro", "claro")}
      {opcao(!claro, "🌙", "Tema escuro", "escuro")}
    </div>
  );
}
