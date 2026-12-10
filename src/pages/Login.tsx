import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL, getToken, getPerfil, getSetor, setToken, setPerfil, setSetor, pegarRetorno } from "../lib/api";
import logoUlrik from "../assets/ulrik-logo.png";
import { CORES, FONTES, estiloCartaoVidro, estiloBotaoPrimario, estiloBotaoSecundario, estiloBadge } from "../theme";
import BotaoTema from "../components/BotaoTema";
import { linkSuporte } from "../lib/tema";

export default function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [esqueci, setEsqueci] = useState(false);
  const [emailEsqueci, setEmailEsqueci] = useState("");
  const navigate = useNavigate();

  // Já está logado? Vai direto para a tela inicial (Início).
  useEffect(() => {
    if (!getToken()) return;
    if (getPerfil() === "CLIENTE") {
      navigate("/portal", { replace: true });
      return;
    }
    const publico = getPerfil() === "SUPERVISOR" && getSetor() === "PUBLICO";
    navigate(pegarRetorno() ?? (publico ? "/estoque/requisicoes" : "/inicio"), { replace: true });
  }, [navigate]);

  const entrar = async () => {
    setEntrando(true);
    setErro(null);
    try {
      const resposta = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
      if (!resposta.ok) throw new Error();
      const dados = await resposta.json();
      setToken(dados.token);
      setPerfil(dados.usuario?.perfil ?? "");
      setSetor(dados.usuario?.setor ?? "");
      try {
        localStorage.setItem("uzellar_nome", dados.usuario?.nome ?? "");
      } catch {
        /* sem armazenamento */
      }
      // Cliente da Ulrik: só o Portal do Cliente (12/2026).
      if (dados.usuario?.perfil === "CLIENTE") {
        navigate("/portal");
        return;
      }
      // Supervisor do setor público: só requisições de uniforme (11/2026).
      if (dados.usuario?.perfil === "SUPERVISOR" && dados.usuario?.setor === "PUBLICO") {
        navigate("/estoque/requisicoes");
        return;
      }
      // O Responsável pelo estoque entra direto no módulo de estoque.
      // Veio de um QR Code de visita? Volta para a visita depois do login.
      const retorno = pegarRetorno();
      navigate(retorno ?? "/inicio");
    } catch {
      setErro("E-mail ou senha inválidos.");
    } finally {
      setEntrando(false);
    }
  };

  return (
    <div
      style={{
        background: CORES.fundo,
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1.5rem",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Brilho vermelho de fundo, igual ao efeito do hero institucional */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: 600,
          height: 600,
          background: "radial-gradient(closest-side, rgba(255,59,59,0.16), rgba(255,59,59,0) 70%)",
          filter: "blur(80px)",
          pointerEvents: "none",
        }}
      />

      <div style={{ ...estiloCartaoVidro, padding: "2.75rem 2.25rem", maxWidth: 400, width: "100%", position: "relative" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 28 }}>
          <img className="uz-logo" src={logoUlrik} alt="Ulrik" style={{ height: 42, width: "auto" }} />
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginBottom: 18 }}>
          <span style={estiloBadge}>
            <span style={{ position: "relative", display: "inline-flex", height: 6, width: 6 }}>
              <span
                style={{
                  position: "absolute",
                  display: "inline-flex",
                  height: "100%",
                  width: "100%",
                  borderRadius: 9999,
                  background: CORES.vermelho,
                  opacity: 0.6,
                }}
              />
              <span style={{ position: "relative", display: "inline-flex", height: 6, width: 6, borderRadius: 9999, background: CORES.vermelho }} />
            </span>
            Painel administrativo
          </span>
        </div>

        <p
          style={{
            textAlign: "center",
            fontFamily: FONTES.titulo,
            fontWeight: 900,
            fontSize: 30,
            letterSpacing: "-0.03em",
            color: CORES.texto,
            margin: "0 0 30px",
          }}
        >
          Uzellar
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            type="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && entrar()}
            style={{
              height: 46,
              borderRadius: 12,
              background: "rgba(255,255,255,0.03)",
              border: `1px solid ${CORES.borda}`,
              color: CORES.texto,
              padding: "0 14px",
              fontSize: 14,
              fontFamily: FONTES.corpo,
            }}
          />
          <input
            type="password"
            placeholder="Senha"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && entrar()}
            style={{
              height: 46,
              borderRadius: 12,
              background: "rgba(255,255,255,0.03)",
              border: `1px solid ${CORES.borda}`,
              color: CORES.texto,
              padding: "0 14px",
              fontSize: 14,
              fontFamily: FONTES.corpo,
            }}
          />
          {erro && <p style={{ fontSize: 12, color: "#f87171", margin: 0 }}>{erro}</p>}
          <button
            onClick={entrar}
            disabled={entrando}
            style={{ ...estiloBotaoPrimario, height: 48, fontSize: 14, marginTop: 10, opacity: entrando ? 0.7 : 1 }}
          >
            {entrando ? "Entrando..." : "Entrar"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEmailEsqueci(email);
              setEsqueci(true);
            }}
            style={{ background: "none", border: "none", color: CORES.textoSecundario, fontSize: 13, cursor: "pointer", marginTop: 6, textDecoration: "underline", fontFamily: FONTES.corpo }}
          >
            Esqueceu a senha?
          </button>
        </div>
        {esqueci && (
          <div style={{ marginTop: 18, padding: "14px", borderRadius: 14, background: "rgba(255,255,255,0.03)", border: `1px solid ${CORES.borda}` }}>
            <p style={{ fontSize: 13, color: CORES.texto, margin: "0 0 8px", fontFamily: FONTES.corpo, fontWeight: 600 }}>Recuperar acesso</p>
            <p style={{ fontSize: 12, color: CORES.textoSecundario, margin: "0 0 10px", fontFamily: FONTES.corpo }}>
              Informe o seu e-mail de acesso. Vamos abrir o WhatsApp do suporte com a mensagem pronta para criar uma senha nova para você.
            </p>
            <input
              type="email"
              placeholder="seu@email.com"
              value={emailEsqueci}
              onChange={(e) => setEmailEsqueci(e.target.value)}
              style={{ height: 42, width: "100%", boxSizing: "border-box", borderRadius: 10, background: "rgba(255,255,255,0.03)", border: `1px solid ${CORES.borda}`, color: CORES.texto, padding: "0 12px", fontSize: 14, fontFamily: FONTES.corpo, marginBottom: 10 }}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => setEsqueci(false)} style={{ ...estiloBotaoSecundario, height: 40, padding: "0 14px", fontSize: 13 }}>
                Voltar
              </button>
              <a
                href={linkSuporte(`Olá! Esqueci minha senha do Uzellar. Meu e-mail de acesso é: ${emailEsqueci.trim() || "(informar)"}`)}
                target="_blank"
                rel="noreferrer"
                style={{ flex: 1, height: 40, borderRadius: 999, background: "#16a34a", color: "#fff", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", fontFamily: FONTES.corpo }}
              >
                💬 Pedir pelo WhatsApp
              </a>
            </div>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}>
          <BotaoTema compacto />
        </div>
        <p style={{ textAlign: "center", fontSize: 12, color: CORES.textoMuted, marginTop: 26, fontFamily: FONTES.corpo }}>
          Uzellar é um produto Ulrik
        </p>
      </div>
    </div>
  );
}
