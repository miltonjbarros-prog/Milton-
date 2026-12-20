// Ao clicar no ícone, abre a tela da extensão numa aba.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('app.html') });
});
