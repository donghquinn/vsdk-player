import css from './styles.css?inline';
import { icon } from './icons.js';
import { clamp, formatTime, h, normalizeSources } from './utils.js';

const STYLE_ID = 'vsdk-styles';

function injectStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

/** Native <video> events re-emitted by the player (handler receives the DOM Event). */
const NATIVE_EVENTS = [
  'play', 'pause', 'playing', 'ended', 'timeupdate', 'durationchange', 'loadedmetadata',
  'volumechange', 'ratechange', 'seeking', 'seeked', 'waiting', 'canplay', 'progress', 'error',
];

const DEFAULTS = {
  src: null,
  sources: null, // [{ src, label, type?, default? }] – more than one enables the Quality menu
  poster: '',
  title: '',
  autoplay: false, // falls back to muted autoplay if the browser blocks it
  muted: false,
  loop: false,
  volume: 1,
  startTime: 0,
  playbackRates: [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2],
  tracks: [], // [{ src, srclang, label, kind?, default? }]
  chapters: [], // [{ start: seconds, title }] – segments the progress bar like YouTube
  keyboard: true, // true = when player is focused, 'global' = whole page, false = off
  pip: true,
  accentColor: '#f00',
  aspectRatio: '16 / 9', // or 'auto' to fill the container's height
  autoHideDelay: 2500,
  crossOrigin: null,
  preload: 'metadata',
  contextMenu: [], // extra right-click items: [{ label, onClick(player) }]
  fullscreenTarget: null, // element (or () => element) to make full screen; default: the player
  labels: {}, // text of the controls, to translate them: see DEFAULT_LABELS
};

