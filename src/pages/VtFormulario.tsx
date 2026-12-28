import { useEffect, useRef, useState } from "react";
import type { PointerEvent as Toque } from "react";
import { useParams } from "react-router-dom";
import "./VtFormulario.css";
import logo from "../assets/ulrik-talentos-logo.jpg";
import { API_URL } from "../lib/api";
import { aplicarTema } from "../lib/tema";

// Solicitação de vale-transporte preenchida pelo colaborador no celular
// (28/12/2026). Abre pelo link que o RH manda no WhatsApp; não tem login.

interface Trajeto {
  tipo: string;
  operadora: string;
  linha: string;
  valor: string;
}
const VAZIO: Trajeto = { tipo: "", operadora: "", linha: "", valor: "" };
const so = (t: string) => t.replace(/\D/g, "");
const cpfMascara = (t: string) =>
  so(t)
    .slice(0, 11)
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, "$1-$2");
const celMascara = (t: string) =>
  so(t)
    .replace(/^55(?=\d{11}$)/, "")
    .slice(0, 11)
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/^(\(\d{2}\) \d{5})(\d)/, "$1-$2");
const cepMascara = (t: string) => so(t).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
// Digita só os números: 595 vira 5,95.
const dinheiro = (t: string) => {
  const n = Number(so(t).slice(0, 5));
  return n ? (n / 100).toFixed(2).replace(".", ",") : "";
};
const centavos = (t: string) => Number(so(t)) || 0;
function cpfOk(t: string) {
  const d = so(t);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  return [9, 10].every((n) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    return ((s * 10) % 11) % 10 === Number(d[n]);
  });
}

async function chamar<T>(caminho: string, corpo: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/vt-formulario/${caminho}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  } catch {
    throw new Error("Sem conexão com a internet. Tente de novo.");
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 429 ? "Muitas tentativas. Espere um minuto." : ((Array.isArray(d.message) ? d.message[0] : d.message) ?? "Não foi possível enviar. Tente de novo."));
  return d;
}

function Assinatura({ aoMudar }: { aoMudar: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const riscando = useRef(false);
  const pontos = useRef(0);
  const limpar = () => {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    pontos.current = 0;
    aoMudar(null);
  };
  useEffect(() => {
    const c = ref.current!;
    c.width = 700;
    c.height = Math.round((700 * c.clientHeight) / Math.max(1, c.clientWidth));
  }, []);
  const pos = (e: Toque<HTMLCanvasElement>) => {
    const c = ref.current!;
    const b = c.getBoundingClientRect();
    return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height] as const;
  };
  return (
    <>
      <canvas
        ref={ref}
        aria-label="Quadro para assinar com o dedo"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          riscando.current = true;
          const x = e.currentTarget.getContext("2d")!;
          x.lineWidth = 4;
          x.lineCap = "round";
          x.lineJoin = "round";
          x.strokeStyle = "#1a2a8a";
          x.beginPath();
          x.moveTo(...pos(e));
        }}
        onPointerMove={(e) => {
          if (!riscando.current) return;
          const x = e.currentTarget.getContext("2d")!;
          x.lineTo(...pos(e));
          x.stroke();
          pontos.current++;
        }}
        onPointerUp={(e) => {
          riscando.current = false;
          if (pontos.current > 8) aoMudar(e.currentTarget.toDataURL("image/png"));
        }}
        onPointerCancel={() => (riscando.current = false)}
      />
      <button type="button" className="leve" onClick={limpar}>
        Limpar e assinar de novo
      </button>
    </>
  );
}

function CamposTrajeto({ titulo, v, aoMudar }: { titulo: string; v: Trajeto; aoMudar: (t: Trajeto) => void }) {
  return (
    <section>
      <h2>{titulo}</h2>
      <div className="op lado">
        {["Ônibus", "Metrô", "Trem", "Trólebus"].map((t) => (
          <button key={t} type="button" aria-pressed={v.tipo === t} onClick={() => aoMudar({ ...v, tipo: t })}>
            {t}
          </button>
        ))}
      </div>
      <label>
        Empresa (operadora)
        <input value={v.operadora} maxLength={60} placeholder="Ex.: Suzantur, Next, SPTrans" onChange={(e) => aoMudar({ ...v, operadora: e.target.value })} />
      </label>
      <div className="par">
        <label>
          Número da linha
          <input value={v.linha} maxLength={80} placeholder="Ex.: 285" onChange={(e) => aoMudar({ ...v, linha: e.target.value })} />
        </label>
        <label>
          Valor (R$)
          <input value={v.valor} inputMode="numeric" placeholder="0,00" onChange={(e) => aoMudar({ ...v, valor: dinheiro(e.target.value) })} />
        </label>
      </div>
    </section>
  );
}

