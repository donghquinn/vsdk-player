import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VideoPlayer, DEFAULT_LABELS, formatTime } from '../src/index.js';

let host;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});

const $ = (p, sel) => p.element.querySelector(sel);
const menuTexts = (p) => [...p.element.querySelectorAll('.vsdk-menu:not(.vsdk-ctx) .vsdk-menu-item')].map((b) => b.textContent.trim());
const clickMenu = (p, text) =>
  [...p.element.querySelectorAll('.vsdk-menu:not(.vsdk-ctx) .vsdk-menu-item')].find((b) => b.textContent.trim().startsWith(text)).click();
const key = (p, k, init = {}) => p.element.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
const rightClick = (p) => {
  const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 });
  $(p, '.vsdk-click').dispatchEvent(e);
  return e;
};

describe('formatTime', () => {
  it.each([
    [0, '0:00'], [5, '0:05'], [65, '1:05'], [3600, '1:00:00'], [3725, '1:02:05'], [NaN, '0:00'], [-3, '0:00'], [Infinity, '0:00'],
  ])('formatTime(%s) = %s', (s, want) => expect(formatTime(s)).toBe(want));
});

describe('mounting', () => {
  it('mounts into an element or selector, injects styles once, destroys cleanly', () => {
    host.id = 'p';
    const a = new VideoPlayer('#p', { src: '/a.mp4' });
    const b = new VideoPlayer(host, { src: '/b.mp4' });
    expect(host.querySelectorAll('.vsdk')).toHaveLength(2);
    expect(document.querySelectorAll('#vsdk-styles')).toHaveLength(1);
    expect(a.video.getAttribute('src')).toBe('/a.mp4');
    a.destroy();
    b.destroy();
    expect(host.querySelector('.vsdk')).toBeNull();
  });

  it('throws on a missing container', () => {
    expect(() => new VideoPlayer('#nope')).toThrow(/container/);
  });

  it('removes its document listeners on destroy', () => {
    const p = new VideoPlayer(host);
    const spy = vi.spyOn(document, 'removeEventListener');
    p.destroy();
    expect(spy.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(['pointerdown', 'fullscreenchange']));
    spy.mockRestore();
  });

  it('loads no source without src, so a streaming library can attach', () => {
    const p = new VideoPlayer(host);
    expect(p.video.hasAttribute('src')).toBe(false);
  });

  it('emits ready once, after construction', async () => {
    const p = new VideoPlayer(host);
    const ready = vi.fn();
    p.on('ready', ready);
    await Promise.resolve();
    expect(ready).toHaveBeenCalledTimes(1);
  });
});

describe('no download routes', () => {
  it('has no native controls and sets nodownload', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    expect(p.video.hasAttribute('controls')).toBe(false);
    expect(p.video.getAttribute('controlslist')).toContain('nodownload');
    expect(p.video.getAttribute('draggable')).toBe('false');
  });

  it('blocks the browser context menu and shows its own, without save/copy entries', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    expect(rightClick(p).defaultPrevented).toBe(true);
    const ctx = $(p, '.vsdk-ctx');
    expect(ctx.classList.contains('vsdk-menu--open')).toBe(true);
    expect(ctx.textContent).not.toMatch(/download|save|copy/i);
  });

  it('blocks dragging the media out', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    const e = new Event('dragstart', { bubbles: true, cancelable: true });
    p.video.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('playback controls', () => {
  it('togglePlay plays and pauses, and the button follows', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    p.togglePlay();
    expect(p.paused).toBe(false);
    expect(p.element.classList.contains('vsdk--started')).toBe(true);
    expect($(p, '[data-ref=play]').getAttribute('aria-label')).toBe('Pause (k)');
    p.togglePlay();
    expect(p.paused).toBe(true);
  });

  it('seek clamps to the duration', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    loadMetadata(p.video, 60);
    p.seek(90);
    expect(p.currentTime).toBe(60);
    p.seek(-5);
    expect(p.currentTime).toBe(0);
    p.seekBy(10);
    expect(p.currentTime).toBe(10);
  });

  it('volume and mute', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    p.setVolume(1.7);
    expect(p.volume).toBe(1);
    p.setVolume(0.4);
    p.toggleMute();
    expect(p.muted).toBe(true);
    p.toggleMute();
    expect(p.muted).toBe(false);
    expect(p.volume).toBe(0.4);
  });

  it('keyboard: k plays, j/l seek 10s, arrows 5s, digits jump, m mutes, > speeds up', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    loadMetadata(p.video, 100);
    key(p, 'k');
    expect(p.paused).toBe(false);
    key(p, 'l');
    expect(p.currentTime).toBe(10);
    key(p, 'ArrowLeft');
    expect(p.currentTime).toBe(5);
    key(p, '5');
    expect(p.currentTime).toBe(50);
    key(p, 'm');
    expect(p.muted).toBe(true);
    key(p, '>');
    expect(p.playbackRate).toBe(1.25);
  });

  it('keyboard ignores modified keys and can be turned off', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    key(p, 'k', { metaKey: true });
    expect(p.paused).toBe(true);
    const q = new VideoPlayer(host, { src: '/a.mp4', keyboard: false });
    key(q, 'k');
    expect(q.paused).toBe(true);
  });
});

