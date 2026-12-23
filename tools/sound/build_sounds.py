"""Recorta grabaciones reales de switches y arma un MP3 por voz.

    python tools/sound/build_sounds.py <carpeta con las grabaciones>

La carpeta lleva cuatro subcarpetas (buttons, mechvibes, kbsim, daktilo) con los
archivos originales; de dónde salen y con qué licencia está en CREDITS.md.
No se sintetiza ni se cambia el timbre: solo se corta, se nivela y se desvanece
la cola. Cada voz empieza con una marca corta que la página usa para ubicar los
cortes, porque cada navegador agrega un retraso distinto al abrir un MP3.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR, ROOT, SRC = 48000, Path(__file__).resolve().parents[2], Path(sys.argv[1])
KEYS = json.loads((ROOT / 'src/data/layout.json').read_text('utf8'))['keys']
ms = lambda v: int(round(v * SR / 1000))


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    # si los dos canales casi no coinciden, sumarlos borraría parte del golpe: se queda el más fuerte
    c = np.corrcoef(x[:, 0], x[:, 1])[0, 1] if x.std() else 1
    m = x.mean(1) if c > 0.6 else x[:, int(np.argmax((x ** 2).sum(0)))]
    return sosfiltfilt(butter(2, 35, 'hp', fs=SR, output='sos'), m)


def env(x, win=1.5):
    n = max(1, ms(win)); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))


def fade(x, a=0.6, b=12):
    y = x.copy(); n, m = min(ms(a), len(y) // 4), min(ms(b), len(y) // 2)
    y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return y


def tail(x, floor=0.012, least=45, most=240):
    """Corta donde el sonido ya se apagó."""
    e = env(x, 4); on = np.nonzero(e > e.max() * floor)[0]
    return x[:min(len(x), ms(most), max(ms(least), (on[-1] if len(on) else 0) + ms(10)))]


def onset(e, peak, frac, back):
    """Retrocede desde el golpe hasta donde empieza a oírse, sin pasar de `back` ms."""
    lo = max(0, peak - ms(back)); hot = np.nonzero(e[lo:peak + 1] > e[peak] * frac)[0]
    return lo + (hot[0] if len(hot) else 0)


def one(x, frac=0.1, back=16):
    e = env(x); p = int(np.argmax(e)); return fade(tail(x[max(0, onset(e, p, frac, back) - ms(1)):]))


def pair(x, start, stop):
    """Una tecla grabada de corrido: bajada y, unos 110 ms después, soltada."""
    a, b = max(0, ms(start - 12)), min(len(x), ms(stop)); s = x[a:b]; e = env(s)
    p = int(np.argmax(e[:ms(75)])); first = max(0, onset(e, p, 0.1, 16) - ms(1))
    lo, hi = p + ms(48), min(len(s), p + ms(215)); up = None
    if hi - lo > ms(20):
        q = lo + int(np.argmax(e[lo:hi])); before = e[max(p + ms(30), q - ms(60)):max(p + ms(31), q - ms(16))]
        # solo cuenta si sobresale de la cola del golpe anterior
        if e[q] > 1.8 * np.median(before) and e[q] > e[p] * 0.02: up = max(p + ms(40), onset(e, q, 0.22, 14) - ms(1))
    # el dedo ya hace ruido al empezar a soltar: eso no es parte de la bajada
    down = s[first:max(p + ms(34), up - ms(24)) if up else min(len(s), p + ms(80))]
    return fade(tail(down)), (fade(tail(s[up:])) if up else None)


def weigh(x):
    """Qué tan fuerte se oye un golpe: los 30 ms más intensos, con menos peso en los graves."""
    y = sosfilt(butter(1, 250, 'hp', fs=SR, output='sos'), x); n = min(len(y), ms(30))
    return float(np.sqrt(np.convolve(y * y, np.ones(n) / n, 'valid').max()))


def keyed(name):
    """Mechvibes: cada tecla con su propia grabación."""
    x = load(SRC / f'mechvibes/{name}-sound.ogg'); d = json.loads((SRC / f'mechvibes/{name}-config.json').read_text('utf8'))['definitions']
    at = {k: (v['timing'][0][0], v['timing'][-1][1]) for k, v in d.items()}; starts = sorted({a for a, _ in at.values()})
    took = []
    for k in KEYS:
        a, b = at.get(k['code']) or at['ControlRight' if k['id'] == 'fn' else 'KeyG']
        nxt = next((s for s in starts if s > a + 1), 1e9); took.append(pair(x, a, min(b + 90, nxt - 14)))
    # hay teclas que en el original quedaron mudas o cortadas: usan la grabación de la vecina más parecida
    lo, hi = np.median([weigh(d) for d, _ in took]), np.median([weigh(u) for _, u in took if u is not None])
    fine = [[len(d) > ms(34) and weigh(d) > lo * 0.22 for d, _ in took], [u is not None and len(u) > ms(25) and weigh(u) > hi * 0.22 for _, u in took]]
    clips, sides = [], []
    for n in (0, 1):
        near = lambda i: min((j for j in range(len(KEYS)) if fine[n][j]), key=lambda j: abs(KEYS[j]['x'] - KEYS[i]['x']) + 2 * abs(KEYS[j]['row'] - KEYS[i]['row']) + 6 * abs(KEYS[j]['w'] - KEYS[i]['w']))
        own, side = {}, []
        for i in range(len(KEYS)):
            j = near(i)
            if j not in own: own[j] = len(clips); clips.append(took[j][n])
            side.append([own[j]])
        sides.append(side); print(f"  {name} {'suelta' if n else 'baja'}: prestadas {[k['id'] for k, ok in zip(KEYS, fine[n]) if not ok]}")
    return clips, *sides


def grouped(groups, pick):
    """Varias tomas por grupo de teclas."""
    clips, idx = [], {}
    for g, xs in groups.items(): idx[g] = list(range(len(clips), len(clips) + len(xs))); clips += xs
    down, up = zip(*[pick(k) for k in KEYS]); flat = lambda gs: [i for g in gs for i in idx[g]]
    return clips, [flat(d) for d in down], [flat(u) for u in up]


def buttons(prefix, counts):
    """Josh Comeau: tomas ya separadas por segundo; baja en .000 y suelta en .200."""
    g = {}
    for part, n in counts.items():
        x = load(SRC / f'buttons/{prefix}-{part}.mp3')
        g[part] = [fade(tail(x[ms(1000 * i):ms(1000 * i + 190)])) for i in range(1, n + 1)]
        g[part + '_'] = [fade(tail(x[ms(1000 * i + 200):ms(1000 * i + 700)])) for i in range(1, n + 1)]
    def pick(k):
        part = 'space' if k['id'] == 'space' else 'hard' if 'hard' in counts and k['w'] >= 1.9 else 'medium' if k['w'] >= 1.2 or k['row'] == 0 else 'soft'
        return [part], [part + '_']
    return grouped(g, pick)


def kbsim(name):
    f = lambda n: one(load(SRC / f'kbsim/{name}-{n}.mp3')); special = {'space': 'SPACE', 'enter': 'ENTER', 'back': 'BACKSPACE'}
    has = lambda n: (SRC / f'kbsim/{name}-{n}.mp3').exists(); g = {f'r{r}': [f(f'press-GENERIC_R{r}')] for r in range(5)}; g['_'] = [f('release-GENERIC')]
    for k, n in special.items():
        if has('press-' + n): g[k] = [f('press-' + n)]
        if has('release-' + n): g[k + '_'] = [f('release-' + n)]
    def pick(k):
        i, r = k['id'], min(4, max(0, k['row'] - 1))
        # una toma por fila; la de la fila vecina entra de vez en cuando para que no suene a disco rayado
        d = [i] if i in g else [f'r{r}', f'r{r}', f'r{r - 1 if r else 1}']
        return d, [i + '_' if i + '_' in g else '_']
    return grouped(g, pick)


def typewriter():
    f = lambda n: load(SRC / f'daktilo/{n}.mp3'); full = lambda x, m: fade(tail(x, 0.006, 45, m), 0.6, 60)
    g = {'key': [one(f('keydown'), 0.1, 14)], 'key_': [one(f('keyup'))], 'enter': [full(f('newline'), 830)], 'bell': [full(f('ding'), 1000)]}
    c, d, u = grouped(g, lambda k: (['enter'], ['key_']) if k['id'] == 'enter' else (['key'], ['key_']))
    return c, d, u, {'bell': len(g['key']) + len(g['key_']) + 1}


# nivel de cada voz frente a las demás, en decibelios: un clic grueso suena más que un silencioso
VOICES = {
    'reaper': (None, 0),
    'red': (lambda: keyed('cherrymx-red-abs'), 0), 'brown': (lambda: keyed('cherrymx-brown-pbt'), 0), 'blue': (lambda: keyed('cherrymx-blue-pbt'), 1.5),
    'ink': (lambda: kbsim('blackink'), 0), 'cream': (lambda: kbsim('cream'), 0), 'panda': (lambda: kbsim('holypanda'), 1), 'navy': (lambda: kbsim('boxnavy'), 2),
    'topre': (lambda: keyed('topre-purple-hybrid-pbt'), 0), 'buckling': (lambda: kbsim('buckling'), 2), 'alps': (lambda: kbsim('bluealps'), 1.5),
    'silent': (None, -9), 'typewriter': (typewriter, 2),
}
TARGET, GAP, MARK = 0.062, ms(34), ms(80)


def counts(name):
    import re
    text = (SRC / 'buttons/sprite-data.txt').read_text('utf8'); return int(re.search(rf"'{name}': getSubsetOfData\((\d+)\)", text)[1])


def build(voice):
    make, db = VOICES[voice]
    if voice == 'silent': make = lambda: buttons('uhk', {p: counts('uhk-' + p) for p in ('soft', 'medium', 'space')})
    if voice == 'reaper': make = lambda: buttons('hi75', {p: counts('hi75-' + p) for p in ('soft', 'medium', 'hard', 'space')})
    clips, down, up, *more = make(); normal = [weigh(clips[i]) for k, d in zip(KEYS, down) if k['w'] < 1.2 for i in d]
    gain = TARGET * 10 ** (db / 20) / np.median(normal); note = 0
    beep = np.sin(2 * np.pi * 3000 * np.arange(ms(4)) / SR) * np.hanning(ms(4)) * 0.8
    out, at, t = [np.zeros(MARK), beep, np.zeros(GAP * 2)], [], MARK + len(beep) + GAP * 2
    for c in clips:
        c = c * gain; peak = np.abs(c).max()
        if peak > 0.97: c *= 0.97 / peak; note += 1
        at.append([t, len(c)]); out += [c, np.zeros(GAP)]; t += len(c) + GAP
    x = np.concatenate(out).astype('<f4'); dst = ROOT / f'src/assets/sounds/{voice}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '128k', str(dst)], input=x.tobytes(), check=True)
    ref = MARK + int(np.argmax(np.abs(beep) > 0.4))
    print(f'{voice:11} {len(clips):3} cortes {len(x) / SR:5.1f} s {dst.stat().st_size // 1024:4} KB  ganancia {20 * np.log10(gain):+5.1f} dB  bajados por pico {note}')
    # en décimas de milisegundo, contadas desde la marca
    tenth = lambda n: round(n / SR * 1e4)
    return {'clips': [[tenth(a - ref), tenth(n)] for a, n in at], 'down': down, 'up': up, **(more[0] if more else {})}


if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    (ROOT / 'src/assets/sounds').mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as ex: data = dict(zip(VOICES, ex.map(build, VOICES)))
    (ROOT / 'src/data/sounds.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', 'utf8')
