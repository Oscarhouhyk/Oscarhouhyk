'use strict';

// Report figures 1 and A4, in the same order as their panels.
const scenes = {
  f16: { name: 'F16', center: [.55, .45], scores: ['29.57', '30.45'], gain: '0.88', page: 1, figure: '1', reference: 'png' },
  gadgets: { name: 'Gadgets', center: [.55, .51], scores: ['32.02', '32.62'], gain: '0.60', page: 9, figure: 'A4', reference: 'jpeg' }
};
const comparison = document.querySelector('#comparison');
const panels = comparison.querySelectorAll('figure');
const buttons = document.querySelectorAll('[data-scene]');
const clean = document.querySelector('#clean');
let scene = 'f16';
let x, y;

function focusAt(a, b) {
  x = Math.max(1/6, Math.min(5/6, a));
  y = Math.max(1/16, Math.min(15/16, b));
  comparison.style.setProperty('--x', x * 100 + '%');
  comparison.style.setProperty('--y', y * 100 + '%');
}
function showScene() {
  const s = scenes[scene];
  const sources = [clean.checked ? 'reference.' + s.reference : 'noisy.png', 'dip.jpeg', 'two.jpeg'];
  panels[0].querySelector('strong').textContent = clean.checked ? 'Reference' : 'Noisy input';
  panels.forEach((panel, i) => {
    if (i) panel.querySelector('span').textContent = s.scores[i - 1] + ' dB';
    panel.querySelectorAll('img').forEach(img => {
      img.src = 'static/images/' + scene + '-' + sources[i];
    });
    panel.querySelector('.sample img').alt = s.name + ' · ' + panel.querySelector('strong').textContent;
  });
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.scene === scene));
  document.querySelector('#gain').textContent = s.gain + ' dB';
  document.querySelector('#scene-name').textContent = s.name;
  document.querySelector('#fig').textContent = 'Fig. ' + s.figure;
  document.querySelector('#fig').href = 'report.pdf#page=' + s.page;
}
buttons.forEach(button => button.addEventListener('click', () => {
  scene = button.dataset.scene;
  focusAt(...scenes[scene].center);
  showScene();
}));
clean.addEventListener('change', showScene);
function inspect(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  focusAt((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
}
comparison.querySelectorAll('.sample').forEach(sample => {
  sample.addEventListener('pointermove', inspect);
  sample.addEventListener('pointerdown', inspect);
});
comparison.addEventListener('keydown', e => {
  const delta = { ArrowRight: [.02, 0], ArrowLeft: [-.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key];
  if (delta) {
    e.preventDefault();
    focusAt(x + delta[0], y + delta[1]);
  }
});
focusAt(...scenes[scene].center);
showScene();

// The PDF embeds each sequence as one labeled strip. Display the eight
// original panels using their pixel bounds, keeping the labels outside the crop.
const strips = [
  { width: 1904, stride: 236.25, start: 7, size: 235 },
  { width: 953, stride: 118.125, start: 4, size: 117 }
];
const step = document.querySelector('#step');
const play = document.querySelector('#play');
const frames = document.querySelectorAll('.frame');
let timer;
let firstPlay = true;
function showStep() {
  const t = step.valueAsNumber;
  const label = 'Iteration ' + t.toLocaleString('en-US');
  document.querySelector('#iteration').textContent = label;
  document.querySelector('#phase').textContent = t < 1000 ? 'Stage 1 · TV on' : 'Stage 2 · TV off';
  step.setAttribute('aria-valuetext', label);
  frames.forEach((frame, i) => {
    const strip = strips[i];
    const img = frame.querySelector('img');
    img.style.width = 100 * strip.width / strip.size + '%';
    img.style.left = -100 * Math.round(strip.start + strip.stride * t / 400) / strip.size + '%';
    frame.setAttribute('aria-label', frame.previousElementSibling.textContent + ' at iteration ' + t);
  });
}
function stop() {
  clearInterval(timer);
  timer = null;
  play.firstElementChild.textContent = '▶';
  play.lastElementChild.textContent = 'Play';
}
play.addEventListener('click', () => {
  if (timer) return stop();
  if (firstPlay || step.value === step.max) step.value = 0;
  firstPlay = false;
  showStep();
  play.firstElementChild.textContent = 'Ⅱ';
  play.lastElementChild.textContent = 'Pause';
  timer = setInterval(() => {
    step.stepUp();
    showStep();
    if (step.value === step.max) stop();
  }, 950);
});
step.addEventListener('input', () => { firstPlay = false; stop(); showStep(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
showStep();
