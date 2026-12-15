"""Tira o "Roteiro de resolução" (div.gab) do caso prático de cada caderno e guarda em src/roteiros/.
No PDF fica um aviso: o roteiro só é liberado na plataforma depois que o aluno entrega a peça."""
import os, re, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AVISO = ('<div class="box tip"><p class="bt">Roteiro de resolução: na plataforma, depois da entrega</p>'
         '<p>Escreva a peça à mão, na folha de resposta, como se estivesse no Exame de Ordem. Depois, digitalize e envie em '
         '<strong>Prática Penal › Casos dos cadernos</strong>. O roteiro de resolução e a distribuição dos pontos deste caso '
         'são liberados para você na plataforma somente depois da entrega: primeiro você resolve, depois confere.</p></div>')
def bloco(s, a):
    d = 0
    for m in re.finditer(r'<(/?)div\b[^>]*>', s[a:]):
        d += -1 if m.group(1) else 1
        if d == 0:
            return a + m.end()
for f in sorted(glob.glob(os.path.join(ROOT, 'src', 'caderno-*.html'))):
    s = open(f, encoding='utf-8').read()
    dest = os.path.join(ROOT, 'src', 'roteiros', os.path.basename(f))
    if '<div class="gab">' not in s:
        continue
    a = s.index('<div class="gab">'); b = bloco(s, a)
    open(dest, 'w', encoding='utf-8').write(s[a:b] + '\n')
    s = s[:a] + AVISO + s[b:]
    open(f, 'w', encoding='utf-8').write(s)
    print('ok', os.path.basename(f))
