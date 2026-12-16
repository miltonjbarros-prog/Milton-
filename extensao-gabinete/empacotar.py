#!/usr/bin/env python3
"""Gera os pacotes da extensão.

  python3 empacotar.py          -> ../instalar/gabinete-inteligente.zip (para instalar "sem compactação")
  python3 empacotar.py --loja   -> dist/gabinete-inteligente-loja.zip (para a Chrome Web Store, sem o perfil do gabinete)
"""
import json, os, sys, zipfile

AQUI = os.path.dirname(os.path.abspath(__file__))
loja = '--loja' in sys.argv
versao = json.load(open(os.path.join(AQUI, 'manifest.json')))['version']
fora = {'empacotar.py', 'dist'} | ({'modelos'} if loja else set())
destino = os.path.join(AQUI, 'dist', 'gabinete-inteligente-loja.zip') if loja else os.path.join(AQUI, '..', 'instalar', 'gabinete-inteligente.zip')
os.makedirs(os.path.dirname(destino), exist_ok=True)
prefixo = '' if loja else 'gabinete-inteligente/'
with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED) as z:
    for raiz, pastas, arquivos in os.walk(AQUI):
        rel = os.path.relpath(raiz, AQUI)
        if rel.split(os.sep)[0] in fora:
            continue
        for a in sorted(arquivos):
            if a in fora or a.startswith('.'):
                continue
            caminho = os.path.join(raiz, a)
            z.write(caminho, prefixo + os.path.relpath(caminho, AQUI))
print(f'versão {versao}: {os.path.normpath(destino)}')
