// Card sounds made from filtered noise: a riffle for the shuffle, a flick for a card, a swish for a trick.
(() => {
  let ac = null, noise = null, muted = false;

  function prepare(context) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // One short rustle: noise through a band filter with a sharp attack and quick decay.
  function rustle(c, buffer, at, length, pitch, level, sharpness = 1) {
    const src = c.createBufferSource(), band = c.createBiquadFilter(), gain = c.createGain();
    src.buffer = buffer;
    band.type = 'bandpass'; band.frequency.value = pitch; band.Q.value = sharpness;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + Math.min(.004, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(band); band.connect(gain); gain.connect(c.destination);
    src.start(at, Math.random() * .7, length + .01);
  }

  const vary = (v, by) => v * (1 + (Math.random() - .5) * by);
  const SOUNDS = {
    // Two halves fluttering together, faster towards the end, then the pack squared up.
    riffle(c, buffer, t) {
      let at = t;
      for (let i = 0; i < 34; i++) {
        rustle(c, buffer, at, vary(.022, .5), vary(3200, .6), vary(.22, .7), 1.4);
        at += vary(.024 - i * .00042, .5);
      }
      rustle(c, buffer, at + .08, .09, 1100, .3, .8);
    },
    flick(c, buffer, t) {
      rustle(c, buffer, t, vary(.07, .3), vary(2600, .35), vary(.28, .3), .9);
      rustle(c, buffer, t + .018, .045, vary(900, .3), .16);
    },
    swish(c, buffer, t) {
      for (let i = 0; i < 3; i++) rustle(c, buffer, t + i * .045, .12, vary(1800, .3), .14, .7);
    }
  };

  // Browsers keep audio off until a key or a click.
  function wake() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ac) { ac = new Context(); noise = prepare(ac); }
    if (ac.state === 'suspended') ac.resume();
  }

  function play(name) {
    if (!muted && ac && ac.state === 'running') SOUNDS[name](ac, noise, ac.currentTime + .01);
  }

  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', e => {
    wake();
    if (e.key === 'z' || e.key === 'Z') muted = !muted;
  });
  window.SFX = { play, prepare, SOUNDS };
})();