describe('loop', () => {
  it('setLoop emits loopchange once per change', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    const fn = vi.fn();
    p.on('loopchange', fn);
    p.setLoop(true);
    p.setLoop(true);
    expect(p.loop).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0]).toEqual({ loop: true });
  });

  it('toggles from the right-click menu and the settings menu', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    rightClick(p);
    $(p, '.vsdk-ctx .vsdk-menu-item').click();
    expect(p.loop).toBe(true);
    $(p, '[data-ref=settings]').click();
    clickMenu(p, 'Loop');
    expect(p.loop).toBe(false);
  });
});

describe('settings menu', () => {
  it('changes playback speed', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    $(p, '[data-ref=settings]').click();
    clickMenu(p, 'Playback speed');
    clickMenu(p, '1.5');
    expect(p.playbackRate).toBe(1.5);
    expect(menuTexts(p)).toContain('Playback speed1.5');
  });

  it('shows Quality for several sources and switches, keeping position', () => {
    const p = new VideoPlayer(host, { sources: [{ src: '/hd.mp4', label: '1080p' }, { src: '/sd.mp4', label: '480p' }] });
    loadMetadata(p.video, 100);
    p.seek(30);
    const changed = vi.fn();
    p.on('qualitychange', changed);
    $(p, '[data-ref=settings]').click();
    clickMenu(p, 'Quality');
    clickMenu(p, '480p');
    expect(p.video.getAttribute('src')).toBe('/sd.mp4');
    expect(changed.mock.calls[0][0]).toMatchObject({ index: 1, source: { label: '480p' } });
    loadMetadata(p.video, 100);
    expect(p.currentTime).toBe(30);
  });

  it('hides Quality with one source', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    $(p, '[data-ref=settings]').click();
    expect(menuTexts(p).some((t) => t.startsWith('Quality'))).toBe(false);
  });

  it('closes on an outside pointerdown', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    $(p, '[data-ref=settings]').click();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect($(p, '.vsdk-menu').classList.contains('vsdk-menu--open')).toBe(false);
  });
});

