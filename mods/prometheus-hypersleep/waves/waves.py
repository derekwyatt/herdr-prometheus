# Draws the hypersleep wave strips: python3 waves.py <out dir>
# Each file is one seamless 960 px stretch of trace (the two ends meet), irregular along its length.
# Three variants of each kind (a, b, c) so pods don't all show the same line; "-low" is the sleeping trace.
import math, random, sys
out = sys.argv[1]
P, H, MID = 960, 14, 7.0
g = lambda x, c, w: math.exp(-((x - c) / w) ** 2)
def wrap(x, c): return min(abs(x - c), P - abs(x - c)) * (1 if (x - c) % P < P / 2 else -1)   # signed distance round the seam
def smooth(r):
    parts = [(r.choice(range(5, 26)), r.uniform(0.4, 1.0), r.uniform(0, 6.283)) for _ in range(7)]
    return lambda x: sum(a * math.sin(2 * math.pi * k * x / P + ph) for k, a, ph in parts)
def eeg(r):
    fast = [(r.choice(range(18, 130)), r.uniform(0.3, 1.0), r.uniform(0, 6.283)) for _ in range(16)]
    env = [(r.choice(range(1, 6)), r.uniform(0.3, 0.8), r.uniform(0, 6.283)) for _ in range(3)]
    bursts = [(r.uniform(0, P), r.uniform(6, 16), r.uniform(1.2, 2.6)) for _ in range(5)]
    def f(x):
        e = 0.75 + 0.25 * sum(a * math.sin(2 * math.pi * k * x / P + ph) for k, a, ph in env)
        e += sum(amp * g(wrap(x, c), 0, w) for c, w, amp in bursts) * 0.35
        return e * sum(a * math.sin(2 * math.pi * k * x / P + ph) for k, a, ph in fast)
    return f
def pulse(r):
    beats, x = [], r.uniform(8, 40)
    while x < P - 30:
        if r.random() > 0.12:                                 # now and then a beat is missed
            beats.append((x, r.uniform(0.55, 1.0), r.random() < 0.45, r.uniform(0.6, 1.3)))
            if r.random() < 0.15: beats.append((x + r.uniform(16, 24), r.uniform(0.3, 0.6), False, 1.0))   # an early second beat
        x += r.choice([r.uniform(38, 70), r.uniform(70, 120), r.uniform(120, 190)])
    def f(x):
        y = 0.0
        for c, amp, tail, wide in beats:
            d = wrap(x, c)
            y += amp * (1.2 * g(d, -7, 2.5 * wide) + 5.7 * g(d, 0, 0.8) - 2.1 * g(d, 3.5, 1.5 * wide))
            if tail: y += amp * 0.9 * g(d, 13, 3.2)
        return y + 0.12 * math.sin(2 * math.pi * 3 * x / P)   # the baseline wanders a little
    return f
def write(name, f, reach, step, peak=False):
    xs = [i * step for i in range(int(P / step) + 1)]
    ys = [f(x % P) for x in xs]
    # Scale by the usual swing, not the rarest peak, so the trace keeps its height; peaks may clip.
    mags = sorted(abs(y) for y in ys)
    top = (mags[-1] if peak else mags[int(len(mags) * 0.9)]) or 1
    pts = " ".join(f"{x:.1f},{max(0.6, min(H - 0.6, MID - y / top * reach)):.2f}" for x, y in zip(xs, ys))
    open(f"{out}/{name}.svg", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {P} {H}" width="{P}" height="{H}">'
        f'<polyline points="{pts}" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linejoin="round"/></svg>')
for kind, make, reach, low in [("smooth", smooth, 4.2, 1.1), ("eeg", eeg, 4.6, 1.3), ("pulse", pulse, 5.8, 1.6)]:
    for v in "abc":
        write(f"{kind}-{v}", make(random.Random(f"{kind}-{v}")), reach, 0.5, kind == "pulse")
        write(f"{kind}-low-{v}", make(random.Random(f"{kind}-low-{v}")), low, 0.5, kind == "pulse")
