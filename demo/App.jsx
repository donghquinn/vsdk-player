import { useRef, useState } from 'react';
import { VideoPlayer } from '../src/react/index.js';

const BASE = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';

const VIDEOS = [
  {
    title: 'Big Buck Bunny',
    poster: `${BASE}/images/BigBuckBunny.jpg`,
    // Two entries enable the Quality menu. The demo has one file, so both point to it.
    sources: [
      { src: `${BASE}/BigBuckBunny.mp4`, label: '720p', default: true },
      { src: `${BASE}/BigBuckBunny.mp4`, label: '360p' },
    ],
  },
  {
    title: 'Sintel',
    poster: `${BASE}/images/Sintel.jpg`,
    sources: [{ src: `${BASE}/Sintel.mp4`, label: '720p' }],
  },
];

export default function App() {
  const player = useRef(null);
  const [videoIndex, setVideoIndex] = useState(0);
  const [loop, setLoop] = useState(false);
  const [log, setLog] = useState([]);
  const video = VIDEOS[videoIndex];

  const add = (msg) =>
    setLog((l) => [`${new Date().toLocaleTimeString()}  ${msg}`, ...l].slice(0, 8));

  return (
    <main className="page">
      <h1>
        video-sdk <span>React</span>
      </h1>

      <VideoPlayer
        ref={player}
        title={video.title}
        poster={video.poster}
        sources={video.sources}
        tracks={[{ src: '/captions-en.vtt', srclang: 'en', label: 'English' }]}
        loop={loop}
        contextMenu={[{ label: 'Say hello', onClick: () => add('custom menu item clicked') }]}
        onPlay={() => add('play')}
        onPause={() => add('pause')}
        onEnded={() => add('ended')}
        onLoopChange={({ loop }) => {
          setLoop(loop);
          add(`loop ${loop ? 'on' : 'off'}`);
        }}
        onQualityChange={({ source }) => add(`quality → ${source.label}`)}
        onFullscreenChange={({ fullscreen }) => add(`fullscreen ${fullscreen}`)}
      />

      <div className="toolbar">
        <button onClick={() => player.current.togglePlay()}>Play / Pause</button>
        <button onClick={() => player.current.seekBy(-10)}>−10s</button>
        <button onClick={() => player.current.seekBy(10)}>+10s</button>
        <button onClick={() => setLoop((l) => !l)}>Loop: {loop ? 'on' : 'off'}</button>
        <button onClick={() => setVideoIndex((i) => (i + 1) % VIDEOS.length)}>Next video</button>
        <button onClick={() => player.current.toggleFullscreen()}>Fullscreen</button>
      </div>

      <pre className="log">{log.join('\n') || 'Events show up here.'}</pre>

      <p className="hint">
        Shortcuts: <kbd>Space</kbd>/<kbd>K</kbd> play · <kbd>J</kbd>/<kbd>L</kbd> ±10s · <kbd>←</kbd>/<kbd>→</kbd> ±5s ·{' '}
        <kbd>↑</kbd>/<kbd>↓</kbd> volume · <kbd>M</kbd> mute · <kbd>F</kbd> fullscreen · <kbd>C</kbd> captions ·{' '}
        <kbd>&lt;</kbd>/<kbd>&gt;</kbd> speed · <kbd>0</kbd>–<kbd>9</kbd> jump · right-click for Loop ·{' '}
        <a href="/vanilla.html">Vanilla JS demo →</a> · <a href="/sample.html">Sample watch page →</a>
      </p>
    </main>
  );
}
