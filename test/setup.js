// jsdom has <video> without playback. Give it just enough state for the
// player: play/pause that flip `paused` and fire their events, a settable
// duration, and a no-op load.
import { afterEach } from 'vitest';

const proto = window.HTMLMediaElement.prototype;
Object.defineProperty(proto, 'paused', { configurable: true, get() { return this._paused ?? true; } });
Object.defineProperty(proto, 'duration', { configurable: true, get() { return this._duration ?? NaN; } });
proto.play = function play() {
  this._paused = false;
  this.dispatchEvent(new Event('play'));
  return Promise.resolve();
};
proto.pause = function pause() {
  this._paused = true;
  this.dispatchEvent(new Event('pause'));
};
proto.load = function load() {};

/** Pretend metadata arrived: sets duration and fires the events the player listens to. */
globalThis.loadMetadata = (video, duration = 100) => {
  video._duration = duration;
  video.dispatchEvent(new Event('loadedmetadata'));
  video.dispatchEvent(new Event('durationchange'));
};

afterEach(() => {
  document.body.innerHTML = '';
});
