(() => {
  const hero = document.querySelector('.q-feature');
  if (!hero) return;
  const video = hero.querySelector('video');
  const panels = [...hero.querySelectorAll('[data-book]')];
  const selectors = [...hero.querySelectorAll('[data-select]')];
  const controls = hero.querySelector('.q-controls');
  const motion = hero.querySelector('.q-motion');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const colors = ['#e8ba75', '#efab9c', '#accfeb'];
  const starts = [0, 14.5, 28.5];
  let current = 0;

  function select(index) {
    if (index === current) return;
    panels[current].inert = true;
    panels[current].setAttribute('aria-hidden', 'true');
    selectors[current].setAttribute('aria-pressed', 'false');
    panels[index].inert = false;
    panels[index].removeAttribute('aria-hidden');
    selectors[index].setAttribute('aria-pressed', 'true');
    hero.style.setProperty('--accent', colors[index]);
    current = index;
  }

  function syncBook() {
    const time = video.currentTime;
    if (time < 11.95 || time >= 39.87) select(0);
    else if (time < 25.95) select(1);
    else select(2);
  }

  function syncMotion() {
    motion.setAttribute('aria-label', video.paused ? 'Play cover animation' : 'Pause cover animation');
    motion.querySelector('path').setAttribute('d', video.paused ? 'M4 2l10 6-10 6z' : 'M4 2h3v12H4zM10 2h3v12h-3z');
  }

  function play() {
    video.play().catch(syncMotion);
  }

  selectors.forEach((button, index) => {
    button.addEventListener('click', () => {
      video.currentTime = starts[index];
      select(index);
    });
  });
  motion.addEventListener('click', () => {
    if (video.paused) play();
    else video.pause();
  });
  video.addEventListener('play', syncMotion);
  video.addEventListener('pause', syncMotion);
  video.addEventListener('timeupdate', syncBook);
  video.addEventListener('seeked', syncBook);
  function enableControls() {
    controls.hidden = false;
    syncMotion();
  }
  video.addEventListener('loadedmetadata', enableControls);
  if (video.readyState >= 1) enableControls();
  const fallback = () => {
    controls.hidden = true;
    select(0);
  };
  video.addEventListener('error', fallback);
  video.querySelector('source').addEventListener('error', fallback);
  motionPreference.addEventListener('change', () => {
    if (motionPreference.matches) video.pause();
  });
  if (!motionPreference.matches) play();
})();