/** Every text the controls show or announce. {name} is filled in. */
export const DEFAULT_LABELS = {
  player: 'Video player',
  bigPlay: 'Play',
  play: 'Play (k)',
  pause: 'Pause (k)',
  replay: 'Replay',
  mute: 'Mute (m)',
  unmute: 'Unmute (m)',
  volume: 'Volume',
  seek: 'Seek',
  seekPosition: '{current} of {duration}',
  captions: 'Subtitles/closed captions (c)',
  settings: 'Settings',
  pip: 'Picture-in-picture',
  fullscreen: 'Full screen (f)',
  exitFullscreen: 'Exit full screen (f)',
  quality: 'Quality',
  subtitles: 'Subtitles/CC',
  speed: 'Playback speed',
  normalSpeed: 'Normal',
  loop: 'Loop',
  off: 'Off',
  auto: 'Auto',
  autoQuality: 'Auto ({quality})',
  back10: '« 10 seconds',
  forward10: '10 seconds »',
};

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export class VideoPlayer {
  /**
   * @param {HTMLElement|string} container element or selector the player is mounted into
   * @param {object} options see DEFAULTS
   */
  constructor(container, options = {}) {
    if (typeof container === 'string') container = document.querySelector(container);
    if (!container) throw new Error('[vsdk-player] container element not found');
    injectStyles();

    this.options = { ...DEFAULTS, ...options };
    this._labels = { ...DEFAULT_LABELS, ...(options.labels || {}) };
    this.container = container;
    this._listeners = new Map();
    this._cleanups = [];
    this._timers = {};
    this._scrubbing = false;
    this._scrubTime = 0;
    this._activeTrack = -1;
    this._lastTrack = 0;
    this._lastVolume = 1;
    this._destroyed = false;
    this._qualityLevels = null;

    this._build();
    this._bind();

    const o = this.options;
    const v = this.video;
    v.muted = !!o.muted;
    v.volume = clamp(o.volume, 0, 1);
    v.loop = !!o.loop;
    v.preload = o.preload;
    if (o.crossOrigin) v.crossOrigin = o.crossOrigin;
    if (o.poster) v.poster = o.poster;
    if (!o.pip) v.disablePictureInPicture = true;
    this.setTitle(o.title);
    this._setTracks(o.tracks);
    this.setChapters(o.chapters);

    this._sources = normalizeSources(o.sources && o.sources.length ? o.sources : o.src);
    this._loadSource(this._defaultSourceIndex(), { time: o.startTime, autoplay: o.autoplay });

    this._syncPlayState();
    this._syncVolume();
    this._syncFullscreen();
    queueMicrotask(() => !this._destroyed && this._emit('ready', { player: this }));
  }

  /* ------------------------------------------------------------------ */
  /* Public API                                                          */
  /* ------------------------------------------------------------------ */

  get element() { return this.root; }
  get currentTime() { return this.video.currentTime; }
  get duration() { return this.video.duration || 0; }
  get paused() { return this.video.paused; }
  get ended() { return this.video.ended; }
  get volume() { return this.video.volume; }
  get muted() { return this.video.muted; }
  get loop() { return this.video.loop; }
  get playbackRate() { return this.video.playbackRate; }
  get quality() { return this._sources[this._sourceIndex] || null; }
  get chapters() { return this._chapters.slice(); }
  get currentChapter() { return this._chapters[this._chapterIndex] || null; }

  /** [{ start, title }] in any order; pass [] to remove. */
  setChapters(chapters) {
    this._chapters = (chapters || [])
      .filter((c) => c && Number.isFinite(c.start))
      .map((c) => ({ ...c }))
      .sort((a, b) => a.start - b.start);
    this._chapterIndex = -2; // force a chapterchange on next sync
    this._renderChapterMarkers();
    this._syncProgress();
  }

  _chapterIndexAt(time) {
    let index = -1;
    for (let i = 0; i < this._chapters.length; i++) if (this._chapters[i].start <= time) index = i;
    return index;
  }

  _renderChapterMarkers() {
    const box = this.el.markers;
    box.textContent = '';
    const d = this.video.duration;
    if (!d || !Number.isFinite(d)) return;
    this._chapters.forEach((c) => {
      if (c.start <= 0 || c.start >= d) return;
      box.append(h('div', { class: 'vsdk-progress-marker', style: `left:${(c.start / d) * 100}%` }));
    });
  }

  play() {
    const p = this.video.play();
    return p
      ? p.catch((err) => {
          if (err && err.name !== 'AbortError') this._emit('playerror', err);
        })
      : Promise.resolve();
  }

  pause() { this.video.pause(); }

  togglePlay() {
    const v = this.video;
    if (v.paused || v.ended) {
      this.play();
      this._bezel('play');
    } else {
      this.pause();
      this._bezel('pause');
    }
  }

  seek(time) {
    const d = this.video.duration;
    this.video.currentTime = Number.isFinite(d) ? clamp(time, 0, d) : Math.max(0, time);
  }

  seekBy(delta) { this.seek(this.video.currentTime + delta); }

  setVolume(value) {
    const v = this.video;
    value = clamp(value, 0, 1);
    v.volume = value;
    if (value > 0 && v.muted) v.muted = false;
  }

  setMuted(muted) {
    const v = this.video;
    if (!muted && v.volume === 0) v.volume = this._lastVolume || 1;
    v.muted = !!muted;
  }

  toggleMute() {
    const v = this.video;
    this.setMuted(!(v.muted || v.volume === 0));
  }

  setPlaybackRate(rate) {
    this.video.playbackRate = rate;
    this.video.defaultPlaybackRate = rate;
  }

  setLoop(loop) {
    loop = !!loop;
    if (this.video.loop === loop) return;
    this.video.loop = loop;
    this._emit('loopchange', { loop });
    this._refreshOpenMenu();
  }

  toggleLoop() { this.setLoop(!this.video.loop); }

  /** Switch to another quality (index into `sources`), keeping position and play state. */
  setQuality(index) {
    if (index === this._sourceIndex || !this._sources[index]) return;
    const v = this.video;
    this._loadSource(index, { time: v.currentTime, play: !v.paused });
    this._emit('qualitychange', { index, source: this._sources[index] });
    this._refreshOpenMenu();
  }

  /**
   * Quality levels from an adaptive-streaming library (dash.js, hls.js, ...).
   * levels: [{ id, label }] listed top to bottom; current: the chosen id, or null for Auto.
   * onSelect(id | null) is called when the viewer picks one. Pass null to remove the levels.
   */
  setQualityLevels(levels, { current = null, onSelect } = {}) {
    this._qualityLevels =
      levels && levels.length ? { levels: levels.map((l) => ({ ...l })), current, playing: null, onSelect } : null;
    this._refreshOpenMenu();
  }

  /** The level actually playing while on Auto, shown as "Auto (720p)". */
  setPlayingQuality(id) {
    if (!this._qualityLevels) return;
    this._qualityLevels.playing = id;
    this._refreshOpenMenu();
  }

  _selectQualityLevel(id) {
    const q = this._qualityLevels;
    q.current = id;
    q.onSelect?.(id);
    this._emit('qualitychange', { id, level: q.levels.find((l) => l.id === id) || null });
  }

  _qualityLevelLabel(auto) {
    const q = this._qualityLevels;
    const find = (id) => q.levels.find((l) => l.id === id);
    if (q.current != null && !auto) return find(q.current)?.label ?? '';
    const playing = find(q.playing);
    return playing ? this._t('autoQuality', { quality: playing.label }) : this._t('auto');
  }

  /** Replace the media. Accepts a URL, a source object or an array of sources. */
  setSource(input, { autoplay = false, startTime = 0 } = {}) {
    this._sources = normalizeSources(input);
    this._qualityLevels = null;
    this.root.classList.remove('vsdk--started');
    this._loadSource(this._defaultSourceIndex(), { time: startTime, autoplay });
    this._refreshOpenMenu();
  }

  setPoster(url) {
    if (url) this.video.poster = url;
    else this.video.removeAttribute('poster');
  }

  setTitle(title) {
    this.el.top.textContent = title || '';
    this.el.top.hidden = !title;
  }

  /** -1 turns captions off. */
  setCaptions(index) {
    const list = this.video.textTracks;
    if (index >= list.length) index = -1;
    this._activeTrack = index;
    if (index >= 0) this._lastTrack = index;
    for (let i = 0; i < list.length; i++) list[i].mode = i === index ? 'showing' : 'disabled';
    const on = index >= 0;
    this.el.cc.classList.toggle('vsdk-btn--active', on);
    this.el.cc.setAttribute('aria-pressed', String(on));
    this._emit('captionschange', { index, track: this._tracks[index] || null });
    this._refreshOpenMenu();
  }

  toggleCaptions() {
    if (!this._tracks.length) return;
    this.setCaptions(this._activeTrack >= 0 ? -1 : this._lastTrack);
  }

  /** The label for key, with {name} placeholders filled from vars. */
  _t(key, vars) {
    const text = this._labels[key] ?? DEFAULT_LABELS[key] ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : text;
  }

  _rateLabel(rate) {
    return rate === 1 ? this._t('normalSpeed') : String(rate);
  }

  _fullscreenTarget() {
    const t = this.options.fullscreenTarget;
    return (typeof t === 'function' ? t() : t) || this.root;
  }

  isFullscreen() {
    const el = document.fullscreenElement || document.webkitFullscreenElement;
    return !!el && el === this._fullscreenTarget();
  }

  toggleFullscreen() {
    const root = this._fullscreenTarget();
    if (this.isFullscreen()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (root.requestFullscreen) {
      root.requestFullscreen().catch(() => {});
    } else if (root.webkitRequestFullscreen) {
      root.webkitRequestFullscreen();
    } else if (this.video.webkitEnterFullscreen) {
      this.video.webkitEnterFullscreen(); // iOS Safari
    }
  }

  togglePictureInPicture() {
    if (document.pictureInPictureElement === this.video) document.exitPictureInPicture().catch(() => {});
    else this.video.requestPictureInPicture?.().catch(() => {});
  }

  /** Subscribe to an event; returns an unsubscribe function. */
  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) { this._listeners.get(event)?.delete(fn); }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._cleanups.forEach((fn) => fn());
    this._cleanups = [];
    Object.values(this._timers).forEach(clearTimeout);
    const v = this.video;
    v.pause();
    v.removeAttribute('src');
    v.load();
    this.root.remove();
    this._listeners.clear();
  }

  /* ------------------------------------------------------------------ */
  /* DOM                                                                 */
  /* ------------------------------------------------------------------ */

  _build() {
    const root = document.createElement('div');
    root.className = 'vsdk';
    root.tabIndex = 0;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', this._t('player'));
    const a = (key) => escapeAttr(this._t(key));
    root.style.setProperty('--vsdk-accent', this.options.accentColor);
    const ar = this.options.aspectRatio;
    if (ar === 'auto' || ar === false) root.classList.add('vsdk--fill');
    else if (ar) root.style.aspectRatio = ar;

    root.innerHTML = `
      <video class="vsdk-video" data-ref="video" playsinline webkit-playsinline draggable="false"
        controlslist="nodownload noremoteplayback" disableremoteplayback x-webkit-airplay="deny"></video>
      <div class="vsdk-click" data-ref="click"></div>
      <div class="vsdk-top" data-ref="top" hidden></div>
      <div class="vsdk-spinner" aria-hidden="true"></div>
      <div class="vsdk-bezel" data-ref="bezel" aria-hidden="true"></div>
      <div class="vsdk-toast" data-ref="toast" aria-live="polite"></div>
      <button type="button" class="vsdk-big-play" data-ref="bigPlay" aria-label="${a('bigPlay')}">${icon('play')}</button>
      <div class="vsdk-gradient"></div>
      <div class="vsdk-controls" data-ref="controls">
        <div class="vsdk-progress" data-ref="progress" role="slider" tabindex="0" aria-label="${a('seek')}"
          aria-valuemin="0" aria-valuemax="0" aria-valuenow="0">
          <div class="vsdk-progress-track">
            <div class="vsdk-progress-buffered" data-ref="buffered"></div>
            <div class="vsdk-progress-hover" data-ref="hover"></div>
            <div class="vsdk-progress-played" data-ref="played"></div>
            <div class="vsdk-progress-markers" data-ref="markers"></div>
          </div>
          <div class="vsdk-progress-thumb" data-ref="thumb"></div>
          <div class="vsdk-progress-tooltip" data-ref="tooltip">
            <div class="vsdk-tooltip-chapter" data-ref="tooltipChapter"></div>
            <div data-ref="tooltipTime">0:00</div>
          </div>
        </div>
        <div class="vsdk-bar">
          <div class="vsdk-left">
            <button type="button" class="vsdk-btn" data-ref="play" aria-label="${a('play')}">${icon('play')}</button>
            <div class="vsdk-volume">
              <button type="button" class="vsdk-btn" data-ref="mute" aria-label="${a('mute')}">${icon('volumeUp')}</button>
              <div class="vsdk-volume-slider" data-ref="volumeSlider" role="slider" tabindex="0"
                aria-label="${a('volume')}" aria-valuemin="0" aria-valuemax="100">
                <div class="vsdk-volume-track" data-ref="volumeTrack">
                  <div class="vsdk-volume-fill" data-ref="volumeFill"></div>
                  <div class="vsdk-volume-knob" data-ref="volumeKnob"></div>
                </div>
              </div>
            </div>
            <div class="vsdk-time">
              <span data-ref="current">0:00</span><span class="vsdk-time-sep"> / </span><span data-ref="durationText">0:00</span><span class="vsdk-time-chapter" data-ref="chapterLabel"></span>
            </div>
          </div>
          <div class="vsdk-right">
            <button type="button" class="vsdk-btn" data-ref="cc" aria-label="${a('captions')}" aria-pressed="false" hidden>${icon('cc')}</button>
            <button type="button" class="vsdk-btn vsdk-btn--settings" data-ref="settings" aria-label="${a('settings')}" aria-haspopup="menu" aria-expanded="false">${icon('settings')}</button>
            <button type="button" class="vsdk-btn" data-ref="pip" aria-label="${a('pip')}" hidden>${icon('pip')}</button>
            <button type="button" class="vsdk-btn vsdk-btn--fullscreen" data-ref="fullscreen" aria-label="${a('fullscreen')}">${icon('fullscreen')}</button>
          </div>
        </div>
      </div>
      <div class="vsdk-menu" data-ref="menu" role="menu"></div>
      <div class="vsdk-menu vsdk-ctx" data-ref="ctx" role="menu"></div>`;

    this.el = {};
    root.querySelectorAll('[data-ref]').forEach((n) => (this.el[n.dataset.ref] = n));
    this.root = root;
    this.video = this.el.video;
    this.container.appendChild(root);

    this.el.pip.hidden = !(
      this.options.pip &&
      typeof document !== 'undefined' &&
      document.pictureInPictureEnabled
    );
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._cleanups.push(() => target.removeEventListener(type, fn, opts));
  }

  _bind() {
    const { el, video: v, root } = this;

    // Forward native events to subscribers.
    NATIVE_EVENTS.forEach((name) => this._on(v, name, (e) => this._emit(name, e)));

    // Internal state sync.
    this._on(v, 'play', () => this._syncPlayState());
    this._on(v, 'pause', () => this._syncPlayState());
    this._on(v, 'ended', () => this._syncPlayState());
    this._on(v, 'seeked', () => this._syncPlayState());
    this._on(v, 'timeupdate', () => this._syncProgress());
    this._on(v, 'durationchange', () => this._syncDuration());
    this._on(v, 'loadedmetadata', () => this._syncDuration());
    this._on(v, 'progress', () => this._syncBuffered());
    this._on(v, 'volumechange', () => this._syncVolume());
    this._on(v, 'waiting', () => root.classList.add('vsdk--loading'));
    ['playing', 'canplay', 'seeked', 'pause', 'error'].forEach((ev) =>
      this._on(v, ev, () => root.classList.remove('vsdk--loading'))
    );

    // Download protection: no native context menu, no dragging the media out.
    this._on(root, 'contextmenu', (e) => {
      e.preventDefault();
      if (el.menu.contains(e.target) || el.ctx.contains(e.target)) return;
      this._openContextMenu(e.clientX, e.clientY);
    });
    this._on(root, 'dragstart', (e) => e.preventDefault());

    // Clicking the video area.
    this._on(root, 'pointerdown', (e) => {
      this._suppressClick = false;
      const inMenus = el.menu.contains(e.target) || el.ctx.contains(e.target) || el.settings.contains(e.target);
      if (this._isMenuOpen() && !inMenus) {
        this._closeMenus();
        this._suppressClick = true;
      }
    }, true);
    this._on(el.click, 'pointerdown', (e) => {
      this._tapWasIdle = root.classList.contains('vsdk--idle');
      this._pointerType = e.pointerType;
    });
    this._on(el.click, 'click', () => {
      if (this._suppressClick) return;
      if (this._pointerType === 'touch' && this._tapWasIdle) return this._showControls();
      this.togglePlay();
    });
    this._on(el.click, 'dblclick', () => this.toggleFullscreen());
    this._on(document, 'pointerdown', (e) => {
      if (!root.contains(e.target)) this._closeMenus();
    });

    // Buttons.
    this._on(el.bigPlay, 'click', () => this.play());
    this._on(el.play, 'click', () => this.togglePlay());
    this._on(el.mute, 'click', () => this.toggleMute());
    this._on(el.cc, 'click', () => this.toggleCaptions());
    this._on(el.pip, 'click', () => this.togglePictureInPicture());
    this._on(el.fullscreen, 'click', () => this.toggleFullscreen());
    this._on(el.settings, 'click', () => {
      if (el.menu.classList.contains('vsdk-menu--open')) this._closeMenus();
      else this._openSettings();
    });

    this._bindProgress();
    this._bindVolume();

    // Auto-hide controls.
    this._on(root, 'pointermove', () => this._showControls());
    this._on(root, 'pointerleave', () => {
      if (!v.paused && !this._isMenuOpen() && !this._scrubbing) root.classList.add('vsdk--idle');
    });
    this._on(root, 'focusin', () => this._showControls());

    // Fullscreen.
    const onFs = () => {
      this._syncFullscreen();
      this._emit('fullscreenchange', { fullscreen: this.isFullscreen() });
    };
    this._on(document, 'fullscreenchange', onFs);
    this._on(document, 'webkitfullscreenchange', onFs);

    // Keyboard shortcuts.
    if (this.options.keyboard) {
      const target = this.options.keyboard === 'global' ? document : root;
      this._on(target, 'keydown', (e) => this._onKey(e));
    }
  }

  _bindProgress() {
    const { el, video: v, root } = this;
    const bar = el.progress;

    const timeAt = (clientX) => {
      const r = bar.getBoundingClientRect();
      return clamp((clientX - r.left) / r.width, 0, 1) * (v.duration || 0);
    };
    const hoverAt = (clientX) => {
      const r = bar.getBoundingClientRect();
      const x = clamp(clientX - r.left, 0, r.width);
      const t = (x / r.width) * (v.duration || 0);
      el.hover.style.width = `${(x / r.width) * 100}%`;
      el.tooltipTime.textContent = formatTime(t);
      const chapter = this._chapters[this._chapterIndexAt(t)];
      el.tooltipChapter.textContent = chapter ? chapter.title || '' : '';
      el.tooltipChapter.hidden = !chapter;
      const half = el.tooltip.offsetWidth / 2;
      el.tooltip.style.left = `${clamp(x, half, r.width - half)}px`;
    };

    this._on(bar, 'pointerdown', (e) => {
      if (e.button !== 0 || !v.duration) return;
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      this._scrubbing = true;
      this._resumeAfterScrub = !v.paused;
      root.classList.add('vsdk--scrubbing');
      v.pause();
      this._scrubTime = timeAt(e.clientX);
      v.currentTime = this._scrubTime;
      hoverAt(e.clientX);
      this._syncProgress();
    });
    this._on(bar, 'pointermove', (e) => {
      hoverAt(e.clientX);
      if (!this._scrubbing) return;
      this._scrubTime = timeAt(e.clientX);
      if (v.fastSeek) v.fastSeek(this._scrubTime);
      else v.currentTime = this._scrubTime;
      this._syncProgress();
    });
    const end = () => {
      if (!this._scrubbing) return;
      this._scrubbing = false;
      root.classList.remove('vsdk--scrubbing');
      v.currentTime = this._scrubTime;
      if (this._resumeAfterScrub) this.play();
      this._showControls();
    };
    this._on(bar, 'pointerup', end);
    this._on(bar, 'pointercancel', end);
    this._on(bar, 'pointerleave', () => {
      if (!this._scrubbing) el.hover.style.width = '0';
    });
  }

  _bindVolume() {
    const { el, video: v, root } = this;
    const slider = el.volumeSlider;
    let dragging = false;

    const setFromX = (clientX) => {
      const r = el.volumeTrack.getBoundingClientRect();
      const ratio = clamp((clientX - r.left) / r.width, 0, 1);
      v.volume = ratio;
      if (ratio > 0) v.muted = false;
    };

    this._on(slider, 'pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      slider.setPointerCapture(e.pointerId);
      dragging = true;
      root.classList.add('vsdk--volume-drag');
      setFromX(e.clientX);
    });
    this._on(slider, 'pointermove', (e) => dragging && setFromX(e.clientX));
    const end = () => {
      dragging = false;
      root.classList.remove('vsdk--volume-drag');
    };
    this._on(slider, 'pointerup', end);
    this._on(slider, 'pointercancel', end);
    this._on(slider, 'keydown', (e) => {
      const step = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[e.key];
      if (step == null) return;
      e.preventDefault();
      e.stopPropagation();
      this.setVolume((v.muted ? 0 : v.volume) + step);
    });
  }

  _onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    // Let focused buttons handle their own activation keys.
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;

    const v = this.video;
    const rates = this.options.playbackRates;
    switch (e.key) {
      case ' ':
      case 'k':
      case 'K':
        this.togglePlay();
        break;
      case 'j':
      case 'J':
        this.seekBy(-10);
        this._toast(this._t('back10'));
        break;
      case 'l':
      case 'L':
        this.seekBy(10);
        this._toast(this._t('forward10'));
        break;
      case 'ArrowLeft':
        this.seekBy(-5);
        this._bezel('rewind');
        break;
      case 'ArrowRight':
        this.seekBy(5);
        this._bezel('forward');
        break;
      case 'ArrowUp':
      case 'ArrowDown': {
        const cur = v.muted ? 0 : v.volume;
        this.setVolume(cur + (e.key === 'ArrowUp' ? 0.05 : -0.05));
        this._toast(`${Math.round((v.muted ? 0 : v.volume) * 100)}%`);
        break;
      }
      case 'm':
      case 'M':
        this.toggleMute();
        break;
      case 'f':
      case 'F':
        this.toggleFullscreen();
        break;
      case 'c':
      case 'C':
        this.toggleCaptions();
        break;
      case 'Home':
        this.seek(0);
        break;
      case 'End':
        this.seek(v.duration);
        break;
      case '<':
      case '>': {
        const i = rates.indexOf(v.playbackRate);
        const next = rates[clamp((i < 0 ? rates.indexOf(1) : i) + (e.key === '>' ? 1 : -1), 0, rates.length - 1)];
        if (next != null) {
          this.setPlaybackRate(next);
          this._toast(`${next}x`);
        }
        break;
      }
      case 'Escape':
        if (!this._isMenuOpen()) return;
        this._closeMenus();
        break;
      default:
        if (/^[0-9]$/.test(e.key) && v.duration) {
          this.seek((v.duration * Number(e.key)) / 10);
          break;
        }
        return;
    }
    e.preventDefault();
    this._showControls();
  }

  /* ------------------------------------------------------------------ */
  /* Media loading                                                       */
  /* ------------------------------------------------------------------ */

  _defaultSourceIndex() {
    const i = this._sources.findIndex((s) => s.default);
    return i >= 0 ? i : 0;
  }

  _loadSource(index, { time = 0, play = false, autoplay = false } = {}) {
    const source = this._sources[index];
    this._sourceIndex = index;
    const v = this.video;
    if (!source) {
      v.removeAttribute('src');
      v.load();
      return;
    }
    const rate = v.defaultPlaybackRate || 1;
    v.src = source.src;
    v.addEventListener(
      'loadedmetadata',
      () => {
        if (time) v.currentTime = time;
        v.playbackRate = rate;
        this.setCaptions(this._activeTrack);
        if (play) this.play();
        else if (autoplay) this._autoplay();
      },
      { once: true }
    );
  }

  _autoplay() {
    const v = this.video;
    const p = v.play();
    if (!p) return;
    p.catch((err) => {
      // Browsers block autoplay with sound; retry muted, like YouTube.
      if (err && err.name === 'NotAllowedError' && !v.muted) {
        v.muted = true;
        v.play().catch(() => {});
      }
    });
  }

  _setTracks(tracks) {
    this.video.querySelectorAll('track').forEach((t) => t.remove());
    this._tracks = (tracks || []).filter((t) => t && t.src);
    this._tracks.forEach((t) => {
      this.video.appendChild(
        h('track', { kind: t.kind || 'subtitles', src: t.src, srclang: t.srclang, label: t.label || t.srclang })
      );
    });
    this.el.cc.hidden = !this._tracks.length;
    this.setCaptions(this._tracks.findIndex((t) => t.default));
  }

  /* ------------------------------------------------------------------ */
  /* UI state                                                            */
  /* ------------------------------------------------------------------ */

  _syncPlayState() {
    const { video: v, el, root } = this;
    const state = v.ended ? 'replay' : v.paused ? 'play' : 'pause';
    el.play.innerHTML = icon(state);
    el.play.setAttribute('aria-label', this._t(state));
    root.classList.toggle('vsdk--paused', v.paused);
    if (!v.paused) root.classList.add('vsdk--started');
    this._showControls();
  }

  _syncProgress() {
    const { video: v, el } = this;
    const d = v.duration || 0;
    const t = this._scrubbing ? this._scrubTime : v.currentTime;
    const pct = d ? (t / d) * 100 : 0;
    el.played.style.width = `${pct}%`;
    el.thumb.style.left = `${pct}%`;
    el.current.textContent = formatTime(t);
    el.progress.setAttribute('aria-valuenow', String(Math.floor(t)));
    el.progress.setAttribute('aria-valuetext', this._t('seekPosition', { current: formatTime(t), duration: formatTime(d) }));
    this._syncBuffered();
    this._syncChapter(t);
  }

  _syncChapter(time) {
    if (!this._chapters) return;
    const index = this._chapterIndexAt(time);
    if (index === this._chapterIndex) return;
    this._chapterIndex = index;
    const chapter = this._chapters[index] || null;
    this.el.chapterLabel.textContent = chapter && chapter.title ? ` • ${chapter.title}` : '';
    this._emit('chapterchange', { index, chapter });
  }

  _syncBuffered() {
    const { video: v, el } = this;
    const d = v.duration;
    if (!d) return (el.buffered.style.width = '0');
    const b = v.buffered;
    let end = 0;
    for (let i = 0; i < b.length; i++) {
      if (b.start(i) <= v.currentTime + 0.5) end = Math.max(end, b.end(i));
    }
    el.buffered.style.width = `${(end / d) * 100}%`;
  }

  _syncDuration() {
    const d = this.video.duration;
    this.el.durationText.textContent = formatTime(d);
    this.el.progress.setAttribute('aria-valuemax', String(Math.floor(d || 0)));
    this._renderChapterMarkers();
    this._syncProgress();
  }

  _syncVolume() {
    const { video: v, el } = this;
    if (v.volume > 0) this._lastVolume = v.volume;
    const level = v.muted ? 0 : v.volume;
    el.volumeFill.style.width = `${level * 100}%`;
    el.volumeKnob.style.left = `${level * 100}%`;
    el.volumeSlider.setAttribute('aria-valuenow', String(Math.round(level * 100)));
    el.mute.innerHTML = icon(level === 0 ? 'volumeOff' : level < 0.5 ? 'volumeDown' : 'volumeUp');
    el.mute.setAttribute('aria-label', this._t(level === 0 ? 'unmute' : 'mute'));
  }

  _syncFullscreen() {
    const fs = this.isFullscreen();
    this.root.classList.toggle('vsdk--fullscreen', fs);
    this.el.fullscreen.innerHTML = icon(fs ? 'fullscreenExit' : 'fullscreen');
    this.el.fullscreen.setAttribute('aria-label', this._t(fs ? 'exitFullscreen' : 'fullscreen'));
  }

  _showControls() {
    const root = this.root;
    root.classList.remove('vsdk--idle');
    clearTimeout(this._timers.idle);
    if (this.video.paused || this._isMenuOpen() || this._scrubbing) return;
    this._timers.idle = setTimeout(() => root.classList.add('vsdk--idle'), this.options.autoHideDelay);
  }

  _bezel(name) {
    const b = this.el.bezel;
    b.innerHTML = icon(name);
    b.classList.remove('vsdk-bezel--animate');
    void b.offsetWidth; // restart the animation
    b.classList.add('vsdk-bezel--animate');
  }

  _toast(text) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.add('vsdk-toast--show');
    clearTimeout(this._timers.toast);
    this._timers.toast = setTimeout(() => t.classList.remove('vsdk-toast--show'), 800);
  }

  /* ------------------------------------------------------------------ */
  /* Menus                                                               */
  /* ------------------------------------------------------------------ */

  _isMenuOpen() {
    return this.el.menu.classList.contains('vsdk-menu--open') || this.el.ctx.classList.contains('vsdk-menu--open');
  }

  _closeMenus() {
    const was = this._isMenuOpen();
    this.el.menu.classList.remove('vsdk-menu--open');
    this.el.ctx.classList.remove('vsdk-menu--open');
    this.el.settings.setAttribute('aria-expanded', 'false');
    this.root.classList.remove('vsdk--menu-open');
    this._menuView = null;
    if (was) this._showControls();
    return was;
  }

  _refreshOpenMenu() {
    if (this._menuView) this._renderSettings(this._menuView);
  }

  _openSettings() {
    this.el.ctx.classList.remove('vsdk-menu--open');
    this.el.menu.classList.add('vsdk-menu--open');
    this.el.settings.setAttribute('aria-expanded', 'true');
    this.root.classList.add('vsdk--menu-open');
    this._renderSettings('main');
    this._showControls();
  }

  _menuItem({ iconName, label, value, chevron, trailing, role = 'menuitem', checked, onClick }) {
    return h(
      'button',
      {
        type: 'button',
        class: 'vsdk-menu-item',
        role,
        'aria-checked': checked == null ? null : String(checked),
        onClick: (e) => {
          e.stopPropagation();
          onClick();
        },
      },
      [
        h('span', { class: 'vsdk-menu-icon', html: iconName ? icon(iconName) : '' }),
        h('span', { class: 'vsdk-menu-label' }, label),
        value != null ? h('span', { class: 'vsdk-menu-value' }, value) : null,
        trailing || null,
        chevron ? h('span', { class: 'vsdk-menu-chevron', html: icon('chevronRight') }) : null,
      ]
    );
  }

  _renderSettings(view) {
    const menu = this.el.menu;
    const v = this.video;
    this._menuView = view;
    menu.textContent = '';

    if (view === 'main') {
      const items = [];
      if (this._qualityLevels) {
        items.push(this._menuItem({
          iconName: 'tune', label: this._t('quality'), value: this._qualityLevelLabel(false), chevron: true,
          onClick: () => this._renderSettings('quality'),
        }));
      } else if (this._sources.length > 1) {
        items.push(this._menuItem({
          iconName: 'tune', label: this._t('quality'), value: this.quality?.label, chevron: true,
          onClick: () => this._renderSettings('quality'),
        }));
      }
      if (this._tracks.length) {
        const t = this._tracks[this._activeTrack];
        items.push(this._menuItem({
          iconName: 'cc', label: this._t('subtitles'), value: t ? t.label || t.srclang : this._t('off'), chevron: true,
          onClick: () => this._renderSettings('captions'),
        }));
      }
      items.push(this._menuItem({
        iconName: 'speed', label: this._t('speed'), value: this._rateLabel(v.playbackRate), chevron: true,
        onClick: () => this._renderSettings('speed'),
      }));
      items.push(this._menuItem({
        iconName: 'loop', label: this._t('loop'), role: 'menuitemcheckbox', checked: v.loop,
        trailing: h('span', { class: `vsdk-switch${v.loop ? ' vsdk-switch--on' : ''}` }),
        onClick: () => this.toggleLoop(),
      }));
      menu.append(...items);
      return;
    }

    const radio = (label, selected, onPick) =>
      this._menuItem({
        iconName: selected ? 'check' : null, label, role: 'menuitemradio', checked: selected,
        onClick: () => { onPick(); this._renderSettings('main'); },
      });

    const titles = { speed: this._t('speed'), quality: this._t('quality'), captions: this._t('subtitles') };
    menu.append(
      this._menuItem({
        iconName: 'chevronLeft', label: titles[view],
        onClick: () => this._renderSettings('main'),
      })
    );
    menu.lastChild.classList.add('vsdk-menu-header');

    if (view === 'speed') {
      this.options.playbackRates.forEach((r) =>
        menu.append(radio(this._rateLabel(r), v.playbackRate === r, () => this.setPlaybackRate(r)))
      );
    } else if (view === 'quality' && this._qualityLevels) {
      const q = this._qualityLevels;
      q.levels.forEach((l) =>
        menu.append(radio(l.label, q.current === l.id, () => this._selectQualityLevel(l.id)))
      );
      menu.append(radio(this._qualityLevelLabel(true), q.current == null, () => this._selectQualityLevel(null)));
    } else if (view === 'quality') {
      this._sources.forEach((s, i) =>
        menu.append(radio(s.label, i === this._sourceIndex, () => this.setQuality(i)))
      );
    } else if (view === 'captions') {
      menu.append(radio(this._t('off'), this._activeTrack < 0, () => this.setCaptions(-1)));
      this._tracks.forEach((t, i) =>
        menu.append(radio(t.label || t.srclang, i === this._activeTrack, () => this.setCaptions(i)))
      );
    }
  }

  _openContextMenu(clientX, clientY) {
    const { ctx, menu } = this.el;
    menu.classList.remove('vsdk-menu--open');
    this._menuView = null;
    ctx.textContent = '';
    ctx.append(
      this._menuItem({
        iconName: 'loop', label: this._t('loop'), role: 'menuitemcheckbox', checked: this.video.loop,
        trailing: this.video.loop ? h('span', { class: 'vsdk-menu-check', html: icon('check') }) : null,
        onClick: () => { this.toggleLoop(); this._closeMenus(); },
      })
    );
    (this.options.contextMenu || []).forEach((item) =>
      ctx.append(this._menuItem({
        iconName: item.icon, label: item.label,
        onClick: () => { this._closeMenus(); item.onClick?.(this); },
      }))
    );
    ctx.classList.add('vsdk-menu--open');
    this.root.classList.add('vsdk--menu-open');

    const r = this.root.getBoundingClientRect();
    ctx.style.left = `${clamp(clientX - r.left, 0, Math.max(0, r.width - ctx.offsetWidth))}px`;
    ctx.style.top = `${clamp(clientY - r.top, 0, Math.max(0, r.height - ctx.offsetHeight))}px`;
    this._showControls();
  }

  _emit(event, data) {
    this._listeners.get(event)?.forEach((fn) => {
      try {
        fn(data, this);
      } catch (err) {
        console.error(`[vsdk-player] error in "${event}" listener`, err);
      }
    });
  }
}
