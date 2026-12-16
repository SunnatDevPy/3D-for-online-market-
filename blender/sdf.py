"""Building blocks for smooth distance fields, used by carcass.py and people.py."""
import numpy as np


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def cone(p, a, b, ra, rb, flat=(1, 1, 1)):
    """Rounded cone from a to b; flat squeezes it along x / y / z."""
    s = 1 / np.array(flat, float)
    q, a, b = p * s, np.array(a) * s, np.array(b) * s
    ab = b - a
    t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1)
    return (np.linalg.norm(q - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)) * min(flat)


def egg(p, c, r):
    r = np.array(r, float)
    k = np.linalg.norm((p - np.array(c)) / r, axis=-1)
    return (k - 1) * r.min()


def noise3(p, freq, seed, octaves=3):
    """Cheap smooth noise from a few random waves, about -1..1."""
    rng = np.random.default_rng(seed)
    out, amp, tot = 0, 1.0, 0
    for _ in range(octaves):
        for _ in range(5):
            d = rng.normal(size=3)
            d *= freq / np.linalg.norm(d)
            out = out + amp * np.sin(p @ d + rng.uniform(0, 6.28) + 1.3 * np.sin(p @ d[[1, 2, 0]] * .7 + rng.uniform(0, 6.28)))
        tot += amp * 1.6
        freq, amp = freq * 2.1, amp * .55
    return out / tot
