// All sounds are samples. Audio events never advance the simulation or consume its RNG.
(function (g) {
  'use strict';
  const {effects, lines, voices, version} = g.OUFieldCues;
  const isRejection = key => key === 'cannotBuild' || key === 'cantOrder';
  const isStart = key => key === 'building' || key === 'training';
  const levels = {effects:.60, control:.85, units:.80};
  const buses = {}, buffers = {}, allowedAt = new Map(), seen = new WeakSet();
  const cycles = new WeakSet();
  const queue = [], spatial = [], takes = new Map(), welds = new Map(), active = new Set();
  let context, speaker, speakerKey, reply, engine, paused = false, ended = false, low = false;
  let nextMotion = 0, nextStep = 0, right = false, nextSpeech = 0, nextDeath = 0, pendingClick;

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
      const r = await g.fetch('./asset/audio/' + group + '.mp3?v=' + version);
      if (!r.ok) throw Error('HTTP ' + r.status);
      buffers[group] = await context.decodeAudioData(await r.arrayBuffer());
      if (group === 'control') speakNext();
      if (group === 'effects' && pendingClick) {
        play(pendingClick);
        pendingClick = null;
      }
    } catch (error) { console.warn('[audio]', group, error); }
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
        load('longbow');
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch (err) { console.warn('[audio] unavailable', err); }
  }

  function source(group, cue, gain, onend, loop = false, bank = group) {
    const node = context.createBufferSource(), volume = context.createGain();
    node.buffer = buffers[bank];
    // start() takes the full excerpt length in source seconds even at 3×.
    if (group === 'effects' && cue[4] != null) node.playbackRate.value = cue[4];
    volume.gain.value = gain;
    volume.connect(buses[group]);
    node.connect(volume);
    active.add(node);
    node.onended = () => {
      active.delete(node);
      if (onend) onend(node);
    };
    node.fadeOut = () => {
      const t = context.currentTime;
      volume.gain.setTargetAtTime(0, t, .008);
      node.stop(t + .04);
    };
    if (loop) {
      node.loop = true;
      node.loopStart = cue[0] + .018;
      node.loopEnd = cue[0] + cue[1] - .035;
      node.start(0, node.loopStart);
    } else node.start(0, cue[0], cue[1]);
    return node;
  }

  // Leave headroom for impacts and structural events in a dense firefight.
  const priority = new Set(['tank','ifv','turret','shellHit','missileHit','place','lock','deploy','sale','vehicleSale']);
  const capacity = key => key === 'structure' || key === 'collapse' ? 24 : priority.has(key) ? 21 : 18;
  function play(key) {
    const ui = key === 'click' || key === 'confirm' || key === 'cancel';
    if (!context || (paused && !ui) || ended || !levels.effects) return;
    if (!buffers.effects) { if (ui) pendingClick = key; return; }
    const cue = effects[key];
    if (!cue || (!ui && active.size >= capacity(key)) || context.currentTime < allowedAt.get(key)) return;
    allowedAt.set(key, context.currentTime + cue[2]);
    return source('effects', cue, cue[3]);
  }

  // A single recording includes the motor and the final latch. If the
  // structure is sold or destroyed midway, stop only its own recording.
  const assembly = new WeakMap();
  function assemble(b) {
    if (!b || assembly.has(b)) return;
    clearRejection();
    const node = play('place');
    if (!node) return;
    assembly.set(b, node);
    const release = node.onended;
    node.onended = () => {
      if (assembly.get(b) === node) assembly.delete(b);
      release();
    };
  }

  function stopAssembly(b) {
    assembly.get(b)?.fadeOut();
    assembly.delete(b);
  }

  // One radio channel. Let an acknowledgement finish, then leave a breath.
  // Queued alerts outrank routine status. Only mission end can cut a line.
  function clearRejection(key) {
    const i = queue.findIndex(q => key ? q.key === key : isRejection(q.key));
    if (i >= 0) queue.splice(i, 1);
  }
  // Several producers can share "Building". Withdrawing one request
  // must not silence another producer or an unrelated "Training".
  function clearStart(lane) {
    const i = queue.findIndex(q => q.lanes?.has(lane));
    if (i < 0) return;
    const lanes = queue[i].lanes;
    lanes.delete(lane);
    if (!lanes.size) queue.splice(i, 1);
  }
  function speaking() {
    return speaker || reply || context.currentTime < nextSpeech;
  }
  function speechEnded(node) {
    if (speaker === node) {
      speaker = null;
      nextSpeech = context.currentTime + .5;
    } else if (reply === node) {
      reply = null;
      nextSpeech = context.currentTime + .38;
    }
  }
  function speakNext() {
    if (!queue.length || paused || speaking() || !buffers.control || !levels.control) return;
    const now = context.currentTime;
    while (queue.length) {
      const {key, expires} = queue.shift();
      if (expires < now) continue;
      speakerKey = key;
      allowedAt.set('voice.' + key, now + lines[key][2]);
      speaker = source('control', lines[key], .88, speechEnded);
      break;
    }
  }

  function say(key, lane) {
    const line = lines[key];
    if (!context || paused || ended || !line) return;
    const priority = line[3], t = context.currentTime;
    if (priority === 4) {
      ended = true;
      stopScene();
    }
    // Only one pending refusal. Never announce a busy queue after completion.
    const rejected = isRejection(key);
    if (key === 'cancel' || key === 'hold') clearRejection();
    if (key === 'complete') clearRejection('cantOrder');
    if (lane && (key === 'hold' || key === 'cancel' || key === 'funds')) clearStart(lane);
    if (!levels.control || t < allowedAt.get('voice.' + key)) return;
    if (rejected) clearRejection();
    // Keep one pending acknowledgement per distinct start. A click during
    // another report (or its trailing gap) must not lose the order.
    const start = isStart(key);
    if (start && speakerKey === key && (speaker || t < nextSpeech)) return;
    if (priority < 2 && (speaking() || queue.length)) return;
    const waiting = queue.find(q => q.key === key);
    if (waiting) {
      if (start) waiting.lanes.add(lane);
      waiting.expires = t + 6;
      return;
    }
    // An accepted click precedes a queued tech unlock, while urgent
    // warnings still take precedence. Preserve FIFO for equal ranks.
    const rank = key === 'options' ? 0 : priority;
    queue.push({key, rank, lanes:start ? new Set([lane]) : null,
      expires:t + (rejected ? 2.3 : priority > 1 ? 6 : 2.5)});
    queue.sort((a,b) => b.rank - a.rank);
    if (queue.length > 4) queue.pop();
    speakNext();
  }

  // Ignore repeated orders without advancing the take. Field cries stay spatial.
  function radio(kind, intent) {
    const bank = kind==='launcher' ? 'longbow' : 'units';
    if (!context || paused || ended || !buffers[bank] || !levels.units) return;
    const options = voices[kind]?.[intent];
    if (!options) return;
    const t = context.currentTime, dying = intent === 'death';
    const id = kind + '.' + intent;
    if (dying) {
      if (t < nextDeath) return;
      nextDeath = t + .4;
    } else {
      speakNext();
      if (speaking() || t < allowedAt.get(id)) return;
      allowedAt.set(id, t + 1.8);
    }
    const index = takes.get(id) || 0;
    takes.set(id, (index + 1) % options.length);
    if (dying) source('units', options[index], .55);
    else {
      speakerKey = null;
      reply = source('units', options[index], .86, speechEnded, false, bank);
    }
  }

  function stopScene() {
    queue.length = spatial.length = 0;
    welds.clear();
    nextSpeech = nextDeath = 0;
    speaker = speakerKey = reply = engine = pendingClick = null;
    for (const node of active) node.fadeOut();
  }

  function pause(flag) {
    paused = !!flag;
    // Keep the menu bus responsive. Discard battlefield audio while time is stopped.
    if (paused && context) stopScene();
    if (context) play('click');
  }

  function power(deficit) {
    if (deficit && !low) say('power');
    low = deficit;
  }

  function at(key, obj, tile) {
    if (!context || ended || paused || obj.inTransport || obj.hidden) return false;
    // Snapshot positions before the source is removed. Avoid retaining game entities.
    if (spatial.length >= (tile ? 96 : 64)) return false;
    spatial.push({key, x:obj.x, y:obj.y, kind:obj.kind, structure:!!tile,
      tile, tw:obj.tw, th:obj.th});
    return true;
  }

  // The same pose persists across many ticks. Consume its mechanical cue once.
  function cycle(u) {
    if (!u.firePose || cycles.has(u.firePose)) return;
    cycles.add(u.firePose);
    at('cycle',u);
  }

  // One entry per actual source. The depot refreshes on paid healing ticks only.
  // An IFV emits one short, non-looping take per discrete transfer of HP.
  function weld(owner, target) {
    if (!context || paused || ended || !levels.effects || !buffers.effects) return;
    const prev = welds.get(owner);
    if (prev?.target === target) return;
    if (prev?.node) prev.node.fadeOut();
    welds.set(owner, {target, node:null, played:false, retry:0});
  }

  function observe(flashes, explosions, project, visible, inView, units, player) {
    if (!context || paused || ended) return;
    speakNext();
    const now = context.currentTime;
    function onScreen(e) {
      function audible(x,y) {
        if (!visible(x,y)) return false;
        const p = project(x,y);
        return inView(p.x,p.y,0);
      }
      return e.structure && e.tile ? g.OUStructureFX.visibleAt(e, audible) : audible(e.x,e.y);
    }
    function emit(e, key) {
      if (e.delay > 0 || seen.has(e)) return;
      seen.add(e);
      if (!e.silent && effects[key] && onScreen(e)) play(key);
    }
    for (const f of flashes) emit(f, f.sound || f.fx);
    for (const e of explosions) emit(e, e.structure ? 'structure' : 'vehicle');
    for (const ev of spatial) {
      if (!onScreen(ev)) continue;
      if (ev.key === 'death') { radio(ev.kind,'death'); play('fall'); }
      else play(ev.key);
    }
    spatial.length = 0;
    for (const [owner, w] of welds) {
      const u = w.target, bay = owner.kind === 'repair';
      const working = bay
        ? owner.bay?.uid === u.id && owner.bay.phase === 'work' && owner.bay.active
        : owner.passKind === 'engineer' && owner.repairTarget === u.id && owner.order?.type === 'idle'
          && (owner.x-u.x)**2 + (owner.y-u.y)**2 <= 260**2;
      if (!working || !owner.alive || !u.alive || !levels.effects || !onScreen(u)) {
        if (w.node) w.node.fadeOut();
        welds.delete(owner);
        continue;
      }
      if (now < w.retry) continue;
      if (!bay && w.played) { welds.delete(owner); continue; }
      const key = bay ? 'weldBay' : 'weldIFV';
      w.node = play(key);
      w.played = true;
      w.retry = now + effects[key][1] + (bay ? .15 : 0);
    }

    // Sample only two collective movement sounds, at most 10 times per second.
    if (!units || now < nextMotion || !buffers.effects) return;
    nextMotion = now + .1;
    let foot = false, motor = false;
    if (levels.effects) for (const u of units) {
      if (!u.alive || u.hidden || u.inTransport || u._serviceDepot != null ||
          (u.cloaked && u.team !== player) || (u.vx||0)**2 + (u.vy||0)**2 < 25) continue;
      const order = u.order?.type;
      if (order === 'move' ? !u.order.manual : order !== 'attackmove' && order !== 'attack') continue;
      if (u.repairTarget != null || !onScreen(u)) continue;
      if (voices[u.kind]?.death) foot = true;
      else if (voices[u.kind]) motor = true;
      if (foot && motor) break;
    }
    if (foot && now >= nextStep) {
      play(right ? 'stepB' : 'stepA');
      right = !right;
      nextStep = now + .24;
    }
    if (!motor && engine) { engine.fadeOut(); engine = null; }
    if (motor && !engine) engine = source('effects', effects.engine, effects.engine[3], null, true);
  }

  configure('effects', 'pmEffects');
  configure('control', 'pmControl');
  configure('units', 'pmUnits');
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button,.tabbtn,.chip');
    if (!b || b.disabled) return;
    start();
    play(b.matches('.tabbtn,.chip') ? 'click' : 'confirm');
  }, true);
  document.addEventListener('change', e => {
    if (!e.target.matches?.('input,select')) return;
    start();
    play('click');
  });
  g.OUFieldAudio = {start, pause, say, play, power, observe, radio, at, weld, cycle, assemble, stopAssembly, clearRejection};
})(window);
