(() => {
  'use strict';
  const { strings, Instrument } = GuzhengAudio;
  const audio = new Instrument();
  const board = document.getElementById('strings');
  const gate = document.getElementById('gate');
  const start = document.getElementById('start');
  const message = document.getElementById('audio-message');
  const volume = document.getElementById('volume');
  const readout = document.getElementById('readout');
  const labels = document.getElementById('labels');
  const pointers = new Map();
  const motionTimers = [];
  let listening = false;
  let opened = false;

  const rows = strings.map((note, index) => {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'string' + (note.green ? ' green' : '');
    key.setAttribute('aria-label', `${note.number} 弦，${note.name}`);
    key.style.setProperty('--thickness', `${1.85 - index * .047}px`);
    key.style.setProperty('--saddle', `${63 - index * 1.48}%`);
    key.innerHTML = `<span class="number" aria-hidden="true">${note.number}</span><span class="line" aria-hidden="true"></span><span class="saddle" aria-hidden="true"></span><span class="note" aria-hidden="true">${note.name}</span>`;
    key.addEventListener('click', event => { if (event.detail === 0 && gate.hidden) play(index); });
    board.append(key);
    return key;
  });
  board.inert = true;

  function highlight(index) {
    const key = rows[index];
    clearTimeout(motionTimers[index]);
    key.classList.remove('active');
    void key.offsetWidth;
    key.classList.add('active');
    motionTimers[index] = setTimeout(() => key.classList.remove('active'), 280);
  }

  function play(index, delay = 0, strength = .86) {
    if (!audio.pluck(index, delay, strength)) return;
    if (delay) setTimeout(() => { if (gate.hidden) highlight(index); }, delay * 1000);
    else highlight(index);
    readout.textContent = `${strings[index].name} · ${strings[index].number} 弦`;
  }

  function showResume() {
    if (!opened || document.hidden || audio.context.state === 'running') return;
    pointers.clear();
    gate.hidden = false;
    board.inert = true;
    message.textContent = '音频已暂停，轻点下方按钮继续。';
    start.textContent = '继续弹奏 →';
  }

  start.addEventListener('click', async event => {
    start.disabled = true;
    try {
      await audio.unlock();
      if (!listening) {
        audio.context.addEventListener('statechange', showResume);
        document.addEventListener('visibilitychange', showResume);
        listening = true;
      }
      gate.hidden = true;
      board.inert = false;
      if (!opened) play(10, 0, .68);
      opened = true;
      if (event.detail === 0) rows[10].focus();
    } catch {
      message.textContent = '没能启动音频，请用新版 Safari 重新打开页面再试。';
    } finally { start.disabled = false; }
  });

  volume.setAttribute('aria-label', '音量');
  volume.addEventListener('input', () => audio.setVolume(Number(volume.value) / 100));
  labels.addEventListener('click', () => {
    const show = labels.getAttribute('aria-pressed') !== 'true';
    labels.setAttribute('aria-pressed', String(show));
    board.classList.toggle('labels-off', !show);
  });

  function locate(point, rect) {
    if (point.clientX < rect.left || point.clientX >= rect.right || point.clientY < rect.top || point.clientY >= rect.bottom) return -1;
    return Math.min(strings.length - 1, Math.floor((point.clientY - rect.top) / rect.height * strings.length));
  }

  board.addEventListener('pointerdown', event => {
    if (!gate.hidden || event.button !== 0) return;
    const index = locate(event, board.getBoundingClientRect());
    if (index < 0) return;
    pointers.set(event.pointerId, index);
    board.setPointerCapture(event.pointerId);
    event.preventDefault();
    play(index);
  });
  board.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const from = pointers.get(event.pointerId);
    const to = locate(event, board.getBoundingClientRect());
    if (to === from) return;
    pointers.set(event.pointerId, to);
    if (to < 0) return;
    if (from < 0) { play(to); return; }
    // Fill in strings between sampled positions during a fast sweep.
    const direction = Math.sign(to - from);
    const count = Math.abs(to - from);
    const spacing = Math.min(.009, .068 / count);
    for (let step = 1; step <= count; step++) play(from + direction * step, (step - 1) * spacing, .74);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    board.addEventListener(type, event => pointers.delete(event.pointerId));
  }
  window.addEventListener('blur', () => pointers.clear());
  if (navigator.serviceWorker && window.isSecureContext) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline setup:', error)));
  }
})();
