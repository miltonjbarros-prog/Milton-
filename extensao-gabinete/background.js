/*
 * EMES GAB — service worker.
 * - Abre o painel lateral ao clicar no ícone.
 * - Renomeia o PDF dos autos baixado do PJe para a pasta do dia (sincronizável com o Google Drive).
 * - Executa a fila de download automático dos autos (abre cada processo numa aba
 *   em segundo plano, aciona o botão de download do PJe e fecha a aba).
 */

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

let esperado = null; // { numero, pasta, data, ate }

function nomeSeguro(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .()-]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function caminhoAutos(e, extensao) {
  const pasta = nomeSeguro(e.pasta || 'Gabinete PJe');
  return `${pasta}/${e.data}/${nomeSeguro(e.numero)}/${nomeSeguro(e.numero)} - autos${extensao}`;
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  try {
    // blob:/data: (PJe novo gera o PDF no navegador): vale a origem de dentro do endereço ou o "referrer".
    const u = String(item.finalUrl || item.url || '');
    let host = '';
    try { host = new URL(u.replace(/^blob:/, '')).hostname; } catch (e) { /* data: */ }
    if (!host && item.referrer) try { host = new URL(item.referrer).hostname; } catch (e) { /* ignora */ }
    const doPJe = /\.jus\.br$|\.cnj\.cloud$/.test(host) || (/^(blob|data):/.test(u) && !host);
    if (esperado && Date.now() < esperado.ate && doPJe && !item.byExtensionId) {
      const ext = (item.filename.match(/\.[a-z0-9]{2,5}$/i) || ['.pdf'])[0];
      suggest({ filename: caminhoAutos(esperado, ext), conflictAction: 'uniquify' });
      const e = esperado;
      esperado = null;
      chrome.runtime.sendMessage({ origem: 'bg', tipo: 'downloadRenomeado', numero: e.numero, id: item.id }).catch(() => {});
      return;
    }
  } catch (err) { /* segue o nome padrão */ }
  suggest();
});

function esperarAbaCarregar(tabId, ms = 60000) {
  return new Promise((res) => {
    const fim = setTimeout(() => { chrome.tabs.onUpdated.removeListener(ouvir); res(false); }, ms);
    function ouvir(id, info) {
      if (id === tabId && info.status === 'complete') {
        clearTimeout(fim);
        chrome.tabs.onUpdated.removeListener(ouvir);
        setTimeout(() => res(true), 2500); // dá tempo para o Angular/JSF do PJe montar a tela
      }
    }
    chrome.tabs.onUpdated.addListener(ouvir);
  });
}

function esperarDownloadIniciar(ms = 45000) {
  return new Promise((res) => {
    const fim = setTimeout(() => { chrome.downloads.onCreated.removeListener(ouvir); res(null); }, ms);
    function ouvir(item) {
      clearTimeout(fim);
      chrome.downloads.onCreated.removeListener(ouvir);
      res(item);
    }
    chrome.downloads.onCreated.addListener(ouvir);
  });
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
let filaRodando = false;
let cancelarFila = false;

async function rodarFila({ itens, pasta, data }) {
  if (filaRodando) return;
  filaRodando = true;
  cancelarFila = false;
  const avisar = (dados) => chrome.runtime.sendMessage({ origem: 'bg', tipo: 'fila', ...dados }).catch(() => {});
  let ok = 0;
  for (let i = 0; i < itens.length && !cancelarFila; i++) {
    const it = itens[i];
    avisar({ etapa: 'abrindo', i, total: itens.length, numero: it.numero });
    let tab;
    try {
      tab = await chrome.tabs.create({ url: it.link, active: false });
      await esperarAbaCarregar(tab.id);
      esperado = { numero: it.numero, pasta, data, ate: Date.now() + 90000 };
      const iniciou = esperarDownloadIniciar();
      // tenta algumas vezes: o botão pode demorar a aparecer
      for (let t = 0; t < 4; t++) {
        await chrome.tabs.sendMessage(tab.id, { alvo: 'pje', acao: 'downloadAutos', req: 'fila' }).catch(() => {});
        const r = await Promise.race([iniciou, pausa(6000).then(() => 'tarde')]);
        if (r && r !== 'tarde') { ok++; avisar({ etapa: 'baixado', i, total: itens.length, numero: it.numero }); break; }
        if (t === 3) avisar({ etapa: 'falhou', i, total: itens.length, numero: it.numero });
      }
      await pausa(3000);
    } catch (e) {
      avisar({ etapa: 'falhou', i, total: itens.length, numero: it.numero, erro: String(e.message || e) });
    } finally {
      esperado = null;
      if (tab) chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
  filaRodando = false;
  avisar({ etapa: 'fim', ok, total: itens.length });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.alvo !== 'bg') return;
  if (msg.acao === 'esperarDownload') {
    esperado = { numero: msg.numero, pasta: msg.pasta, data: msg.data, ate: Date.now() + 90000 };
    sendResponse({ ok: true });
  } else if (msg.acao === 'filaDownload') {
    rodarFila(msg);
    sendResponse({ ok: true });
  } else if (msg.acao === 'cancelarFila') {
    cancelarFila = true;
    sendResponse({ ok: true });
  }
});
