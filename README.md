# vsdk-player

A YouTube-style HTML5 video player for **vanilla JS** and **React**. No dependencies; styles are injected automatically.

- YouTube-like UI: red progress bar with buffered/hover preview and time tooltip, big play button, expanding volume slider, auto-hiding controls, settings menu (quality, subtitles, speed, loop), center play/pause animation, loading spinner
- Keyboard shortcuts: `Space`/`K` play · `J`/`L` ±10s · `←`/`→` ±5s · `↑`/`↓` volume · `M` mute · `F` fullscreen · `C` captions · `<`/`>` speed · `0`–`9` jump to 0–90% · `Home`/`End`
- Double-click for fullscreen, picture-in-picture, multiple quality sources, WebVTT captions
- Chapters: a segmented progress bar, chapter name in the hover tooltip and time display, and a `chapterchange` event
- **No download options**: no native controls, `controlslist="nodownload"`, the browser's right-click menu ("Save video as…", "Copy video address") is replaced by a custom one, and the video can't be dragged out
- Loop playback: settings menu, right-click menu, `loop` option, or `player.setLoop(true)`

> **Note:** This removes the browser's *built-in* download routes. It can't stop a determined user. The video URL still shows up in DevTools/network logs. For real protection, use signed or expiring URLs, HLS/DASH with DRM, or both.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173  React demo · /vanilla.html · /sample.html (watch page)
npm run build   # library → dist/
```

## React

```jsx
import { useRef } from 'react';
import { VideoPlayer } from 'vsdk-player/react';

function App() {
  const player = useRef(null); // the core player instance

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
        loop
        onEnded={() => console.log('done')}
      />
      <button onClick={() => player.current.seek(30)}>Go to 0:30</button>
    </>
  );
}
```

`src`, `sources`, `poster`, `title` and `loop` update live. Other options are read when the component mounts. To re-create the player with new ones, change its `key`.

## Vanilla JS

```js
import { VideoPlayer } from 'vsdk-player';

const player = new VideoPlayer('#player', {
  src: '/video.mp4',
  title: 'My video',
  loop: true,
});

player.on('timeupdate', () => console.log(player.currentTime));
player.destroy(); // when done
```

## Plain `<script>` tag (no bundler)

```html
<script src="https://unpkg.com/vsdk-player/dist/vsdk-player.min.js"></script>
<script>
  const player = new VsdkPlayer.VideoPlayer('#player', { src: '/video.mp4' });
</script>
```

## DASH / HLS

Give the player no `src` and let your streaming library play into `player.video`. If you pass the library's qualities to `setQualityLevels`, the gear menu shows them, with an "Auto (720p)" entry:

```js
const player = new VideoPlayer('#player');          // no src: the player never loads one
const dash = dashjs.MediaPlayer().create();
dash.initialize(player.video, '/manifest.mpd', false);
dash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
  const levels = dash.getBitrateInfoListFor('video')
    .map((b) => ({ id: b.qualityIndex, label: `${b.height}p` })).reverse();
  player.setQualityLevels(levels, {
    onSelect(id) {                                    // null = Auto
      dash.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: id === null } } } });
      if (id !== null) dash.setQualityFor('video', id, true);
    },
  });
});
dash.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED, (e) => {
  if (e.mediaType === 'video') player.setPlayingQuality(e.newQuality);
});
```

## Options

| Option | Default | Description |
| --- | --- | --- |
| `src` | `null` | URL, `{ src, label }`, or an array of either |
| `sources` | `null` | `[{ src, label, default? }]`. More than one shows the Quality menu |
| `poster`, `title` | `''` | Poster image and the title shown in the top bar |
| `autoplay` | `false` | Falls back to muted autoplay if the browser blocks sound |
| `muted`, `volume`, `startTime` | `false`, `1`, `0` | |
| `loop` | `false` | Play repeatedly |
| `playbackRates` | `[0.25 … 2]` | Speeds in the menu |
| `tracks` | `[]` | `[{ src, srclang, label, default? }]` WebVTT captions |
| `chapters` | `[]` | `[{ start, title }]` adds chapter markers to the progress bar |
| `keyboard` | `true` | `true` = when focused, `'global'` = anywhere on the page, `false` = off |
| `pip` | `true` | Picture-in-picture button |
| `accentColor` | `'#f00'` | Progress bar / highlight color |
| `aspectRatio` | `'16 / 9'` | `'auto'` fills the container's height |
| `autoHideDelay` | `2500` | Time in ms before the controls hide during playback |
| `crossOrigin` | `null` | Set it when captions come from another origin |
| `contextMenu` | `[]` | Extra right-click items: `[{ label, onClick(player) }]` |
| `fullscreenTarget` | `null` | Element (or `() => element`) that goes full screen instead of the player, e.g. a frame that also holds a playlist |

## API

`play()` `pause()` `togglePlay()` `seek(s)` `seekBy(s)` `setVolume(0–1)` `setMuted(b)` `toggleMute()` `setPlaybackRate(r)` `setLoop(b)` `toggleLoop()` `setQuality(i)` `setSource(src)` `setPoster(url)` `setTitle(t)` `setCaptions(i | -1)` `setChapters(list)` `setQualityLevels(levels, { current, onSelect })` `setPlayingQuality(id)` `toggleCaptions()` `toggleFullscreen()` `togglePictureInPicture()` `on(evt, fn) → off` `off(evt, fn)` `destroy()`

Read-only getters: `currentTime` `duration` `paused` `ended` `volume` `muted` `loop` `playbackRate` `quality` `chapters` `currentChapter` `element` `video`

**Events:** all native media events (`play`, `pause`, `ended`, `timeupdate`, `volumechange`, …) plus `ready`, `playerror`, `fullscreenchange`, `loopchange`, `qualitychange`, `captionschange`, `chapterchange`. React props are the same events in camelCase with an `on` prefix (`onLoopChange`, `onTimeUpdate`, …).

## Structure

```
src/core/VideoPlayer.js   framework-free player (UI, events, keyboard, menus)
src/core/styles.css       YouTube-style theme (inlined into the bundle)
src/react/VideoPlayer.jsx React wrapper (forwardRef → core instance)
types/                    TypeScript definitions
demo/, index.html, vanilla.html   demo pages
demo/sample/, sample.html         sample watch page (uses public/media/)
```

## Sample watch page

`/sample.html` is a full watch page for the `record.mov` screen recording, built with the React component. It has clickable chapters, a quality switch, English/Korean captions, loop, theater mode (`T`), share-at-time links (`?t=12`), resume-on-reload and chapter search.

The web files in `public/media/` were made from `record.mov` with ffmpeg:

```bash
for h in 1080 720 480; do
  ffmpeg -i record.mov -vf "fps=60,scale=-2:$h" -c:v libx264 -crf 22 -pix_fmt yuv420p \
    -movflags +faststart -an public/media/record-${h}p.mp4
done
ffmpeg -ss 0.5 -i record.mov -frames:v 1 -vf scale=1280:-2 public/media/record-poster.jpg
```
