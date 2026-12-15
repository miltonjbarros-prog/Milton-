# Tema UniFAMESC (azul institucional) + identificação do professor.
# Executado por platform.py sobre a string `s` (index.html). Idempotente.

REPL = [
    # paleta: neutros frios + azuis da UniFAMESC (timbrado #004080, capa #002850, ciano #0098d8)
    ('--bg:light-dark(#f6f5f4,#0e0c0d);--card:light-dark(#ffffff,#181415);--ink:light-dark(#1c1917,#f4f1f1);--mute:light-dark(#68615e,#a59d9b);',
     '--bg:light-dark(#f3f6fa,#0a1018);--card:light-dark(#ffffff,#111a25);--ink:light-dark(#122033,#eef3f9);--mute:light-dark(#566577,#9aa9ba);'),
    ('--line:light-dark(#e6e2df,#2c2627);--line2:light-dark(#d6d1cd,#3d3536);',
     '--line:light-dark(#e1e7ef,#1f2b3a);--line2:light-dark(#cbd5e1,#2e3d50);'),
    ('--brand:#7f1d2d;--b2:light-dark(#7f1d2d,#f0a3b0);--soft:light-dark(#f8eef0,#2a161b);--side:light-dark(#3b0b15,#140a0d);',
     '--brand:#004080;--b2:light-dark(#004080,#7fbef0);--soft:light-dark(#e8f0f9,#10233a);--side:light-dark(#002850,#06111d);--cy:#0098d8;--navy:#002850;'),
    ('--sh:0 1px 2px rgba(28,25,23,.05),0 1px 3px rgba(28,25,23,.04)}',
     '--sh:0 1px 2px rgba(0,40,80,.05),0 2px 6px rgba(0,40,80,.05)}'),
    ('.btn.pri:hover{background:#6a1725}', '.btn.pri:hover{background:#00356b}'),
    ('color:#f1e6e8;padding:22px 14px 18px', 'color:#e6eef7;padding:22px 14px 18px'),
    ('.brand small{display:block;font-size:12.5px;color:#cdb5ba}', '.brand small{display:block;font-size:12.5px;color:#9fc3e4}'),
    ('.nav .g{font-size:12.5px;color:#b99da3;', '.nav .g{font-size:12.5px;color:#7fa6cc;'),
    ('font-weight:500;color:#eadcdf}', 'font-weight:500;color:#dce7f3}'),
    ('.nav a[aria-current] svg{color:#ffd9a0}', '.nav a[aria-current] svg{color:#5cc8f5}'),
    ('.mini .r{display:flex;justify-content:space-between;font-size:13px;color:#d8c4c8}',
     '.mini .r{display:flex;justify-content:space-between;font-size:13px;color:#b9cfe5}'),
    ('.track i{display:block;height:100%;background:#ffd9a0;width:0}',
     '.track i{display:block;height:100%;background:linear-gradient(90deg,#0098d8,#5cc8f5);width:0}'),
    ('.cont .k{font-size:13.5px;color:#f0cdd3}', '.cont .k{font-size:13.5px;color:#a9d8f5}'),
    ('.cont p{color:#f6e3e6;margin:0;max-width:52ch}', '.cont p{color:#e2eefa;margin:0;max-width:52ch}'),
    # marca da barra lateral
    ('<div><b>Prática Penal</b><small>Processo e peças penais</small></div></div>',
     '<div><b>Prática Penal</b><small>UniFAMESC · Direito</small></div></div>'),
    # busca
    ('content="Plataforma da disciplina de Prática Penal para',
     'content="Plataforma da disciplina Prática Jurídica Simulada IV – Penal, do Prof. Milton Barros (UniFAMESC, 2027/1), em azul institucional, para'),
    # cabeçalho do painel
    ('<div class="ph"><h1>Painel da disciplina</h1><p>Aprenda o processo penal do zero, escolha a peça certa e escreva-a à mão.</p></div>',
     '<div class="hero"><div class="hero-t"><span class="eyebrow">UniFAMESC · Curso de Direito · 9º período · 2027/1</span>'
     '<h1>Prática Jurídica Simulada IV – Penal</h1>'
     '<p>Aprenda o processo penal do zero, escolha a peça certa e escreva-a à mão.</p></div>'
     '<div class="hero-p"><span class="av" aria-hidden="true">MB</span><div><small>Professor</small><b>Prof. Milton Barros</b><span>Campus Bom Jesus do Itabapoana · noite</span></div></div></div>'),
]
for a, b in REPL:
    s = s.replace(a, b)

