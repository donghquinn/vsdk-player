# vsdk-player

A YouTube-style HTML5 video player for **vanilla JS** and **React**. No runtime dependencies; styles are injected automatically.

- **YouTube-like UI:** red progress bar with buffered range, hover preview and time tooltip, big play button, expanding volume slider, auto-hiding controls, settings menu (quality, subtitles, speed, loop), center play/pause animation, loading spinner
- **Keyboard shortcuts:** `Space`/`K` play · `J`/`L` ±10s · `←`/`→` ±5s · `↑`/`↓` volume · `M` mute · `F` fullscreen · `C` captions · `<`/`>` speed · `0`–`9` jump to 0–90% · `Home`/`End`
- Double-click for fullscreen, picture-in-picture, multiple quality sources, WebVTT captions
- **Chapters:** segmented progress bar, chapter name in the hover tooltip and time display
- **Streaming:** plays DASH/HLS through your streaming library (dash.js, hls.js), with its qualities in the Quality menu
- **No download options:** no native controls, `controlslist="nodownload"`, the browser's right-click menu ("Save video as…", "Copy video address") is replaced by the player's own, and the video can't be dragged out
- **Loop playback:** settings menu, right-click menu, `loop` option, or `player.setLoop(true)`

> **Note:** This removes the browser's *built-in* download routes. It can't stop a determined user: the video URL still shows up in DevTools and network logs. For real protection, use signed or expiring URLs, HLS/DASH with DRM, or both.

## Install

```bash
npm install vsdk-player
# or
pnpm add vsdk-player
```

React is an optional peer dependency (17 or later); the vanilla player needs nothing else.

## React

```jsx
import { useRef } from 'react';
import { VideoPlayer } from 'vsdk-player/react';

function App() {
  const player = useRef(null); // the core player instance (see API)

  return (
    <>
      <VideoPlayer
        ref={player}
        title="My video"
        poster="/poster.jpg"
        sources={[
          { src: '/video-1080.mp4', label: '1080p', default: true },
          { src: '/video-480.mp4', label: '480p' },
        ]}
        tracks={[{ src: '/en.vtt', srclang: 'en', label: 'English' }]}
        chapters={[
          { start: 0, title: 'Intro' },
          { start: 42, title: 'Getting started' },
        ]}
        loop
        onEnded={() => console.log('done')}
      />
      <button onClick={() => player.current.seek(30)}>Go to 0:30</button>
    </>
  );
}
```

