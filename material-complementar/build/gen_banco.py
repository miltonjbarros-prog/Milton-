"""Gera build/.cache/banco.json: os 17 casos das entregas semanais (db "banco/sNN")."""
import json, os, re, html, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from casos_data import CASOS
def strip(t):
    t = t.replace('<br><br>', '\n\n').replace('<br>', '\n').replace('</p>', '\n\n')
    return re.sub(r'\n{3,}', '\n\n', html.unescape(re.sub(r'<[^>]+>', '', t))).strip()
PID = ['resposta', 'memoriais', 'apelacao', 'rese', 'agravo', 'revisao', 'queixa', 'relaxamento']
MAP = {'s02': 7, 's05': 1, 's07': 2, 's10': 8, 's13': 4, 's15': 5, 's16': 6, 's17': 3}
B = {}
for sid, n in MAP.items():
    c = CASOS[n - 1]
    B[sid] = {'t': c['t'], 'pid': PID[n - 1], 'enun': strip(c['enun']), 'esp': [[strip(a), v] for a, v in c['esp']], 'nota': strip(c.get('nota', ''))}
try:
    from casos_novos import NOVOS
    for sid, c in NOVOS.items():
        B[sid] = {'t': c['t'], 'pid': c['pid'], 'enun': strip(c['enun']), 'esp': [[strip(a), v] for a, v in c['esp']], 'nota': strip(c.get('nota', ''))}
except ImportError:
    pass
for k, v in B.items():
    assert abs(sum(x[1] for x in v['esp']) - 5) < 1e-6, k
os.makedirs(os.path.join(os.path.dirname(__file__), '.cache'), exist_ok=True)
json.dump(dict(sorted(B.items())), open(os.path.join(os.path.dirname(__file__), '.cache', 'banco.json'), 'w'), ensure_ascii=False)
print(sorted(B))
