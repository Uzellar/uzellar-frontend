import { useEffect, useRef, useState } from "react";
import { STATUS } from "../theme";
import jsQR from "jsqr";

// Leitura do QR Code de visita ao CONCLUIR (12/11/2026): para terminar a
// visita, o supervisor precisa ler de novo o QR Code de visita fixado no
// condomínio. Abre a câmera por cima do formulário (as respostas e a
// assinatura continuam lá) e só confirma se o QR for deste condomínio.

function idDaVisita(texto: string): string | null {
  const achado = texto.match(/\/visita\/([A-Za-z0-9_-]+)/);
  return achado ? achado[1] : null;
}

export default function ConfirmarQrVisita({
  condominioId,
  aoConfirmar,
  aoCancelar,
}: {
  condominioId: string;
  aoConfirmar: (idLido: string) => void;
  aoCancelar: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const confirmarRef = useRef(aoConfirmar);
  confirmarRef.current = aoConfirmar;

  useEffect(() => {
    let fluxo: MediaStream | null = null;
    let quadro = 0;
    let encerrado = false;
    setErro(null);

    const ler = () => {
      if (encerrado) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        const largura = Math.min(video.videoWidth, 720);
        const altura = Math.round((video.videoHeight * largura) / video.videoWidth);
        canvas.width = largura;
        canvas.height = altura;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, largura, altura);
          const imagem = ctx.getImageData(0, 0, largura, altura);
          const codigo = jsQR(imagem.data, largura, altura, { inversionAttempts: "dontInvert" });
          if (codigo?.data) {
            const id = idDaVisita(codigo.data);
            if (id && id === condominioId) {
              encerrado = true;
              fluxo?.getTracks().forEach((t) => t.stop());
              confirmarRef.current(id);
              return;
            }
            setAviso(
              id
                ? "Esse QR Code é de OUTRO condomínio. Leia o QR Code de visita deste condomínio."
                : codigo.data.includes("/atender/")
                  ? "Esse é o QR Code dos condôminos. Leia o QR Code de VISITA da supervisão."
                  : "Esse QR Code não é de visita da supervisão.",
            );
          }
        }
      }
      quadro = requestAnimationFrame(ler);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErro("Este navegador não permite usar a câmera. Abra o Uzellar no Chrome ou Safari atualizado.");
        return;
      }
      try {
        fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (encerrado) {
          fluxo.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = fluxo;
        video.setAttribute("playsinline", "true");
        await video.play();
        quadro = requestAnimationFrame(ler);
      } catch {
        setErro("Não foi possível abrir a câmera. Permita o acesso à câmera nas configurações do navegador e tente de novo.");
      }
    })();

    return () => {
      encerrado = true;
      cancelAnimationFrame(quadro);
      fluxo?.getTracks().forEach((t) => t.stop());
    };
  }, [condominioId, tentativa]);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.92)", overflowY: "auto" }}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "1.5rem 1rem" }}>
        <p style={{ fontSize: 18, fontWeight: 800, color: "#fff", margin: 0 }}>Leia o QR Code para concluir</p>
        <p style={{ fontSize: 12, color: "#a8a8a8", margin: "4px 0 14px" }}>
          Para finalizar a visita, aponte a câmera para o QR Code de visita da supervisão fixado neste condomínio.
        </p>

        {erro ? (
          <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: "1rem" }}>
            <p style={{ fontSize: 13, color: "#f87171", margin: "0 0 12px" }}>{erro}</p>
            <button
              type="button"
              onClick={() => setTentativa((n) => n + 1)}
              style={{ height: 38, padding: "0 16px", borderRadius: 8, background: STATUS.acao, color: "#fff", border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer" }}
            >
              Tentar de novo
            </button>
          </div>
        ) : (
          <div style={{ position: "relative", borderRadius: 12, overflow: "hidden", background: "#000", aspectRatio: "3 / 4" }}>
            <video ref={videoRef} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            <div style={{ position: "absolute", inset: "18%", border: "3px solid rgba(255,59,59,0.85)", borderRadius: 16, pointerEvents: "none" }} />
          </div>
        )}

        {aviso && !erro && <p style={{ fontSize: 13, color: "#fbbf24", margin: "12px 0 0" }}>{aviso}</p>}

        <button
          type="button"
          onClick={aoCancelar}
          style={{ marginTop: 16, width: "100%", height: 44, borderRadius: 9999, background: "transparent", color: "#ddd", border: "1px solid rgba(255,255,255,0.2)", fontSize: 14, cursor: "pointer" }}
        >
          Voltar ao checklist
        </button>
        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>
    </div>
  );
}
