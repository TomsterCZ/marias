// Card sounds: real recordings (sounds.js) for the shuffle, a played card and a taken trick.
(() => {
  let ac = null, muted = false;
  const buffers = {};

  function load(context) {
    for (const [name, text] of Object.entries(window.SOUND_DATA)) {
      const bytes = Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
      context.decodeAudioData(bytes.buffer, buffer => { buffers[name] = buffer; });
    }
  }

  // Browsers keep audio off until a key or a click.
  function wake() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    if (!ac) { ac = new Context(); load(ac); }
    if (ac.state === 'suspended') ac.resume();
  }

  function play(name) {
    if (muted || !ac || ac.state !== 'running' || !buffers[name]) return;
    const src = ac.createBufferSource();
    src.buffer = buffers[name];
    // A touch of variation, so that no two cards sound exactly alike.
    src.playbackRate.value = .96 + Math.random() * .08;
    src.connect(ac.destination);
    src.start();
  }

  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', e => {
    wake();
    if (e.key === 'z' || e.key === 'Z') muted = !muted;
  });
  window.SFX = { play };
})();
