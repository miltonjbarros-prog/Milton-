"""Gera build/.cache/praticos.json (enunciados públicos dos casos dos cadernos, embutidos na página)
e build/.cache/roteiros.json (roteiros de resolução, só no banco privado "roteiros/cNN")."""
import os, re, json, glob, html
from html.parser import HTMLParser
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)

class Blocks(HTMLParser):
    """Converte HTML simples em blocos: {k:'p'|'li'|'tab', ...}; texto em runs [texto, negrito]."""
    def __init__(s):
        super().__init__(); s.out = []; s.cur = None; s.b = 0; s.lists = []; s.row = None; s.cell = None; s.skip = 0
    def flush(s):
        if s.cur is not None:
            runs = [r for r in s.cur['r'] if r[0]]
            txt = ''.join(r[0] for r in runs).strip()
            if txt:
                # aparar espaços nas pontas
                runs[0][0] = runs[0][0].lstrip(); runs[-1][0] = runs[-1][0].rstrip()
                s.cur['r'] = runs; s.out.append(s.cur)
        s.cur = None
    def handle_starttag(s, t, a):
        a = dict(a)
        if t == 'p' and a.get('class') == 'bt': s.skip = 1; return
        if t in ('strong', 'b'): s.b += 1
        elif t in ('ol', 'ul'): s.lists.append([t, 0])
        elif t == 'li':
            s.flush(); s.lists[-1][1] += 1
            s.cur = {'k': 'li', 'n': s.lists[-1][1] if s.lists[-1][0] == 'ol' else 0, 'r': []}
        elif t == 'p': s.flush(); s.cur = {'k': 'p', 'r': []}
        elif t == 'table': s.flush(); s.out.append({'k': 'tab', 'rows': []})
        elif t == 'tr': s.row = []
        elif t in ('td', 'th'): s.cell = ''
        elif t == 'br' and s.cur is not None: s.cur['r'].append(['\n', 0])
    def handle_endtag(s, t):
        if s.skip and t == 'p': s.skip = 0; return
        if t in ('strong', 'b'): s.b -= 1
        elif t in ('ol', 'ul'): s.flush(); s.lists.pop()
        elif t in ('p', 'li'): s.flush()
        elif t in ('td', 'th'): s.row.append(re.sub(r'\s+', ' ', s.cell).strip()); s.cell = None
        elif t == 'tr': s.out[-1]['rows'].append(s.row); s.row = None
    def handle_data(s, d):
        if s.skip: return
        if s.cell is not None: s.cell += d; return
        d = re.sub(r'\s+', ' ', d)
        if s.cur is None:
            if not d.strip(): return
            s.cur = {'k': 'p', 'r': []}
        s.cur['r'].append([d, 1 if s.b else 0])

def blocks(h):
    p = Blocks(); p.feed(h); p.flush(); return p.out

def meta(src):
    m = re.search(r'<!--(.*?)-->', src, re.S); d = {}
    for kv in m.group(1).split('|'):
        if ':' in kv: k, v = kv.split(':', 1); d[k.strip()] = v.strip()
    return d

PR, RO = [], {}
for f in sorted(glob.glob(os.path.join(ROOT, 'src', 'caderno-*.html'))):
    n = re.search(r'caderno-(\d+)', f).group(1); cid = 'c' + n
    src = open(f, encoding='utf-8').read()
    a = src.index('<div class="caso">'); b = src.index('</div>', a) + 6
    enun = [x for x in blocks(src[a:b])]
    PR.append({'id': cid, 'n': int(n), 'cad': 'Caderno ' + n, 'tit': meta(src).get('titulo', ''),
               'enun': ['\n'.join([''.join(r[0] for r in x['r'])]) for x in enun if x['k'] in ('p', 'li')]})
    rot = blocks(open(os.path.join(ROOT, 'src', 'roteiros', 'caderno-%s.html' % n), encoding='utf-8').read())
    RO[cid] = {'b': rot}
os.makedirs(os.path.join(HERE, '.cache'), exist_ok=True)
json.dump(PR, open(os.path.join(HERE, '.cache', 'praticos.json'), 'w'), ensure_ascii=False)
json.dump(RO, open(os.path.join(HERE, '.cache', 'roteiros.json'), 'w'), ensure_ascii=False)
print(len(PR), 'casos;', sum(len(json.dumps(v, ensure_ascii=False)) for v in RO.values()), 'bytes de roteiro')
