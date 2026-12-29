#!/usr/bin/env python3
"""Monta os BANCOS de som gravado do app (src/audio/gravados/<banco>.mp3 + indice.json).

  python3 -I scripts/som/monta.py PASTA_DOS_ORIGINAIS [banco ...]

PASTA_DOS_ORIGINAIS/<id>/<id>.wav = gravações CC0 do Freesound (ids, autores e endereços em
docs/AUDIO.md; a lista do que cada banco usa está em scripts/som/receitas.py).
Cada banco é UM mp3 mono de 32 kHz com as amostras em fila, separadas por silêncio; o índice
diz onde cada uma começa e quanto dura. Precisa de numpy e ffmpeg.
Os originais são dado não confiável: aqui só se leem amostras PCM, nada é executado.
"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, '..', '..', 'src', 'audio', 'gravados')
SR = 32000
VAO = 0.08  # s de silêncio entre amostras


def db(x):
    return 20 * np.log10(max(1e-9, x))


def ler(pasta, i):
    w = wave.open(os.path.join(pasta, str(i), f'{i}.wav'))
    d = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float64) / 32768
    if w.getnchannels() > 1:
        d = d.reshape(-1, w.getnchannels()).mean(axis=1)
    return muda_taxa(d, w.getframerate(), SR)


def muda_taxa(x, a, b):
    """troca a taxa por FFT (corta acima do limite: sem chiado de dobra)"""
    if a == b or not len(x):
        return x
    n = int(round(len(x) * b / a))
    X = np.fft.rfft(np.r_[x, np.zeros(a // 10)])
    m = int(round((len(x) + a // 10) * b / a))
    Y = np.zeros(m // 2 + 1, complex)
    k = min(len(X), len(Y))
    Y[:k] = X[:k]
    return np.fft.irfft(Y, m)[:n] * (m / (len(x) + a // 10))


def filtra(x, alta=0.0, baixa=0.0, ordem=4):
    n = len(x) + SR // 5
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR)
    if alta:
        X *= 1 / np.sqrt(1 + (alta / np.maximum(f, 1e-3)) ** (2 * ordem))
    if baixa:
        X *= 1 / np.sqrt(1 + (f / baixa) ** (2 * ordem))
    return np.fft.irfft(X, n)[: len(x)]


def limpa(x, forca=12.0):
    """tira o chiado de fundo: em cada faixa, o que está no nível dos trechos quietos desce `forca` dB"""
    N, H = 1024, 256
    j = np.hanning(N + 1)[:N]
    y = np.r_[np.zeros(N), x, np.zeros(N)]
    q = 1 + (len(y) - N) // H
    F = np.array([np.fft.rfft(y[i * H : i * H + N] * j) for i in range(q)])
    A = np.abs(F)
    ruido = np.percentile(A[4:-4], 15, axis=0) + 1e-9
    g = np.clip((A / (ruido * 2.2) - 0.6) / 1.6, 0, 1)
    g = (g[np.maximum(0, np.arange(q) - 1)] + g + g[np.minimum(q - 1, np.arange(q) + 1)]) / 3
    k = np.ones(5) / 5
    g = np.array([np.convolve(l, k, 'same') for l in g])
    piso = 10 ** (-forca / 20)
    F *= piso + (1 - piso) * g
    out = np.zeros(len(y))
    for i in range(q):
        out[i * H : i * H + N] += np.fft.irfft(F[i], N) * j
    return out[N : N + len(x)] / 1.5


def nivel(x):
    """RMS da janela de 300 ms mais forte (a mesma conta de measure() em src/audio/sound.ts)"""
    w = min(len(x), int(SR * 0.3))
    c = np.cumsum(np.r_[0, x * x])
    return float(np.sqrt((c[w:] - c[:-w]).max() / w))


def toques(x, sep=0.2, limiar=10.0):
    """começo de cada batida: subida rápida do volume (janela de 5 ms) acima do fundo"""
    n = SR // 200
    y = filtra(x, 90)
    k = len(y) // n
    e = np.sqrt((y[: k * n].reshape(k, n) ** 2).mean(axis=1) + 1e-12)
    d = 20 * np.log10(e)
    fundo = np.percentile(d, 25)
    topo = np.percentile(d, 99)
    T = max(fundo + limiar, topo - 20)
    r = []
    i = 0
    while i < k:
        if d[i] > T and d[i] >= d[max(0, i - 6) : i + 1].min() + 6:
            # volta até onde a subida começou
            j = i
            while j > 0 and i - j < 8 and d[j - 1] < d[j]:
                j -= 1
            r.append(j * n)
            i += int(sep * 200)
        else:
            i += 1
    return r


def borda(x, ini=0.003, fim=0.05):
    x = x.copy()
    a = min(len(x) // 4, int(ini * SR))
    b = min(len(x) // 2, int(fim * SR))
    if a:
        x[:a] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a)
    if b:
        x[-b:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(b) / b)
    return x


def acerta(x, alvo=-20.0, teto=-3.0):
    """leva ao nível `alvo` e arredonda (sem estalar) o pico que passar do teto"""
    g = 10 ** (alvo / 20) / max(1e-6, nivel(x))
    y = x * g
    t = 10 ** (teto / 20)
    j = t * 0.6
    a = np.abs(y)
    m = a > j
    y[m] = np.sign(y[m]) * (j + (t - j) * np.tanh((a[m] - j) / (t - j)))
    return y


def aparta(x, dur):
    """corta a cauda muda"""
    n = SR // 100
    k = len(x) // n
    if k < 4:
        return x
    e = np.sqrt((x[: k * n].reshape(k, n) ** 2).mean(axis=1))
    lim = e.max() * 10 ** (-38 / 20)
    u = np.nonzero(e > lim)[0]
    return x[: min(len(x), (u[-1] + 3) * n)] if len(u) else x


def ataque(x, ate):
    """apara o começo para a parte forte chegar em no máximo `ate` s (som sem atraso no toque)"""
    n = SR // 200
    k = len(x) // n
    e = np.sqrt((x[: k * n].reshape(k, n) ** 2).mean(axis=1))
    p = int(np.nonzero(e > e.max() * 0.7)[0][0]) * n
    return x[max(0, p - int(ate * SR)) :]


class Mesa:
    """o que as receitas usam"""

    def __init__(self, pasta):
        self.pasta = pasta
        self.usados = set()
        self._c = {}

    def som(self, i, alta=60, baixa=11000, limpar=0.0, vel=1.0):
        self.usados.add(int(i))
        ch = (i, alta, baixa, limpar, vel)
        if ch not in self._c:
            x = filtra(ler(self.pasta, i), alta, baixa)
            if limpar:
                x = limpa(x, limpar)
            if vel != 1.0:
                x = muda_taxa(x, int(SR * vel), SR)
            self._c[ch] = x
        return self._c[ch]

    def batidas(self, i, n, dur=0.35, sep=0.2, ini=0.0, fim=0.0, pula=(), antes=0.008, pico=0.06, **k):
        """as `n` batidas mais limpas de uma gravação, da mais leve para a mais forte"""
        x = self.som(i, **k)
        t = [p for p in toques(x, sep) if p >= ini * SR and (not fim or p < fim * SR)]
        c = []
        for a, p in enumerate(t):
            if a in pula:
                continue
            prox = t[a + 1] - int(0.02 * SR) if a + 1 < len(t) else len(x)
            q = ataque(x[max(0, p - int(antes * SR)) : min(prox, p + int(dur * SR))], pico)
            if len(q) < 0.06 * SR:
                continue
            c.append((nivel(q), len(q), q))
        if not c:
            raise SystemExit(f'{i}: nenhuma batida')
        med = np.median([v[0] for v in c])
        # fica com as de volume mais perto do comum e que têm espaço para soar até o fim
        c.sort(key=lambda v: abs(db(v[0]) - db(med)) - 14 * min(1, v[1] / (dur * SR)))
        c = sorted(c[:n], key=lambda v: v[0])
        return [borda(aparta(v[2], dur)) for v in c]

    def corte(self, i, ini, dur, fim=0.05, entra=0.003, pico=0.0, **k):
        x = self.som(i, **k)[int(ini * SR) :]
        if pico:
            x = ataque(x, pico)
        return borda(aparta(x[: int(dur * SR)], dur), entra, fim)

    def soma(self, *partes):
        """camadas: (amostra, dB, atraso em s)"""
        n = max(len(p[0]) + int((p[2] if len(p) > 2 else 0) * SR) for p in partes)
        y = np.zeros(n)
        for p in partes:
            o = int((p[2] if len(p) > 2 else 0) * SR)
            y[o : o + len(p[0])] += p[0] / max(1e-6, nivel(p[0])) * 0.1 * 10 ** (p[1] / 20)
        return y

    def laco(self, i, ini, dur, cruza=1.0, **k):
        """trecho para tocar em volta: vai com `cruza` s a mais, que o app funde com o começo"""
        x = self.som(i, **k)[int(ini * SR) : int((ini + dur + cruza) * SR)]
        if len(x) < (dur + cruza) * SR * 0.98:
            raise SystemExit(f'{i}: laço passa do fim')
        return x


def main():
    pasta = os.path.abspath(sys.argv[1])
    sp = importlib.util.spec_from_file_location('receitas', os.path.join(AQUI, 'receitas.py'))
    rec = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(rec)
    arq = os.path.join(SAIDA, 'indice.json')
    indice = json.load(open(arq)) if os.path.exists(arq) else {}
    for nome in sys.argv[2:] or list(rec.BANCOS):
        cfg = rec.BANCOS[nome]
        m = Mesa(pasta)
        grupos = cfg['sons'](m)
        fila = [np.zeros(int(VAO * SR))]
        pos = len(fila[0])
        ind = {}
        for g, itens in grupos.items():
            laco = 0.0
            if isinstance(itens, tuple):
                itens, laco = itens
            ind[g] = {'t': []}
            if laco:
                ind[g]['cruza'] = laco
            for x in itens:
                y = acerta(x, -26.0 if laco else -20.0)
                if laco:
                    y = borda(y, 0.004, 0.004)
                ind[g]['t'].append([round(pos / SR, 4), round(len(y) / SR, 4)])
                fila += [y, np.zeros(int(VAO * SR))]
                pos += len(fila[-2]) + len(fila[-1])
        y = np.concatenate(fila)
        with tempfile.TemporaryDirectory() as d:
            w = wave.open(os.path.join(d, 'b.wav'), 'wb')
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
            w.close()
            alvo = os.path.join(SAIDA, f'{nome}.mp3')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(d, 'b.wav'), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', cfg.get('taxa', '64k'), '-ac', '1', alvo], check=True)
        # onde o 1º som aparece no mp3 pronto (limiar de -50 dB): o app compara e desconta o atraso do decodificador
        pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', alvo, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], check=True, capture_output=True).stdout, '<f4')
        indice[nome] = {'marca': round(int(np.nonzero(np.abs(pcm) > 0.00316)[0][0]) / SR, 5), 'sons': ind}
        print(f"{nome}: {len(ind)} sons, {sum(len(v['t']) for v in ind.values())} amostras, {len(y)/SR:.1f} s, {os.path.getsize(alvo)//1024} kB, originais: {' '.join(map(str, sorted(m.usados)))}")
    with open(arq, 'w') as f:
        f.write('{\n' + ',\n'.join(f'{json.dumps(b)}: {{"marca": {gs["marca"]}, "sons": {{\n' + ',\n'.join(f'  {json.dumps(g)}: {json.dumps(v, separators=(",", ":"))}' for g, v in gs['sons'].items()) + '\n}}' for b, gs in indice.items()) + '\n}\n')


if __name__ == '__main__':
    main()