describe('streaming quality levels', () => {
  it('lists levels with Auto, reports picks, and shows the playing level', () => {
    const p = new VideoPlayer(host);
    const onSelect = vi.fn();
    p.setQualityLevels([{ id: 2, label: '1080p' }, { id: 1, label: '720p' }], { onSelect });
    p.setPlayingQuality(1);
    $(p, '[data-ref=settings]').click();
    expect(menuTexts(p)).toContain('QualityAuto (720p)');
    clickMenu(p, 'Quality');
    expect(menuTexts(p).slice(1)).toEqual(['1080p', '720p', 'Auto (720p)']);
    clickMenu(p, '1080p');
    expect(onSelect).toHaveBeenLastCalledWith(2);
    clickMenu(p, 'Quality');
    clickMenu(p, 'Auto');
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('setQualityLevels(null) and setSource remove them', () => {
    const p = new VideoPlayer(host);
    p.setQualityLevels([{ id: 1, label: '720p' }, { id: 0, label: '360p' }]);
    p.setSource('/a.mp4');
    $(p, '[data-ref=settings]').click();
    expect(menuTexts(p).some((t) => t.startsWith('Quality'))).toBe(false);
  });
});

describe('chapters', () => {
  it('draws markers, names the current chapter and emits chapterchange', () => {
    const p = new VideoPlayer(host, {
      src: '/a.mp4',
      chapters: [{ start: 40, title: 'Middle' }, { start: 0, title: 'Intro' }],
    });
    const fn = vi.fn();
    p.on('chapterchange', fn);
    loadMetadata(p.video, 100);
    expect(p.element.querySelectorAll('.vsdk-progress-marker')).toHaveLength(1);
    expect($(p, '.vsdk-progress-marker').style.left).toBe('40%');
    p.video.currentTime = 50;
    p.video.dispatchEvent(new Event('timeupdate'));
    expect(p.currentChapter.title).toBe('Middle');
    expect($(p, '.vsdk-time-chapter').textContent).toBe(' • Middle');
    expect(fn).toHaveBeenLastCalledWith({ index: 1, chapter: expect.objectContaining({ title: 'Middle' }) }, p);
  });
});

describe('fullscreenTarget', () => {
  it('makes the target full screen instead of the player', () => {
    const frame = document.createElement('div');
    document.body.append(frame);
    frame.requestFullscreen = vi.fn(() => Promise.resolve());
    const p = new VideoPlayer(host, { fullscreenTarget: () => frame });
    p.toggleFullscreen();
    expect(frame.requestFullscreen).toHaveBeenCalled();
  });
});

describe('labels', () => {
  it('defaults to English and lists every key', () => {
    const p = new VideoPlayer(host);
    expect(p.element.getAttribute('aria-label')).toBe(DEFAULT_LABELS.player);
    expect(Object.keys(DEFAULT_LABELS)).toHaveLength(25);
  });

  it('replaces texts, fills placeholders, falls back per key', () => {
    const p = new VideoPlayer(host, {
      labels: { player: '동영상 플레이어', speed: '재생 속도', normalSpeed: '보통', quality: '화질', autoQuality: '자동 ({quality})', back10: '« 10초' },
    });
    expect(p.element.getAttribute('aria-label')).toBe('동영상 플레이어');
    expect($(p, '[data-ref=volumeSlider]').getAttribute('aria-label')).toBe('Volume');
    p.setQualityLevels([{ id: 1, label: '720p' }, { id: 0, label: '360p' }]);
    p.setPlayingQuality(1);
    $(p, '[data-ref=settings]').click();
    expect(menuTexts(p)).toEqual(expect.arrayContaining(['화질자동 (720p)', '재생 속도보통']));
    key(p, 'j');
    expect($(p, '.vsdk-toast').textContent).toBe('« 10초');
  });

  it('escapes labels in attributes', () => {
    const p = new VideoPlayer(host, { labels: { bigPlay: 'Say "hi" <b>x</b>' } });
    expect($(p, '.vsdk-big-play').getAttribute('aria-label')).toBe('Say "hi" <b>x</b>');
    expect($(p, '.vsdk-big-play b')).toBeNull();
  });

  it('renders titles and menu labels as text, not HTML', () => {
    const p = new VideoPlayer(host, { title: '<img src=x onerror=alert(1)>', sources: [{ src: '/a', label: '<i>hd</i>' }, { src: '/b', label: 'sd' }] });
    expect($(p, '.vsdk-top img')).toBeNull();
    $(p, '[data-ref=settings]').click();
    expect(p.element.querySelector('.vsdk-menu i')).toBeNull();
  });
});

describe('events', () => {
  it('on returns an unsubscribe function; a throwing listener does not break others', () => {
    const p = new VideoPlayer(host, { src: '/a.mp4' });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = vi.fn(() => { throw new Error('boom'); });
    const good = vi.fn();
    p.on('play', bad);
    const off = p.on('play', good);
    p.play();
    expect(good).toHaveBeenCalledTimes(1);
    off();
    p.pause();
    p.play();
    expect(good).toHaveBeenCalledTimes(1);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