export default function VtFormulario() {
  const { token = "" } = useParams();
  const [estado, setEstado] = useState<"abrindo" | "aberto" | "enviado" | "erro">("abrindo");
  const [erro, setErro] = useState<string | null>(null);
  const [info, setInfo] = useState({ funcao: "", posto: "" });
  const [f, setF] = useState({ nome: "", cpf: "", celular: "", endereco: "", bairroCidade: "", cep: "", pixChave: "", nomeCartao: "" });
  const [quer, setQuer] = useState<boolean | null>(null);
  const [ida, setIda] = useState<Trajeto>(VAZIO);
  const [volta, setVolta] = useState<Trajeto>(VAZIO);
  const [cartao, setCartao] = useState<boolean | null>(null);
  const [pixTipo, setPixTipo] = useState("");
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    // Página sempre clara, sem a inversão do tema do Uzellar.
    document.documentElement.setAttribute("data-tema", "escuro");
    return () => aplicarTema();
  }, []);
  useEffect(() => {
    chamar<{ enviado: boolean; nome: string; celular: string; funcao: string; posto: string }>("abrir", { token })
      .then((d) => {
        if (d.enviado) return setEstado("enviado");
        setInfo({ funcao: d.funcao, posto: d.posto });
        setF((x) => ({ ...x, nome: d.nome, celular: celMascara(d.celular) }));
        setEstado("aberto");
      })
      .catch((e) => {
        setErro(e.message);
        setEstado("erro");
      });
  }, [token]);

  const conferir = (): string | null => {
    if (f.nome.trim().split(/\s+/).length < 2) return "Informe o nome completo.";
    if (!cpfOk(f.cpf)) return "Confira o CPF: algum número está errado.";
    if (so(f.celular).length < 10) return "Confira o celular com DDD.";
    if (!f.endereco.trim()) return "Informe a rua e o número.";
    if (!f.bairroCidade.trim()) return "Informe o bairro e a cidade.";
    if (so(f.cep).length !== 8) return "Confira o CEP.";
    if (quer === null) return "Responda se quer receber o vale-transporte.";
    if (quer) {
      for (const [n, t] of [["ida", ida], ["volta", volta]] as const) {
        if (!t.tipo) return `Escolha o tipo da condução da ${n}.`;
        if (!t.operadora.trim()) return `Informe a empresa da ${n}.`;
        if (!t.linha.trim()) return `Informe a linha da ${n}.`;
        if (!centavos(t.valor)) return `Informe o valor da passagem da ${n}.`;
      }
      if (!pixTipo) return "Escolha o tipo da sua chave Pix.";
      if (!f.pixChave.trim()) return "Informe a sua chave Pix.";
      if (pixTipo === "CPF/CNPJ" && !cpfOk(f.pixChave)) return "Confira a chave Pix: o CPF está errado.";
      if (pixTipo === "CELULAR" && so(f.pixChave).length < 10) return "Confira a chave Pix: celular com DDD.";
    }
    if (!assinatura) return "Assine no quadro com o dedo.";
    return null;
  };
  const enviar = async () => {
    const e = conferir();
    setErro(e);
    if (e) return;
    setEnviando(true);
    const t = (x: Trajeto) => ({ tipo: x.tipo, operadora: x.operadora.trim(), linha: x.linha.trim(), centavos: centavos(x.valor) });
    try {
      await chamar("enviar", {
        token,
        nome: f.nome,
        cpf: f.cpf,
        celular: f.celular,
        endereco: f.endereco,
        bairroCidade: f.bairroCidade,
        cep: f.cep,
        querVt: quer,
        assinatura,
        ...(quer ? { ida: t(ida), volta: t(volta), ...(cartao === null ? {} : { temCartao: cartao }), ...(cartao && f.nomeCartao ? { nomeCartao: f.nomeCartao } : {}), pixTipo, pixChave: f.pixChave } : {}),
      });
      setEstado("enviado");
      window.scrollTo({ top: 0 });
    } catch (x: any) {
      setErro(x.message);
    } finally {
      setEnviando(false);
    }
  };
  const escolherPix = (t: string) => {
    setPixTipo(t);
    setF((x) => ({ ...x, pixChave: t === "CPF/CNPJ" ? x.cpf : t === "CELULAR" ? x.celular : "" }));
  };

  return (
    <div className="vtf">
      <header>
        <img src={logo} alt="Grupo Ulrik" />
        <b>Solicitação de Vale-Transporte</b>
      </header>
      <main>
        {estado === "abrindo" && <p>Abrindo...</p>}
        {estado === "erro" && (
          <section className="fim">
            <h2>Não foi possível abrir</h2>
            <p>{erro}</p>
          </section>
        )}
        {estado === "enviado" && (
          <section className="fim">
            <div style={{ fontSize: 54 }}>✅</div>
            <h2>Recebemos a sua solicitação</h2>
            <p>O RH da Ulrik já está com os seus dados. Pode fechar esta página.</p>
            <p className="peq">Precisa corrigir algo? Fale com o RH e peça um novo link.</p>
          </section>
        )}
        {estado === "aberto" && (
          <>
            <section>
              <h2>1. Seus dados</h2>
              <p className="peq">
                {[info.funcao, info.posto].filter(Boolean).join(" · ")}
              </p>
              <label>
                Nome completo
                <input value={f.nome} maxLength={120} autoComplete="name" onChange={(e) => setF({ ...f, nome: e.target.value })} />
              </label>
              <label>
                CPF
                <input value={f.cpf} inputMode="numeric" placeholder="000.000.000-00" onChange={(e) => setF({ ...f, cpf: cpfMascara(e.target.value) })} />
              </label>
              <label>
                Celular
                <input value={f.celular} inputMode="tel" placeholder="(11) 90000-0000" onChange={(e) => setF({ ...f, celular: celMascara(e.target.value) })} />
              </label>
              <label>
                Rua, número e complemento
                <input value={f.endereco} maxLength={160} autoComplete="street-address" onChange={(e) => setF({ ...f, endereco: e.target.value })} />
              </label>
              <label>
                Bairro e cidade
                <input value={f.bairroCidade} maxLength={120} onChange={(e) => setF({ ...f, bairroCidade: e.target.value })} />
              </label>
              <label>
                CEP
                <input value={f.cep} inputMode="numeric" placeholder="00000-000" onChange={(e) => setF({ ...f, cep: cepMascara(e.target.value) })} />
              </label>
            </section>
            <section>
              <h2>2. Você quer receber vale-transporte?</h2>
              <div className="op">
                <button type="button" aria-pressed={quer === true} onClick={() => setQuer(true)}>
                  Sim, quero receber
                </button>
                <button type="button" aria-pressed={quer === false} onClick={() => setQuer(false)}>
                  Não quero receber
                </button>
              </div>
            </section>
            {quer && (
              <>
                <p className="peq">O vale-transporte é para uma condução na ida e uma na volta.</p>
                <CamposTrajeto titulo="3. Ida ao trabalho" v={ida} aoMudar={setIda} />
                <button type="button" className="leve" onClick={() => setVolta(ida)}>
                  A volta é igual à ida
                </button>
                <CamposTrajeto titulo="4. Volta do trabalho" v={volta} aoMudar={setVolta} />
                <section>
                  <h2>5. Cartão e Pix</h2>
                  <label style={{ display: "block" }}>Você já tem cartão de transporte?</label>
                  <div className="op lado">
                    <button type="button" aria-pressed={cartao === true} onClick={() => setCartao(true)}>
                      Sim
                    </button>
                    <button type="button" aria-pressed={cartao === false} onClick={() => setCartao(false)}>
                      Não
                    </button>
                  </div>
                  {cartao && (
                    <label>
                      Nome do cartão
                      <input value={f.nomeCartao} maxLength={60} placeholder="Ex.: Bilhete Único, TOP, SOU" onChange={(e) => setF({ ...f, nomeCartao: e.target.value })} />
                    </label>
                  )}
                  <label style={{ display: "block" }}>Qual é a sua chave Pix? (precisa estar no seu nome)</label>
                  <div className="op lado">
                    {[
                      ["CPF/CNPJ", "CPF"],
                      ["CELULAR", "Celular"],
                      ["E-MAIL", "E-mail"],
                      ["ALEATÓRIA", "Aleatória"],
                    ].map(([v, n]) => (
                      <button key={v} type="button" aria-pressed={pixTipo === v} onClick={() => escolherPix(v)}>
                        {n}
                      </button>
                    ))}
                  </div>
                  {pixTipo && (
                    <label>
                      Chave Pix
                      <input
                        value={f.pixChave}
                        maxLength={160}
                        inputMode={pixTipo === "E-MAIL" ? "email" : pixTipo === "ALEATÓRIA" ? "text" : "numeric"}
                        autoCapitalize="none"
                        onChange={(e) => setF({ ...f, pixChave: pixTipo === "CPF/CNPJ" ? cpfMascara(e.target.value) : pixTipo === "CELULAR" ? celMascara(e.target.value) : e.target.value })}
                      />
                    </label>
                  )}
                </section>
              </>
            )}
            {quer !== null && (
              <section>
                <h2>Declaração e assinatura</h2>
                <p className="peq">
                  Nos termos da Lei nº 7.418/1985 e do Decreto nº 10.854/2021, declaro que as informações acima são verdadeiras e, caso tenha optado por receber o Vale-Transporte, comprometo-me a: a) utilizá-lo exclusivamente no meu deslocamento
                  residência–trabalho e vice-versa; b) atualizar estas informações anualmente ou sempre que mudar de endereço, de posto de trabalho ou de meio de transporte; c) autorizar o desconto de até 6% (seis por cento) do meu salário-base mensal
                  para custeio do Vale-Transporte. Estou ciente de que a declaração falsa ou o uso indevido do Vale-Transporte constituem falta grave.
                </p>
                <label style={{ display: "block" }}>Assine com o dedo:</label>
                <Assinatura aoMudar={setAssinatura} />
              </section>
            )}
            {erro && (
              <div className="erro" role="alert">
                {erro}
              </div>
            )}
            <button className="enviar" disabled={enviando || quer === null} onClick={enviar}>
              {enviando ? "Enviando..." : "Enviar solicitação"}
            </button>
            <p className="peq">Seus dados são usados só pelo RH e pelo financeiro da Ulrik para o vale-transporte.</p>
          </>
        )}
      </main>
    </div>
  );
}
