// Short excerpts from the card recordings, with a synthesized leather snap.
(() => {
  let ac, master, loading, muted = false;
  const buffers = {};
  // Keep the snap at 110 ms, in step with FX.draw. The softer paper version
  // is a fallback for browsers without AAC decoding.
  function noise(whip, level = 0) {
    const rate = ac.sampleRate, b = ac.createBuffer(1, Math.ceil(rate * .46), rate);
    const data = b.getChannelData(0);
    let air = 0, body = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate, d = t - (whip ? .11 : .024);
      const n = Math.random() * 2 - 1;
      air += (.04 + .28 * Math.min(1, t / .11)) * (n - air);
      body += .035 * (air - body);
      const rush = (air - body) * Math.exp(-Math.abs(d) * 32);
      const crack = d < 0 ? 0 : (n - air) * Math.exp(-d * 125);
      const thud = d < 0 ? 0 : Math.sin(d * (1150 - level * 100) + 3 * (1 - Math.exp(-80 * d))) * Math.exp(-55 * d);
      const tail = d < 0 ? 0 : body * Math.exp(-13 * d);
      data[i] = whip ? .27 * rush + .36 * crack + .20 * thud + .54 * tail
                     : .10 * rush + .11 * crack + .08 * thud;
    }
    return b;
  }

  function wake() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ac) {
      ac = new Context({ latencyHint: 'interactive' });
      master = ac.createGain(); master.connect(ac.destination);
      for (let i = 0; i < 4; i++) buffers['whip' + i] = noise(true, i);
      buffers.paper = noise(false);
      loading = Promise.all(Object.entries(window.SOUND_DATA).map(async ([name, text]) => {
        const bytes = Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
        try { buffers[name] = await ac.decodeAudioData(bytes.buffer); }
        catch { /* use paper */ }
      }));
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function play(name, pan = 0, level = 0) {
    if (muted || !ac || ac.state !== 'running') return;
    const src = ac.createBufferSource(), gain = ac.createGain();
    const whip = name === 'whip', deal = name === 'deal';
    const sample = whip ? 'whip' + level : deal ? 'flick' : name;
    src.buffer = buffers[sample] || buffers.paper;
    const offset = !buffers[sample] || whip ? 0 : sample === 'flick' ? .146 : sample === 'riffle' ? .065 : .013;
    const rate = whip ? 1 : (deal ? 1.12 : 1) + Math.random() * .10 - .05;
    src.playbackRate.value = rate;
    const duration = Math.min((src.buffer.duration - offset) / rate, deal ? .09 : sample === 'riffle' ? .17 : .46);
    const now = ac.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(deal ? .67 : whip ? .82 : .95, now + .004);
    gain.gain.setTargetAtTime(0, now + duration - .02, .004);
    src.connect(gain);
    if (pan && ac.createStereoPanner) {
      const p = ac.createStereoPanner(); p.pan.value = pan;
      gain.connect(p); p.connect(master);
    } else gain.connect(master);
    src.start(now, offset); src.stop(now + duration);
  }

  document.addEventListener('pointerdown', wake);
  document.addEventListener('click', wake, true);
  document.addEventListener('keydown', e => {
    wake();
    if (!e.repeat && e.key.toLowerCase() === 'z') {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, .005);
    }
  });
  window.SFX = { play, ready: () => Promise.race([loading, new Promise(r => setTimeout(r, 250))]) };
})();
