import { useEffect, useState } from "react";
import { ativarPush, estadoPush, type EstadoPush } from "../lib/anotacoes";
import { estiloBotaoPequeno } from "../lib/estoque";
import Emoji, { limpo } from "./Emoji";

// Botão para ligar os avisos no celular (11/2026): nova requisição (estoque)
// e "pronta para retirar" (supervisor). Usa as notificações das Anotações.
export default function AvisosCelular() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    estadoPush().then(setEstado).catch(() => setEstado("sem-suporte"));
  }, []);

  if (estado === null || estado === "sem-suporte") return null;
  if (estado === "ativado") return <span style={{ fontSize: 12, color: "#22c55e" }}><Emoji>🔔 </Emoji>Avisos no celular ligados</span>;
  if (estado === "instalar-iphone")
    return <span style={{ fontSize: 12, color: "#8a8a8a" }}><Emoji>🔔 </Emoji>No iPhone, adicione o Uzellar à Tela de Início para receber avisos.</span>;
  if (estado === "bloqueado") return <span style={{ fontSize: 12, color: "#fbbf24" }}><Emoji>🔔 </Emoji>Avisos bloqueados no navegador deste aparelho.</span>;

  const ativar = async () => {
    setOcupado(true);
    setMsg(null);
    try {
      await ativarPush();
      setEstado("ativado");
    } catch (e: any) {
      setMsg(e.message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button onClick={ativar} disabled={ocupado} style={estiloBotaoPequeno}>
        {ocupado ? "Ativando..." : limpo("🔔 Ativar avisos no celular")}
      </button>
      {msg && <span style={{ fontSize: 12, color: "#f87171" }}>{msg}</span>}
    </span>
  );
}