- Every [option](#options) is a prop. `className` and `style` go on the wrapping `<div>`.
- `src`, `sources`, `poster`, `title`, `loop` and `chapters` update live. Other props are read when the component mounts; to re-create the player with new ones, change its `key`.
- Events are `on` + the event name in camelCase: `onPlay`, `onTimeUpdate`, `onLoopChange`, `onChapterChange`, … (see [Events](#events)).

## Vanilla JS

```js
import { VideoPlayer } from 'vsdk-player';

const player = new VideoPlayer('#player', {
  src: '/video.mp4',
  title: 'My video',
  loop: true,
});

player.on('timeupdate', () => console.log(player.currentTime));
player.destroy(); // when done: removes the player and its listeners
```

The first argument is an element or a CSS selector; the player is appended inside it.

## Plain `<script>` tag (no bundler)

The package ships a single-file build that sets `window.VsdkPlayer`:

```html
<div id="player"></div>
<script src="https://unpkg.com/vsdk-player/dist/vsdk-player.min.js"></script>
<script>
  const player = new VsdkPlayer.VideoPlayer('#player', { src: '/video.mp4' });
</script>
```

You can also copy `dist/vsdk-player.min.js` from the package and serve it yourself. It is also exported as `vsdk-player/standalone`.

## DASH / HLS

Give the player no `src` and let your streaming library play into `player.video`. If you pass the library's qualities to `setQualityLevels`, the gear menu shows them, with an "Auto (720p)" entry:

```js
const player = new VideoPlayer('#player'); // no src: the player never loads one
const dash = dashjs.MediaPlayer().create();
dash.initialize(player.video, '/manifest.mpd', false);

dash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
  const levels = dash.getBitrateInfoListFor('video')
    .map((b) => ({ id: b.qualityIndex, label: `${b.height}p` }))
    .reverse(); // best first
  player.setQualityLevels(levels, {
    onSelect(id) { // null = Auto
      dash.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: id === null } } } });
      if (id !== null) dash.setQualityFor('video', id, true);
    },
  });
});
dash.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED, (e) => {
  if (e.mediaType === 'video') player.setPlayingQuality(e.newQuality);
});
```

When you switch streams, call `dash.reset()` before `player.destroy()`.

## Options

| Option | Default | Description |
| --- | --- | --- |
| `src` | `null` | URL, `{ src, label }`, or an array of either |
| `sources` | `null` | `[{ src, label, default? }]`. More than one shows the Quality menu |
| `poster` | `''` | Poster image |
| `title` | `''` | Title shown in the top bar while the controls are visible |
| `autoplay` | `false` | Falls back to muted autoplay if the browser blocks sound |
| `muted` | `false` | |
| `volume` | `1` | `0`–`1` |
| `startTime` | `0` | Seconds to start from |
| `loop` | `false` | Play repeatedly |
| `playbackRates` | `[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]` | Speeds in the menu |
| `tracks` | `[]` | `[{ src, srclang, label, kind?, default? }]` WebVTT captions |
| `chapters` | `[]` | `[{ start, title }]`, `start` in seconds |
| `keyboard` | `true` | `true` = when the player has focus, `'global'` = anywhere on the page (not in inputs), `false` = off |
| `pip` | `true` | Picture-in-picture button, where the browser supports it |
| `accentColor` | `'#f00'` | Progress bar, big play button and highlights |
| `aspectRatio` | `'16 / 9'` | Any CSS aspect ratio, or `'auto'` to fill the container's height |
| `autoHideDelay` | `2500` | Ms of inactivity before the controls hide during playback |
| `crossOrigin` | `null` | `'anonymous'` or `'use-credentials'`; needed when captions come from another origin |
| `preload` | `'metadata'` | `'none'`, `'metadata'` or `'auto'` |
| `contextMenu` | `[]` | Extra right-click items: `[{ label, onClick(player) }]` |
| `fullscreenTarget` | `null` | Element (or `() => element`) that goes full screen instead of the player, e.g. a frame that also holds a playlist |
| `labels` | `{}` | Texts of the controls, to translate them (see [Localization](#localization)) |

## Localization

Every text the controls show or announce to screen readers comes from `labels`. Pass the ones you want to replace; the rest stay English. `{name}` placeholders are filled in.

```js
new VideoPlayer('#player', {
  src: '/video.mp4',
  labels: {
    player: '동영상 플레이어', bigPlay: '재생', play: '재생(k)', pause: '일시정지(k)', replay: '다시 보기',
    mute: '음소거(m)', unmute: '음소거 해제(m)', volume: '볼륨',
    seek: '탐색', seekPosition: '{duration} 중 {current}',
    captions: '자막(c)', settings: '설정', pip: 'PIP 모드',
    fullscreen: '전체 화면(f)', exitFullscreen: '전체 화면 종료(f)',
    quality: '화질', subtitles: '자막', speed: '재생 속도', normalSpeed: '보통',
    loop: '반복 재생', off: '사용 안함', auto: '자동', autoQuality: '자동 ({quality})',
    back10: '« 10초', forward10: '10초 »',
  },
});
```

`DEFAULT_LABELS` (exported, and on `window.VsdkPlayer`) lists every key with its English text.

## API

**Playback:** `play()` `pause()` `togglePlay()` `seek(seconds)` `seekBy(seconds)` `setPlaybackRate(rate)` `setLoop(bool)` `toggleLoop()`

**Volume:** `setVolume(0–1)` `setMuted(bool)` `toggleMute()`

**Media:** `setSource(src, { autoplay, startTime })` `setPoster(url)` `setTitle(text)` `setQuality(index)` `setCaptions(index | -1)` `toggleCaptions()` `setChapters(list)`

**Streaming:** `setQualityLevels(levels | null, { current, onSelect })` `setPlayingQuality(id)` (see [DASH / HLS](#dash--hls))

**Screen:** `toggleFullscreen()` `isFullscreen()` `togglePictureInPicture()`

**Events:** `on(event, fn)` returns an unsubscribe function · `off(event, fn)`

**Lifecycle:** `destroy()`

**Read-only:** `currentTime` `duration` `paused` `ended` `volume` `muted` `loop` `playbackRate` `quality` `chapters` `currentChapter` `element` (the player's root) `video` (its `<video>`)

## Events

Handlers get `(data, player)`.

| Event | `data` |
| --- | --- |
| `play`, `pause`, `playing`, `ended`, `timeupdate`, `durationchange`, `loadedmetadata`, `volumechange`, `ratechange`, `seeking`, `seeked`, `waiting`, `canplay`, `progress`, `error` | The native DOM `Event` |
| `ready` | `{ player }`, once, right after construction |
| `playerror` | The error from `video.play()` (other than an aborted play) |
| `fullscreenchange` | `{ fullscreen }` |
| `loopchange` | `{ loop }` |
| `qualitychange` | `{ index, source }` for `sources`; `{ id, level }` for streaming levels |
| `captionschange` | `{ index, track }` (`index` is `-1` when off) |
| `chapterchange` | `{ index, chapter }` |

## Styling

The player's root element has the class `vsdk`; size it like any block element. Set `--vsdk-accent` on it, or use the `accentColor` option, to change the highlight color. The stylesheet is added to `<head>` once, as a `<style id="vsdk-styles">` element. Under a Content Security Policy, allow it with `style-src 'unsafe-inline'`.

## TypeScript

Types ship with the package: `vsdk-player` exports `VideoPlayer`, `VideoPlayerOptions`, `PlayerLabels`, `Chapter`, `QualityLevel` and more; `vsdk-player/react` exports `VideoPlayer` with `VideoPlayerProps`.

## Development

```bash
npm install
npm run dev     # local demo at http://localhost:5173 (React) and /vanilla.html
npm run build   # library → dist/ (ES, CommonJS and the standalone script)
npm test        # unit tests (Vitest + jsdom): core player and React wrapper
npm run smoke   # after a build: the package loads as ESM, CommonJS and <script>
```

```
src/core/VideoPlayer.js    framework-free player (UI, events, keyboard, menus)
src/core/styles.css        YouTube-style theme, inlined into the bundle
src/react/VideoPlayer.jsx  React wrapper (forwardRef → core instance)
src/standalone.js          entry of the <script> build (window.VsdkPlayer)
types/                     TypeScript definitions
test/                      unit tests
demo/, index.html, vanilla.html   local demo pages (not published)
```

### CI and releases

- **CI** (`.github/workflows/ci.yml`), on every push to `main` and every pull request:
  tests on Node 22, 24 and 26, a build, the smoke test, the package contents, and
  `npm audit` plus registry signature checks.
- **Security:** CodeQL scans the code on pushes, pull requests and weekly; dependency
  review blocks pull requests that add a vulnerable package; Dependabot proposes
  updates for npm packages and GitHub Actions every week.
- **Release** (`.github/workflows/release.yml`): pushing a tag `v*` runs CI, checks that
  the tag matches `version` in `package.json`, publishes to npm with provenance, and
  creates a GitHub release with generated notes. A tag with a hyphen (`v1.0.0-beta.1`)
  publishes under the `next` dist-tag and marks the release as a prerelease.

```bash
npm version patch        # or minor / major: bumps package.json, commits, tags vX.Y.Z
git push --follow-tags   # the tag starts the release
```

Publishing uses npm trusted publishing (OIDC): no npm token is stored in GitHub. It
needs a one-time setup on npmjs.com → the package → **Settings** → **Trusted
Publisher** → GitHub Actions, with repository `donghquinn/vsdk-player`, workflow
`release.yml` and environment `npm`.

## License

MIT
