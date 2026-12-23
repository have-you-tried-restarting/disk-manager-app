// Motion and sound. Everything here is decoration: the app works the same without it.
const calm = matchMedia('(prefers-reduced-motion: reduce)'); // Windows: Settings > Accessibility > Visual effects > Animation effects

// Slides rows in one after another. Called when you open something, never on the timed refreshes, which would flicker.
function reveal(el, max = 14) {
  if (calm.matches) return;
  [...el.children].slice(0, max).forEach((c, i) => c.animate(
    [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
    { duration: 200, delay: i * 18, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }));
}

// Fades a row out before it is removed.
const leave = (el) => (el && !calm.matches ? el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(14px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).finished : Promise.resolve());

// Short tones made on the spot, so there are no audio files. Each note: [start s, pitch Hz, length s, loudness, end pitch Hz].
const SOUNDS = {
  tap: [[0, 520, 0.045, 0.035, 400]],
  open: [[0, 330, 0.09, 0.04, 440]],
  on: [[0, 440, 0.07, 0.05], [0.07, 660, 0.1, 0.05]],
  off: [[0, 550, 0.07, 0.05], [0.07, 370, 0.1, 0.05]],
  done: [[0, 523, 0.12, 0.05], [0.09, 659, 0.12, 0.05], [0.18, 784, 0.24, 0.05]],
  remove: [[0, 420, 0.16, 0.05, 180]],
  warn: [[0, 440, 0.14, 0.07], [0.16, 370, 0.22, 0.07]],
  alert: [[0, 740, 0.13, 0.09], [0.17, 554, 0.13, 0.09], [0.34, 740, 0.24, 0.09]],
};
function schedule(ctx, name) {
  for (const [at, pitch, length, loud, end] of SOUNDS[name]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.01 + at;
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, t);
    if (end) o.frequency.exponentialRampToValueAtTime(end, t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(loud, t + 0.008); // a short fade at each end avoids clicks
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + length + 0.02);
  }
}

let audio, audioRest;
let soundOn = localStorage.getItem('sound') !== 'off'; // the only thing the app remembers between runs
async function play(name) {
  if (!soundOn || !name) return;
  try {
    audio = audio || new AudioContext();
    clearTimeout(audioRest);
    audioRest = setTimeout(() => audio.suspend(), 1500); // let the sound device sleep again
    await audio.resume();
    schedule(audio, name);
  } catch { /* no sound device: stay silent */ }
}

function showSound() {
  const b = document.querySelector('#sound');
  b.setAttribute('aria-pressed', soundOn);
  b.title = soundOn ? 'Sound is on. Click to mute' : 'Sound is off. Click to turn on';
}
document.querySelector('#sound').onclick = () => {
  if (soundOn) play('off');
  soundOn = !soundOn;
  localStorage.setItem('sound', soundOn ? 'on' : 'off');
  play('on');
  showSound();
};
showSound();

// One quiet tick for every button. isTrusted: only real clicks, not ones the app makes itself.
document.addEventListener('click', (e) => {
  if (e.isTrusted && e.target.closest('button, .row-item.click, .thead [data-sort], .toggle input') && !e.target.closest('#sound')) play('tap');
}, true);
