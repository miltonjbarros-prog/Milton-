// Acervo local dos autos baixados em lote (IndexedDB, só neste computador).
// "autos": numero -> { numero, baixadoEm, docs: [{ id, titulo, data, contentType, tamanho, guardado }] }
// "docs":  "numero|id" -> { contentType, bytes (ArrayBuffer) }

const NOME = 'emes-gab-acervo';
let conexao;

function abrir() {
  if (conexao) return conexao;
  conexao = new Promise((ok, erro) => {
    const r = indexedDB.open(NOME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('autos');
      r.result.createObjectStore('docs');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
  return conexao;
}

async function op(loja, modo, fn) {
  const db = await abrir();
  return new Promise((ok, erro) => {
    const tx = db.transaction(loja, modo);
    const req = fn(tx.objectStore(loja));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = () => erro(tx.error);
  });
}

export const salvarAutos = (registro) => op('autos', 'readwrite', (s) => s.put(registro, registro.numero));
export const lerAutos = (numero) => op('autos', 'readonly', (s) => s.get(numero));
export const listarAcervo = () => op('autos', 'readonly', (s) => s.getAll());
export const salvarDoc = (numero, id, contentType, bytes) => op('docs', 'readwrite', (s) => s.put({ contentType, bytes }, `${numero}|${id}`));
export const lerDoc = (numero, id) => op('docs', 'readonly', (s) => s.get(`${numero}|${id}`));

export async function apagarAutos(numero) {
  const reg = await lerAutos(numero);
  for (const d of reg?.docs || []) await op('docs', 'readwrite', (s) => s.delete(`${numero}|${d.id}`));
  await op('autos', 'readwrite', (s) => s.delete(numero));
}

export async function limparAcervo() {
  await op('docs', 'readwrite', (s) => s.clear());
  await op('autos', 'readwrite', (s) => s.clear());
}
