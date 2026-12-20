'use strict';

const gallery = document.querySelector('#gallery');
const walkthrough = document.querySelector('#walkthrough');
const pauseOthers = [];
for (const player of [gallery, walkthrough]) {
  const stop = () => player.pause();
  pauseOthers.push(stop);
  player.addEventListener('play', () => focusPlayer(stop));
}
function focusPlayer(current) {
  for (const pause of pauseOthers) if (pause !== current) pause();
}
function clock(t) {
  t = Math.floor(t + .0001);
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
}

// The source videos contain five panels, in report order. Draw only the selected
// layer and the shared input. The head-mounted camera is sideways in Hot3D.
function comparison(figure) {
  const hot = figure.id === 'hot';
  const names = [figure.dataset.base, figure.dataset.variant];
  const [input, baseline, variant] = [...figure.querySelectorAll('canvas')].map(c => c.getContext('2d', {alpha:false}));
  const toggle = figure.querySelector('.toggle');
  const expand = figure.querySelector('.expand');
  const seek = figure.querySelector('input');
  const timer = figure.querySelector('output');
  const warning = figure.querySelector('.warning');
  const layers = figure.querySelectorAll('[data-layer]');
  const duration = Number(figure.dataset.seconds);
  let layer = Number(figure.querySelector('[aria-pressed=true]').dataset.layer);
  let active = false, loaded = false, tickId = 0, generation = 0;
  const posters = names.map(name => {
    const img = new Image();
    img.src = 'static/posters/' + name + '.jpg';
    return img;
  });
  const videos = names.map(() => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'none';
    return video;
  });
  const [master, other] = videos;
  const panel = (ctx, source, index) => {
    const w = (source.videoWidth || source.naturalWidth) / 5;
    const h = source.videoHeight || source.naturalHeight;
    if (!w || !h) return;
    ctx.save();
    if (hot) {
      ctx.translate(h,0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(source, index * w, 0, w, h, 0, 0, w, h);
    ctx.restore();
  };
  function paint() {
    if (loaded && videos.some(v => v.readyState < 2 || v.seeking)) return;
    const [a,b] = loaded ? videos : posters;
    panel(input,a,0);
    panel(baseline,a,layer);
    panel(variant,b,layer);
  }
  for (const img of posters) img.addEventListener('load',paint);
  paint();
  function showTime(time) {
    seek.value = time;
    timer.value = clock(time) + ' / ' + clock(duration);
  }
  function setPlaying(on) {
    active = on;
    toggle.querySelector('path').setAttribute('d', on ? 'M4 3H8V17H4Z M12 3H16V17H12Z' : 'M5 3L17 10 5 17Z');
    toggle.setAttribute('aria-label', (on ? 'Pause ' : 'Play ') + figure.querySelector('h3').textContent + ' comparison');
  }
  function pause() {
    generation++;
    setPlaying(false);
    cancelAnimationFrame(tickId);
    for (const v of videos) v.pause();
  }
  pauseOthers.push(pause);
  function load() {
    if (loaded) return;
    loaded = true;
    videos.forEach((v,i) => {
      v.src = 'static/videos/' + names[i] + '.mp4';
      v.preload = 'auto';
      v.load();
    });
  }
  function jump(time) {
    load();
    showTime(time);
    for (const v of videos) v.currentTime = Math.min(time, duration - 1/30);
  }
  function tick() {
    if (!active) return;
    if (!master.seeking && !other.seeking && videos.every(v => v.readyState >= 2)) {
      const diff = master.currentTime - other.currentTime;
      if (Math.abs(diff) > .10) other.currentTime = master.currentTime;
      else {
        other.playbackRate = Math.abs(diff) > .025 ? 1 + diff : 1;
        paint();
      }
      showTime(master.currentTime);
    }
    tickId = requestAnimationFrame(tick);
  }
  async function play() {
    focusPlayer(pause);
    const request = ++generation;
    warning.hidden = true;
    if (!loaded || master.ended || master.currentTime >= duration - .04) jump(0);
    setPlaying(true);
    try {
      await Promise.all(videos.map(v => v.play()));
      if (request === generation) tick();
    } catch {
      if (request === generation) { pause(); warning.hidden = false; }
    }
  }
  for (const v of videos) {
    v.addEventListener('seeked',paint);
    v.addEventListener('loadeddata',paint);
    v.addEventListener('error',() => { pause(); warning.hidden = false; });
  }
  master.addEventListener('ended',() => { pause(); showTime(duration); paint(); });
  toggle.onclick = () => active ? pause() : play();
  figure.querySelector('.triptych').onclick = toggle.onclick;
  seek.oninput = () => jump(seek.valueAsNumber);
  for (const button of layers) button.onclick = () => {
    for (const item of layers) item.setAttribute('aria-pressed', String(item === button));
    layer = Number(button.dataset.layer);
    paint();
  };
  expand.onclick = async () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (figure.classList.contains('enlarged')) return figure.classList.remove('enlarged');
    try { await figure.requestFullscreen(); }
    catch { figure.classList.add('enlarged'); }
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') figure.classList.remove('enlarged');
  });
}
document.querySelectorAll('.comparison').forEach(comparison);

const links = document.querySelectorAll('.playlist a');
for (const link of links) link.addEventListener('click', async e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  for (const entry of links) entry.removeAttribute('aria-current');
  link.setAttribute('aria-current','true');
  const name = link.dataset.clip;
  document.getElementById('clip-title').textContent = link.dataset.title;
  document.querySelector('.open').href = link.href;
  gallery.poster = 'static/posters/' + name + '.jpg';
  gallery.src = link.href;
  gallery.style.aspectRatio = { 'vrig-chicken': '1600 / 576', mountain_15: '2520 / 384', yoda_15: '2160 / 432' }[name];
  const area = document.querySelector('.film');
  if (area.getBoundingClientRect().top < 0) area.scrollIntoView({block:'start'});
  try { await gallery.play(); } catch { /* Native controls remain available. */ }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) focusPlayer(null);
});

// Magnify a panel of the full strip without loading a second copy of the video.
const detail = document.querySelector('.detail');
const canvas = detail.querySelector('canvas');
const ctx = canvas.getContext('2d');
const choices = [...document.querySelectorAll('.labels button')];
const preview = new Image();
let selected = -1;
let raf;
function showPanel() {
  if (selected === -1) return;
  const src = gallery.readyState >= 2 ? gallery : preview;
  const w = (src.videoWidth || src.naturalWidth) / 5;
  const h = src.videoHeight || src.naturalHeight;
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.drawImage(src, selected*w, 0, w,h, 0,0,w,h);
}
function followGallery() {
  cancelAnimationFrame(raf);
  if (selected === -1) return;
  showPanel();
  if (!gallery.paused && !gallery.ended) raf = requestAnimationFrame(followGallery);
}
function selectPanel(index) {
  selected = index;
  choices.forEach((b,i) => b.setAttribute('aria-pressed',String(i===index)));
  detail.hidden = selected === -1;
  document.querySelector('.hint').hidden = !detail.hidden;
  if (index >= 0) canvas.setAttribute('aria-label',choices[index].textContent + ' layer');
  followGallery();
}
choices.forEach((b,i) => b.onclick = () => selectPanel(i===selected ? -1 : i));
detail.querySelector('button').onclick = () => selectPanel(-1);
preview.onload = showPanel;
preview.src = gallery.poster;
gallery.addEventListener('loadstart', () => { preview.src = gallery.poster; });
for (const event of ['playing','seeked','pause','loadeddata']) gallery.addEventListener(event,followGallery);
