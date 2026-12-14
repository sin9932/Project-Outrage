// Both banks are decoded once, after the match start gesture. All times in seconds.
// Cue points include 32 ms of pre-roll to tolerate codec priming differences.
(function (g) {
  'use strict';
  // Offset, duration, minimum gap, gain. Keep room for the score and voice.
  const effects = {
    click:    [.068, .0796, .05, .31],
    confirm:  [.2996, .607, .13, .29],
    place:    [1.0586, .1824, .11, .48],
    infantry: [1.393, 1.793, .065, .58],
    sniper:   [3.338, 2.843, .18, .82],
    tank:     [6.333, .968, .12, .69],
    ifv:      [7.453, .7793, .12, .51],
    vehicle:  [8.3844, 1.7187, .14, .75],
    structure:[10.2551, 2.174, .28, .90]
  };
  // Offset, duration, repeat interval, priority.
  const lines = {
    online:   [.068, 1.1113, 10, 1],
    building: [1.3313, .7445, 2, 0],
    training: [2.2277, .7781, 3, 0],
    complete: [3.1579, 1.6155, 1.7, 2],
    ready:    [4.9253, .8441, 3, 1],
    base:     [5.9214, 1.8755, 12, 3],
    miner:    [7.9489, 1.556, 12, 3],
    lost:     [9.6568, 1.1266, 7, 1],
    power:    [10.9355, .9665, 9, 2],
    funds:    [12.054, 1.5685, 9, 2],
    sold:     [13.7745, 1.482, 2, 1],
    win:      [15.4084, 1.3043, 30, 4],
    lose:     [16.8647, 1.0145, 30, 4]
  };
  const levels = {effects:.60, control:.85};
  const buses = {}, buffers = {}, allowedAt = new Map(), seen = new WeakSet();
  const queue = [];
  let context, speaker, paused = false, ended = false, low = false, simultaneous = 0;

  function configure(group, id) {
    const input = document.getElementById(id);
    if (!input) return;
    const val = document.getElementById(id + 'Val');
    const key = 'ou.audio.' + group;
    function set(n) {
      if (!Number.isFinite(n)) return;
      levels[group] = Math.max(0, Math.min(n, 1));
      if (buses[group]) buses[group].gain.value = levels[group];
      if (group === 'control' && !levels.control) queue.length = 0;
      input.value = String(levels[group]);
      if (val) val.textContent = Math.round(100 * levels[group]) + '%';
    }
    let stored;
    try { stored = g.localStorage.getItem(key); } catch {}
    set(stored != null && Number.isFinite(+stored) ? +stored : levels[group]);
    input.addEventListener('input', () => {
      set(+input.value);
      try { g.localStorage.setItem(key, levels[group]); } catch {}
    });
  }

  async function load(group) {
    try {
      const r = await g.fetch('./asset/audio/' + group + '.mp3?v=1');
      if (!r.ok) throw Error('HTTP ' + r.status);
      buffers[group] = await context.decodeAudioData(await r.arrayBuffer());
      if (group === 'control') speakNext();
    } catch (error) {
      console.warn('[audio]', group, error);
    }
  }

  function start() {
    try {
      const Audio = g.AudioContext || g.webkitAudioContext;
      if (!Audio) return;
      if (!context) {
        context = new Audio();
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -9;
        limiter.ratio.value = 5;
        limiter.connect(context.destination);
        for (const group of Object.keys(levels)) {
          const gain = buses[group] = context.createGain();
          gain.gain.value = levels[group];
          gain.connect(limiter);
          load(group);
        }
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch (err) { console.warn('[audio] unavailable', err); }
  }

  function source(group, cue, gain, onend) {
    const node = context.createBufferSource();
    node.buffer = buffers[group];
    node.onended = onend;
    if (gain === 1) node.connect(buses[group]);
    else {
      const volume = context.createGain();
      volume.gain.value = gain;
      volume.connect(buses[group]);
      node.connect(volume);
    }
    node.start(0, cue[0], cue[1]);
    return node;
  }

  function play(key) {
    if (paused || ended || !buffers.effects || !levels.effects || simultaneous >= 18) return;
    const cue = effects[key];
    if (!cue || context.currentTime < allowedAt.get(key)) return;
    allowedAt.set(key, context.currentTime + cue[2]);
    simultaneous++;
    source('effects', cue, cue[3], () => simultaneous--);
  }

  function speakNext() {
    if (paused || speaker || !buffers.control || !levels.control) return;
    while (queue.length) {
      const {key, expires} = queue.shift();
      if (expires < context.currentTime) continue;
      speaker = source('control', lines[key], 1, () => {
        speaker = null;
        speakNext();
      });
      break;
    }
  }

  function say(key) {
    const line = lines[key];
    if (!context || paused || ended || !line || !levels.control) return;
    const t = context.currentTime;
    if (t < allowedAt.get(key) || queue.some(q => q.key === key)) return;
    const priority = line[3];
    if (priority === 4) {
      ended = true;
      queue.length = 0;
      if (speaker) speaker.stop();
    }
    allowedAt.set(key, t + line[2]);
    queue.push({key, priority, expires: t + (priority > 1 ? 6 : 2.5)});
    queue.sort((a,b) => b.priority - a.priority);
    if (queue.length > 3) queue.pop();
    speakNext();
  }

  function pause(flag) {
    paused = !!flag;
    if (!context) return;
    (paused ? context.suspend() : context.resume()).catch(() => {});
    if (!paused) speakNext();
  }

  function power(deficit) {
    if (deficit && !low) say('power');
    low = deficit;
  }

  function observe(flashes, explosions, project, visible, inView) {
    if (!context || paused || ended) return;
    function emit(e, key) {
      if (e.delay > 0 || seen.has(e)) return;
      // Consume events even if hidden. Moving the camera must not replay them.
      seen.add(e);
      if (!effects[key] || !visible(e.x, e.y)) return;
      const p = project(e.x, e.y);
      if (inView(p.x, p.y, 0)) play(key);
    }
    for (const f of flashes) emit(f, f.fx);
    for (const e of explosions) emit(e, e.structure ? 'structure' : 'vehicle');
  }

  configure('effects', 'pmEffects');
  configure('control', 'pmControl');
  document.getElementById('uiMain')?.addEventListener('click', e => {
    const b = e.target.closest('button,.tabbtn');
    if (b && !b.disabled) play(b.classList.contains('tabbtn') ? 'click' : 'confirm');
  });
  g.OUFieldAudio = {start, pause, say, play, power, observe};
})(window);
