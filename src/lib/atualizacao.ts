// Atualização automática (12/2026). O GitHub Pages deixa o navegador
// guardar a página por até 10 minutos, e o app instalado no celular pode
// ficar aberto em segundo plano por horas — então uma publicação nova
// podia demorar a chegar. Aqui o app confere de tempos em tempos (e
// sempre que volta para a tela) se o arquivo principal publicado mudou:
// - voltando do segundo plano: recarrega sozinho (a pessoa não estava
//   no meio de nada);
// - com a tela em uso: mostra um aviso "Atualizar" e espera o toque.

const INTERVALO_MS = 5 * 60 * 1000;

function scriptAtual(): string | null {
  const s = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]');
  return s ? new URL(s.src).pathname.split('/').pop() ?? null : null;
}

async function scriptPublicado(): Promise<string | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}index.html?v=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const m = (await r.text()).match(/assets\/(index-[^"']+\.js)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function mostrarAviso() {
  if (document.getElementById('uzellar-atualizar')) return;
  const caixa = document.createElement('div');
  caixa.id = 'uzellar-atualizar';
  caixa.setAttribute('role', 'status');
  caixa.style.cssText =
    'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:9999;' +
    'display:flex;gap:12px;align-items:center;padding:10px 12px 10px 16px;border-radius:14px;background:#1B1B1E;' +
    'border:1px solid rgba(59,130,246,0.5);color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);max-width:92vw';
  const texto = document.createElement('span');
  texto.textContent = 'Nova versão do U-zellar disponível';
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.textContent = 'Atualizar';
  botao.style.cssText = 'background:#2563EB;color:#fff;border:none;border-radius:10px;padding:8px 14px;font:700 14px system-ui,sans-serif;cursor:pointer';
  botao.onclick = () => window.location.reload();
  caixa.append(texto, botao);
  document.body.appendChild(caixa);
}

export function instalarAtualizacaoAutomatica() {
  const atual = scriptAtual();
  if (!atual) return; // modo de desenvolvimento: nada a conferir
  let conferindo = false;
  const conferir = async (voltouAgora: boolean) => {
    if (conferindo) return;
    conferindo = true;
    try {
      const publicado = await scriptPublicado();
      if (publicado && publicado !== atual) {
        if (voltouAgora) window.location.reload();
        else mostrarAviso();
      }
    } finally {
      conferindo = false;
    }
  };
  setTimeout(() => conferir(false), 15000);
  setInterval(() => {
    if (document.visibilityState === 'visible') conferir(false);
  }, INTERVALO_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') conferir(true);
  });
}
