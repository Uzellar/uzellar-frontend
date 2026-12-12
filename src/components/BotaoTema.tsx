import { useEffect, useState } from "react";
import { CORES, STATUS } from "../theme";
import Icone from "./Icone";
import { getTema, setTema, type Tema } from "../lib/tema";

// Chave sol / lua para trocar entre tema claro e escuro.
export default function BotaoTema({ compacto = false }: { compacto?: boolean }) {
  const [tema, setEstado] = useState<Tema>(getTema());
  useEffect(() => {
    const aoMudar = () => setEstado(getTema());
    window.addEventListener("uzellar-tema", aoMudar);
    return () => window.removeEventListener("uzellar-tema", aoMudar);
  }, []);
  const claro = tema === "claro";
  const tamanho = compacto ? 30 : 34;
  const opcao = (ativo: boolean, icone: "sol" | "lua", rotulo: string, valor: Tema) => (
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
        background: ativo ? STATUS.acao : "transparent",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: ativo ? "#fff" : CORES.textoSecundario,
        transition: "background 0.15s",
      }}
    >
      <Icone nome={icone} tamanho={compacto ? 15 : 17} />
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Tema"
      style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 999, background: "rgba(255,255,255,0.05)", border: `1px solid ${CORES.borda}` }}
    >
      {opcao(claro, "sol", "Tema claro", "claro")}
      {opcao(!claro, "lua", "Tema escuro", "escuro")}
    </div>
  );
}
