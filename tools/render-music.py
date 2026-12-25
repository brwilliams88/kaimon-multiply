#!/usr/bin/env python3
"""Renders the game's music to sound files, and measures it.

    python3 tools/render-music.py OUT_DIR             every tune and every place's flavor, and the samples
    python3 tools/render-music.py OUT_DIR --measure   the numbers only
    python3 tools/render-music.py OUT_DIR --samples   the sound files only

The browser's own synth plays each tune offline (renderMusic in js/core/music.js).
Prints every tune's loudness, peak and longest quiet spot, and fails on clipping,
silence, a land tune that isn't as loud as the menu tune, a gym theme that isn't as loud
as the other, or practice music that isn't well below both a battle and Home. Then writes
the samples (m4a) to OUT_DIR, with one tour through them. Needs Playwright, numpy and
ffmpeg. The files are for listening only and never go in the game.
"""
import base64, functools, http.server, os, re, subprocess, sys, threading
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = """async ([list, sfxAt]) => {
  const M = await import('/js/core/music.js'), S = await import('/js/core/sound.js');
  const buf = await M.renderMusic(...list), d = buf.getChannelData(0);
  if (sfxAt !== null) { // the ferry's bell and toot, over the music
    const s = S.renderSamples('ferry'), k = 32000 / buf.sampleRate;
    for (let i = 0; i < s.length / k; i++) { const at = Math.round(sfxAt * buf.sampleRate) + i; if (at < d.length) d[at] += (s[Math.floor(i * k)] || 0) / 32767; }
  }
  const b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  let out = '';
  for (let i = 0; i < b.length; i += 32768) out += String.fromCharCode(...b.subarray(i, i + 32768));
  return btoa(out);
}"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

RATE = 44100
TYPES = ['leaf', 'water', 'fire', 'wind', 'spark', 'stone', 'frost', 'metal', 'shadow', 'cosmic']
UNDER_BATTLE, UNDER_HOME = 8, 3 # practice music sits at least this far below (LU)

def measure(raw):
    v = np.frombuffer(raw, '<f4').astype(float)
    win = RATE // 10 # a tenth of a second
    rms = np.sqrt((v[:len(v) // win * win].reshape(-1, win) ** 2).mean(1))
    quiet = run = 0
    for r in rms[:-3]:
        run = run + 1 if r < 0.0008 else 0
        quiet = max(quiet, run)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], input=raw, capture_output=True)
    lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])
    return {'lufs': lufs, 'peak': float(abs(v).max()), 'quiet': quiet / 10, 'rms': rms, 'click': clicks(v)}

# The biggest lone spike: one sample that jumps away from both of its neighbors, with nothing
# like it close by. That is a click. In a drum's noise every sample has others like it.
def clicks(v):
    d = np.zeros(len(v)); d[1:-1] = abs(v[1:-1] - (v[:-2] + v[2:]) / 2)
    worst = 0.0
    for i in np.argsort(-d)[:400]:
        near = np.concatenate([d[max(0, i - 24):max(0, i - 2)], d[i + 3:i + 25]])
        if len(near) and d[i] > 6 * near.max(): worst = max(worst, float(d[i]))
    return worst

# What the game keeps low, a file to listen to turns up: each sample to the same loudness, so it
# is easy to hear. The tour turns everything up by the same amount, so practice is as much
# softer than a gym there as it is in the game. limit: never clip.
def save(raw, path, gain, secs, fade=1.5):
    r = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af',
                        f'volume={gain}dB,alimiter=limit=0.8:level=false,afade=t=out:st={secs - fade}:d={fade}', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', path], input=raw, capture_output=True)
    if r.returncode: sys.exit(r.stderr.decode())

# The samples: name, track, options, seconds. tour: how long it plays in the tour (0: not in it).
SAMPLES = [
    ('Multara practice, plain', 'trail', {}, 36, 12), ('Multara 2s practice, Tidepool Bay', 'trail', {'type': 'water'}, 36, 11),
    ('Multara 5s practice, Thunder Plains', 'trail', {'type': 'spark'}, 36, 10), ('Multara 9s practice, Moonlit Woods', 'trail', {'type': 'shadow'}, 36, 11),
    ('Multara 10s practice, Starfall Summit', 'trail', {'type': 'cosmic'}, 36, 0),
    ('Multara gym battle, plain', 'battle', {}, 32, 9), ('Multara 3s gym battle, Ember Canyon', 'battle', {'type': 'fire'}, 32, 0),
    ('Dividia practice, plain', 'lagoon', {}, 36, 13), ('Dividia 7s practice, Rainbow Falls', 'lagoon', {'type': 'frost'}, 38, 13),
    ('Dividia 8s practice, Octo Docks', 'lagoon', {'type': 'metal'}, 36, 11), ('Dividia 4s practice, Foursquare Quarry', 'lagoon', {'type': 'stone'}, 36, 11),
    ('Dividia 5s practice, Highfive Volcano', 'lagoon', {'type': 'fire'}, 36, 0),
    ('Dividia gym battle, plain', 'battle2', {}, 36, 17), ('Dividia 7s gym battle, Rainbow Falls', 'battle2', {'type': 'frost'}, 36, 0),
    ('Wild battle in Dividia 7s practice', 'lagoon', {'type': 'frost', 'hot': True}, 30, 0), ('Lightning Round, Multara', 'trail', {'type': 'rush'}, 30, 0),
]
AS_LOUD_AS, TOUR_UP, BLEND = -20, 11, 1.2 # LUFS, dB, seconds

def samples(render, out, bad):
    print('samples:')
    parts, at, marks = [], 0.0, []
    for name, track, opts, secs, tour in SAMPLES:
        raw = render(track, secs, opts)
        m = measure(raw)
        if m['quiet'] > 0.6: bad.append(name + ' goes silent')
        save(raw, os.path.join(out, name + '.m4a'), AS_LOUD_AS - m['lufs'], secs)
        print(f"  {name}.m4a  {secs} s  {m['lufs']:.1f} LUFS in the game")
        if tour: parts.append((name, np.frombuffer(raw, '<f4')[:int((tour + BLEND) * RATE)].astype(float))); marks.append((at, name)); at += tour
    mix = np.zeros(int((at + BLEND) * RATE) + 1)
    n = int(BLEND * RATE); fade = np.sqrt(np.linspace(0, 1, n))
    for (t, _), (_, v) in zip(marks, parts):
        v = v.copy(); v[:n] *= fade; v[-n:] *= fade[::-1]
        i = int(t * RATE); mix[i:i + len(v)] += v
    save(mix.astype('<f4').tobytes(), os.path.join(out, 'Music tour.m4a'), TOUR_UP, len(mix) / RATE)
    print(f'  Music tour.m4a  {len(mix) / RATE:.0f} s')
    for t, name in marks: print(f'    {int(t) // 60}:{int(t) % 60:02}  {name}')

def main(out, measure_only=False, samples_only=False):
    os.makedirs(out, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    home = f'http://127.0.0.1:{srv.server_address[1]}/'
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bad, loud = [], {}
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_page()
        page.set_default_timeout(0)
        # Only this machine: nothing else is ever asked for.
        page.route('**/*', lambda r: r.fulfill(content_type='text/html', body='<!doctype html>') if r.request.url.endswith('/blank.html') else r.continue_() if r.request.url.startswith(home) else r.abort())
        page.goto(home + 'blank.html')
        def render(track, secs, opts=None, sfx=None):
            return base64.b64decode(page.evaluate(JS, [[track, secs, opts or {}], sfx]))
        def check(id, track, secs, opts=None):
            m = measure(render(track, secs, opts))
            loud[id] = m['lufs']
            print(f"{id:20} {m['lufs']:6.1f} LUFS  peak {m['peak']:.2f}  longest quiet {m['quiet']:.1f} s", flush=True)
            if m['peak'] > 0.98: bad.append(f'{id} clips')
            if m['quiet'] > 0.6: bad.append(f'{id} goes silent')
            if m['click'] > 0.04: bad.append(f"{id} clicks ({m['click']:.2f})")
        if not samples_only:
            for t in ['menu', 'party', 'duet', 'battle', 'boss', 'harbor', 'boss2', 'mystery', 'trail', 'lagoon', 'battle2']:
                check(t, t, 90 if t == 'trail' else 76 if t == 'lagoon' else 70 if t == 'harbor' else 42)
            check('isle cards', 'mystery', 42, {'level': 0.55})
            for track in ['trail', 'lagoon']:
                for t in TYPES: check(f'{track}, {t}', track, 40, {'type': t})
                check(f'{track}, rush', track, 30, {'type': 'rush'})
                check(f'{track}, wild', track, 30, {'hot': True})
            for track in ['battle', 'battle2']:
                for t in TYPES: check(f'{track}, {t}', track, 26, {'type': t})
            check('battle2, pinch', 'battle2', 24, {'pinch': True})
            near = lambda a, b, by: abs(loud[a] - loud[b]) > by and bad.append(f'{a} is not as loud as {b}')
            near('harbor', 'menu', 1); near('boss2', 'boss', 2); near('battle2', 'battle', 1)
            gyms = min(loud[k] for k in loud if k.startswith('battle'))
            for k in loud:
                track, _, t = k.partition(', ')
                if track in ('battle', 'battle2') and t and t != 'pinch': near(k, track, 1.5)
                if track in ('trail', 'lagoon', 'isle cards'):
                    if t in TYPES: near(k, track, 1.5)
                    if t not in ('wild', 'rush') and loud[k] > gyms - UNDER_BATTLE: bad.append(f'{k} is too loud next to a battle')
                    if loud[k] > loud['menu'] - UNDER_HOME: bad.append(f'{k} is too loud next to Home')
            # From a round of cards to Home and back: the crossfade never jumps or drops out.
            for a, b in [('trail', 'menu'), ('lagoon', 'harbor'), ('trail', 'battle')]:
                check(f'{a} into {b}', a, 12, {'then': b, 'at': 5})
        if not measure_only: samples(render, out, bad)
        br.close()
    srv.shutdown()
    print('\n'.join(bad) if bad else 'No clipping, no clicks, no silence, and the loudness matches.')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1: sys.exit(__doc__)
    main(args[0], '--measure' in sys.argv, '--samples' in sys.argv)
