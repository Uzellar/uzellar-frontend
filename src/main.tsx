import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { instalarTratamentoDeLoginVencido } from './lib/api';
import { aplicarTema } from './lib/tema';
import { instalarAtualizacaoAutomatica } from './lib/atualizacao';

// Tema claro/escuro escolhido neste aparelho (antes de desenhar a tela).
aplicarTema();

instalarTratamentoDeLoginVencido();

// Permite instalar o Uzellar como app (tela inicial do celular/PC).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Sem service worker o sistema funciona normalmente — só não oferece "Instalar".
    });
  });
}

// Publicação nova chega sozinha (sem fechar e abrir o app).
instalarAtualizacaoAutomatica();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
