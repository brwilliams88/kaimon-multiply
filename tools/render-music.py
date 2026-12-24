#!/usr/bin/env python3
"""Renders the game's music to sound files, and measures it.

    python3 tools/render-music.py OUT_DIR

The browser's own synth plays each tune offline (renderMusic in js/core/music.js).
Prints every tune's loudness, peak and longest quiet spot, and fails on clipping,
silence, or a land tune that isn't as loud as the menu tune. Then writes five
previews (m4a) to OUT_DIR. Needs Playwright and ffmpeg. The files are for listening
only and never go in the game.
"""
import base64, functools, http.server, os, re, struct, subprocess, sys, tempfile, threading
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

def measure(raw):
    v = struct.unpack('<%df' % (len(raw) // 4), raw)
    win = 4410  # a tenth of a second
    rms = [(sum(x * x for x in v[i:i + win]) / win) ** .5 for i in range(0, len(v) - win, win)]
    quiet = run = 0
    for r in rms[:-3]:
        run = run + 1 if r < 0.002 else 0
        quiet = max(quiet, run)
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-'], input=raw, capture_output=True)
    lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())[-1])
    return {'lufs': lufs, 'peak': max(abs(x) for x in v), 'quiet': quiet / 10, 'rms': rms}

def main(out):
    os.makedirs(out, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8808), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bad = []
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        page = br.new_page()
        page.route('**/blank.html', lambda r: r.fulfill(content_type='text/html', body='<!doctype html>'))
        page.goto('http://127.0.0.1:8808/blank.html')
        def render(track, secs, opts=None, sfx=None):
            return base64.b64decode(page.evaluate(JS, [[track, secs, opts or {}], sfx]))
        loud = {}
        for t in ['menu', 'party', 'duet', 'battle', 'boss', 'harbor', 'boss2', 'mystery']:
            m = measure(render(t, 70 if t == 'harbor' else 42))
            loud[t] = m['lufs']
            print(f"{t:8} {m['lufs']:6.1f} LUFS  peak {m['peak']:.2f}  longest quiet {m['quiet']:.1f} s")
            if m['peak'] > 0.98: bad.append(f'{t} clips')
            if m['quiet'] > 0.6: bad.append(f'{t} goes silent')
        if abs(loud['harbor'] - loud['menu']) > 1: bad.append('harbor is not as loud as menu')
        if abs(loud['boss2'] - loud['boss']) > 2: bad.append('boss2 is not as loud as boss')
        print('previews:')
        for name, args in {
            '1-multara-theme': ('menu', 30),
            '2-dividia-theme': ('harbor', 45),
            '3-ferry-crossing': ('menu', 15, {'then': 'harbor', 'at': 5.9, 'fade': 1.4}, 5.7),
            '4-papa-gym-2': ('boss2', 30),
            '5-mystery-island': ('mystery', 30),
        }.items():
            raw, secs = render(*args), args[1]
            # The game keeps its music low, under the sounds. A file to listen to is turned up.
            g = 10 ** ((-20 - measure(raw)['lufs']) / 20)
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', '-', '-af',
                                  f'volume={g},alimiter=limit=0.8:level=false', '-f', 'f32le', '-'], input=raw, capture_output=True, check=True).stdout
            m = measure(raw)
            f = os.path.join(out, name + '.m4a')
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '44100', '-ac', '1', '-i', '-',
                            '-af', f'afade=t=out:st={secs - 1.5}:d=1.5', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', f], input=raw, check=True)
            print(f"{name:18} {m['lufs']:6.1f} LUFS  peak {m['peak']:.2f}  longest quiet {m['quiet']:.1f} s")
            if m['peak'] > 0.98 or m['quiet'] > 0.6: bad.append(name + ' clips or goes silent')
            if name.startswith('3'): print('   level each half second, 4 s to 9 s:', ' '.join(f'{sum(m["rms"][i:i+5])/5:.3f}' for i in range(40, 90, 5)))
        br.close()
    srv.shutdown()
    print('\n'.join(bad) if bad else 'No clipping, no silence, and the loudness matches.')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
