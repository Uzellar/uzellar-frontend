import { useState } from "react";
import { limpo } from "./Emoji";

// Estoque de materiais (12/2026): o mesmo estoque, separado em duas
// linhas — Uniformes (tudo que já existia) e Materiais (produtos, EPIs,
// ferramentas). As telas de cadastro, entradas, saídas e histórico
// mostram uma linha por vez. A escolha vem do endereço (?linha=MATERIAL)
// ou fica guardada enquanto a aba do navegador estiver aberta.

export type LinhaEstoque = "UNIFORME" | "MATERIAL";

const CHAVE = "uzellar_linha_estoque";

function linhaInicial(): LinhaEstoque {
  const consulta = window.location.hash.split("?")[1] ?? "";
  const daUrl = new URLSearchParams(consulta).get("linha");
  if (daUrl === "MATERIAL" || daUrl === "UNIFORME") return daUrl;
  try {
    return sessionStorage.getItem(CHAVE) === "MATERIAL" ? "MATERIAL" : "UNIFORME";
  } catch {
    return "UNIFORME";
  }
}

export function useLinhaEstoque(): [LinhaEstoque, (l: LinhaEstoque) => void] {
  const [linha, setLinha] = useState<LinhaEstoque>(linhaInicial);
  const mudar = (l: LinhaEstoque) => {
    setLinha(l);
    try {
      sessionStorage.setItem(CHAVE, l);
    } catch {
      /* sem armazenamento: vale só nesta tela */
    }
  };
  return [linha, mudar];
}

// Palavras de cada linha, para os textos das telas.
export const TEXTOS_LINHA = {
  UNIFORME: { item: "uniforme", itens: "uniformes", unidades: "peças", tamanho: "tamanho" },
  MATERIAL: { item: "material", itens: "materiais", unidades: "unidades", tamanho: "unidade/embalagem" },
} as const;

export default function AbasLinhaEstoque({ linha, onChange }: { linha: LinhaEstoque; onChange: (l: LinhaEstoque) => void }) {
  const abas: { v: LinhaEstoque; t: string }[] = [
    { v: "UNIFORME", t: limpo("👔 Uniformes") },
    { v: "MATERIAL", t: limpo("🧴 Materiais") },
  ];
  return (
    <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
      {abas.map((a) => {
        const ativa = a.v === linha;
        return (
          <button
            key={a.v}
            type="button"
            role="tab"
            aria-selected={ativa}
            onClick={() => onChange(a.v)}
            style={{
              padding: "8px 18px",
              borderRadius: 999,
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 700,
              background: ativa ? "rgba(37,99,235,0.18)" : "rgba(255,255,255,0.03)",
              border: `1px solid ${ativa ? "rgba(59,130,246,0.6)" : "rgba(255,255,255,0.1)"}`,
              color: ativa ? "#fff" : "#aaa",
            }}
          >
            {a.t}
          </button>
        );
      })}
    </div>
  );
}
