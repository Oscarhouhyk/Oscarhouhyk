const showcase = document.querySelector('#showcase');
const scenes = {
  tree: {
    name: 'White oak',
    caption: showcase.querySelector('figcaption').textContent,
  },
  teapot: {
    name: 'Teapot',
    caption: 'PCSS smooths the jagged edge beneath the spout while the contact shadow stays crisp at the base.',
  },
};

for (const choice of showcase.querySelectorAll('[data-choice]')) {
  choice.addEventListener('click', () => {
    const key = choice.dataset.choice;
    if (showcase.dataset.scene === key) return;
    showcase.dataset.scene = key;
    for (const other of showcase.querySelectorAll('[data-choice]')) {
      other.setAttribute('aria-pressed', String(other === choice));
    }
    const [hard, soft] = showcase.querySelectorAll('.render img');
    hard.src = 'static/images/final_' + key + '_hard.png';
    soft.src = 'static/images/final_' + key + '_soft_pcss.png';
    hard.alt = scenes[key].name + ' with hard shadows';
    soft.alt = scenes[key].name + ' with percentage-closer soft shadows';
    showcase.querySelector('figcaption').textContent = scenes[key].caption;
  });
}

for (const button of document.querySelectorAll('.zoom')) {
  const figure = button.closest('figure');
  const subject = figure.querySelector('h3')?.textContent || 'hard shadow and PCSS comparison';
  button.setAttribute('aria-label', 'Zoom in on ' + subject);
  button.addEventListener('click', () => {
    const active = figure.classList.toggle('zoomed');
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('span').textContent = active ? 'Reset' : 'Zoom';
  });
}

for (const slider of document.querySelectorAll('.wipe input')) {
  const panel = slider.closest('.wipe');
  const left = panel.querySelector('.left');
  const right = panel.querySelector('.right');
  const update = () => {
    const fraction = slider.valueAsNumber / 100;
    panel.style.setProperty('--split', slider.value + '%');
    slider.setAttribute('aria-valuetext', slider.value + '% ' + left.textContent +
      ', ' + (100 - slider.valueAsNumber) + '% ' + right.textContent);
    left.style.visibility = panel.clientWidth * fraction < left.offsetWidth + 18 ? 'hidden' : '';
    right.style.visibility = panel.clientWidth * (1 - fraction) < right.offsetWidth + 18 ? 'hidden' : '';
  };
  slider.addEventListener('input', update);
  new ResizeObserver(update).observe(panel);
  update();
}
