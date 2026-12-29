import { ehAdminMaster } from "./api";
import { CORES, STATUS } from "../theme";

// Cor de seleção e destaque (12/2026). Para o Administrador Master é azul:
// vermelho fica só para pendência, atraso e erro. Os demais perfis
// continuam com o vermelho que já viam nessas telas.
export function destaque(): { forte: string; suave: string; borda: string } {
  return ehAdminMaster()
    ? { forte: STATUS.acao, suave: STATUS.acaoSuave, borda: "rgba(96,165,250,0.5)" }
    : { forte: CORES.vermelho, suave: CORES.vermelhoSuave, borda: CORES.vermelhoBorda };
}