PROF = ('<div class="prof"><span class="av" aria-hidden="true">MB</span><div><small>Professor</small>'
        '<b>Prof. Milton Barros</b><span>Turma 2027/1 · noite</span></div></div>\n')
if 'class="prof"' not in s:
    s = s.replace('<nav class="nav" id="nav">', PROF + '<nav class="nav" id="nav">', 1)

FOOT = ('<footer class="foot"><span><b>UniFAMESC</b> · Prática Jurídica Simulada IV – Penal · 2027/1</span>'
        '<span>Prof. Milton Barros</span></footer>\n')
if 'class="foot"' not in s:
    s = s.replace('</main>', FOOT + '</main>', 1)

CSS = r'''/* tema unifamesc */
.side{background:linear-gradient(180deg,#003466 0%,var(--side) 55%,#001c3a 100%);border-right:3px solid var(--cy)}
.logo{background:#fff;color:#004080;box-shadow:0 0 0 2px rgba(92,200,245,.35)}
.nav a[aria-current]{background:rgba(92,200,245,.16);box-shadow:inset 3px 0 0 var(--cy)}
.mini{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}
.prof{display:flex;align-items:center;gap:11px;padding:12px;border-radius:12px;background:rgba(0,152,216,.14);border:1px solid rgba(92,200,245,.25)}
.cont p{text-align:left;hyphens:manual}
.av{flex:none;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font:700 14px/1 var(--serif);letter-spacing:.02em;color:#fff;background:linear-gradient(135deg,#0098d8,#004080)}
.prof small,.hero-p small{display:block;font-size:11.5px;text-transform:uppercase;letter-spacing:.08em;color:#8fbbe2}
.prof b{display:block;color:#fff;font-size:14.5px;line-height:1.25}
.prof span:not(.av){display:block;font-size:12.5px;color:#b9cfe5}
h1,h2{color:light-dark(#002850,#eef3f9)}
.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:20px 28px;flex-wrap:wrap;margin-bottom:26px;padding-bottom:22px;border-bottom:1px solid var(--line);position:relative}
.hero:after{content:"";position:absolute;left:0;bottom:-1px;width:96px;height:3px;border-radius:2px;background:linear-gradient(90deg,#004080,#0098d8)}
.hero-t{flex:1 1 420px}
.hero-t p{color:var(--mute);margin:8px 0 0;font-size:16px;text-align:left;hyphens:manual}
.eyebrow{display:inline-block;font-size:12.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--b2);margin-bottom:10px}
.hero-p{display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:12px;background:var(--card);border:1px solid var(--line);box-shadow:var(--sh)}
.hero-p small{color:var(--mute)}
.hero-p b{display:block;font-family:var(--serif);font-size:17px;color:var(--b2)}
.hero-p span:not(.av){display:block;font-size:12.5px;color:var(--mute)}
.cont{background:linear-gradient(135deg,#002850 0%,#004080 55%,#0060a8 100%);box-shadow:0 10px 30px -12px rgba(0,64,128,.55)}
.cont:before{content:"";position:absolute;left:0;top:0;right:0;height:4px;background:linear-gradient(90deg,#0098d8,#5cc8f5)}
.cont .btn{color:#004080}
.card{transition:box-shadow .2s,border-color .2s}
a.card:hover,.mat .card:hover{border-color:light-dark(#9fc3e4,#2e5a85);box-shadow:0 6px 18px -8px rgba(0,64,128,.35)}
.tag.b{background:var(--soft);color:var(--b2)}
.foot{max-width:1180px;margin:0 auto;padding:18px clamp(16px,4vw,48px) 28px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:13px;color:var(--mute);border-top:1px solid var(--line)}
.foot b{color:var(--b2)}
::selection{background:light-dark(#cfe6f7,#1d4a75)}
@media(max-width:1000px){.side{border-right:0;border-bottom:3px solid var(--cy)}.prof{display:none}.hero-p{flex:1 1 100%}}
'''
if '/* tema unifamesc */' in s:
    a = s.index('/* tema unifamesc */')
    b = s.index('</style>', a)
    s = s[:a] + CSS + s[b:]
else:
    s = s.replace('</style>', CSS + '</style>', 1)
