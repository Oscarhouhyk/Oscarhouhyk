'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
function selection(id, update) {
  const buttons = all(id + ' button');
  buttons.forEach((button, index) => button.addEventListener('click', () => {
    buttons.forEach(b => b.setAttribute('aria-pressed', b === button));
    update(index, button);
  }));
}
function setImage(img, name, alt) {
  img.src = 'static/images/' + name + '.png';
  img.alt = alt;
}
selection('#samples', (_, button) => {
  const key = 'sd' + button.dataset.scene;
  all('#signal img').forEach((img, i) => setImage(img, key + ['-ring','-sync','-change'][i],
    button.title + [' before synchronization embedding',' with synchronization signal',' mean absolute RGB change'][i]));
  all('#demo img').forEach((img, i) => setImage(img, key + '-sync', button.title + [' source',' simulated distortion',' ideal alignment'][i]));
});

let model = 0, metric = 2;
const titles = ['Area under the ROC curve','Classification accuracy','True positive rate at 1% FPR'];
const definitions = [
  'AUC measures how well the detector separates watermarked and unwatermarked images across thresholds.',
  'Accuracy measures the share of all images classified correctly.',
  'TPR is the fraction of watermarked images detected at a fixed 1% false positive rate.'
];
const findings = [
  ['GeoSync Rand reaches an AUC of 1.0000 under rotation and cropping. Gaussian noise gives it the lowest AUC of the six distortions.',
   'Under rotation, accuracy rises from 85% for Tree-Ring to 99.95% for GeoSync Ring and 100% for GeoSync Rand.',
   $('#result-text').textContent],
  ['GeoSync Rand reaches an AUC of 1.0000 for both geometric tests. Under blur its AUC drops to 0.8524.',
   'Under cropping, accuracy rises from 92.5% to 100% with GeoSync Rand. Under blur it falls from 100% to 79%.',
   'GeoSync Rand reaches 100% under rotation and cropping. Under blur it detects 53% of watermarked images, compared with 100% for Tree-Ring.']
];
function renderChart() {
  const column = (model ? 0 : 3) + metric;
  all('.headline strong').forEach((el,i) => {
    el.textContent = (100 * reportResults.avg[model][i][1]).toFixed(2) + '%';
  });
  $('#chart-title').textContent = titles[metric];
  all('#breakdown tr').forEach(row => {
    const values = reportResults.rows[row.cells[0].textContent];
    [...row.querySelectorAll('span')].forEach((el, k) => {
      const v = values[k][column];
      el.style.setProperty('--value', v * 100 + '%');
      el.textContent = metric === 0 ? v.toFixed(4) : Number((v * 100).toFixed(2)) + '%';
    });
  });
  $('#result-text').textContent = findings[model][metric];
  $('#definition').firstChild.textContent = definitions[metric] + ' Each run uses 100 watermarked and 100 unwatermarked images. ';
}
selection('#models', i => { model = i; renderChart(); });
selection('#metrics', i => { metric = [2,0,1][i]; renderChart(); });
renderChart();

// A known center transform and its inverse illustrate the geometry.
// The clipping window preserves the missing regions after inversion.
const amount = $('#amount');
let crop = false;
function geometry() {
  const n = amount.valueAsNumber;
  const scale = Math.sqrt(n / 100);
  const op = crop ? 'scale(' + 1/scale + ')' : 'rotate(' + n + 'deg)';
  const inverse = crop ? 'scale(' + scale + ')' : 'rotate(' + -n + 'deg)';
  $('#demo').style.setProperty('--op', op);
  $('#demo').style.setProperty('--undo', inverse);
  const label = n + (crop ? '%' : '°');
  $('output[for=amount]').textContent = label;
  amount.setAttribute('aria-valuetext', label);
}
selection('#modes', i => {
  crop = i === 1;
  amount.max = crop ? 100 : 90;
  amount.min = crop ? 25 : 0;
  amount.value = 75;
  $('#parameter').textContent = crop ? 'Area kept' : 'Angle';
  geometry();
});
amount.addEventListener('input', geometry);
geometry();

const low = [7,1,0,6];
const sd = all('#samples button').map(b => b.dataset.scene);
const observations = [
  'The alignment step shifts the image and introduces black borders.',
  'The dog stays near the center, with a slight change along the edges.',
  'The alignment step leaves the blurred pixels unchanged.',
  'The subject shifts slightly during alignment.'
];
let group = 0, current = 0;
function example(delta) {
  const ids = group ? sd : low;
  current = (current + delta + ids.length) % ids.length;
  const name = (group ? 'sd' : 'low') + ids[current] + '-';
  const type = group === 2 ? 'jpeg' : 'blur';
  const files = ['sync',type,group ? type : 'aligned'];
  const labels = ['Before distortion', group === 2 ? 'JPEG compression' : 'Gaussian blur', 'After synchronization'];
  // In the SD archive each distorted image and its aligned copy are byte-identical.
  all('#archive img').forEach((img,i) => setImage(img,name + files[i], labels[i] + ', sample ' + ids[current]));
  $('.pager output').textContent = (current+1) + ' / ' + ids.length;
  $('#diagnosis').textContent = group ?
    'In all ten saved Stable Diffusion examples for this distortion, the received and aligned images are pixel-identical. Six are shown here.' :
    observations[current] + ' These are saved intermediate images from the project.';
}
selection('#cases', i => { group = i; current = 0; example(0); });
$('.pager button:first-child').onclick = () => example(-1);
$('.pager button:last-child').onclick = () => example(1);
