// Proteção de dados (LGPD) e governança do uso de IA (Res. CNJ 615/2025).

// ---------- máscara de dados pessoais ----------
// Os nomes das partes ficam (a minuta precisa deles); identificadores e contatos viram marcadores
// e voltam ao valor real quando a resposta chega.
const PADROES = [
  ['CNPJ', /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g],
  ['CPF', /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g],
  ['EMAIL', /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g],
  ['TELEFONE', /(?:\(\d{2}\)\s?|\b\d{2}\s)?\b9?\d{4}-\d{4}\b/g],
  ['CEP', /\b\d{5}-\d{3}\b/g],
];

export const AVISO_MASCARA = 'Marcadores como [CPF-1], [CNPJ-1], [EMAIL-1], [TELEFONE-1] e [CEP-1] substituem dados pessoais protegidos. Reproduza-os exatamente como estão, sem tentar adivinhar o valor.';

/** Substitui dados pessoais por marcadores. O mesmo valor recebe sempre o mesmo marcador. */
export function mascarar(texto, mapa = { porValor: {}, porMarcador: {}, conta: {} }) {
  let t = String(texto || '');
  for (const [tipo, re] of PADROES) {
    t = t.replace(re, (v) => {
      const chave = tipo + '|' + v.replace(/\D/g, '') + (tipo === 'EMAIL' ? v.toLowerCase() : '');
      if (!mapa.porValor[chave]) {
        mapa.conta[tipo] = (mapa.conta[tipo] || 0) + 1;
        const m = `[${tipo}-${mapa.conta[tipo]}]`;
        mapa.porValor[chave] = m;
        mapa.porMarcador[m] = v;
      }
      return mapa.porValor[chave];
    });
  }
  return { texto: t, mapa };
}

/** Devolve os valores reais no lugar dos marcadores. */
export function restaurar(texto, mapa) {
  if (!mapa?.porMarcador) return texto;
  return String(texto || '').replace(/\[(CPF|CNPJ|EMAIL|TELEFONE|CEP)[-\s](\d+)\]/g, (m, tipo, n) => mapa.porMarcador[`[${tipo}-${n}]`] ?? m);
}

export const totalMascarado = (mapa) => Object.keys(mapa?.porMarcador || {}).length;

// ---------- segredo de justiça ----------
const RE_SIGILO = /segredo de justi[çc]a|sigilos[oa]|\bsigilo\b/i;

export function sigiloso(item, pecas = []) {
  if (item?.sigilo) return true;
  const campos = [item?.etiquetas, item?.prioridades, item?.tarefa, item?.classe].flat().filter(Boolean).join(' ');
  if (RE_SIGILO.test(campos)) return true;
  return pecas.some((p) => p.selecionada && /segredo de justi[çc]a|tramita em sigilo|processo sigiloso/i.test((p.texto || '').slice(0, 3000)));
}

// ---------- registro de uso ----------
const MAX_REGISTRO = 5000;

export async function registrar(evento) {
  const { registro = [] } = await chrome.storage.local.get('registro');
  registro.push({ quando: new Date().toISOString(), ...evento });
  await chrome.storage.local.set({ registro: registro.slice(-MAX_REGISTRO) });
}

export async function lerRegistro() {
  return (await chrome.storage.local.get('registro')).registro || [];
}

export function registroCSV(lista) {
  const cols = ['quando', 'evento', 'processo', 'modo', 'modeloIA', 'modeloMinuta', 'tokensEntrada', 'tokensSaida', 'paginasImagem', 'dadosMascarados', 'sigiloso', 'revisado'];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [cols.join(';'), ...lista.map((r) => cols.map((c) => q(r[c])).join(';'))].join('\r\n');
}
