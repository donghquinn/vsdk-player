import { useEffect, useMemo, useRef, useState } from 'react';
import { VideoPlayer } from '../../src/react/index.js';
import { VIDEO } from './media.js';

const RESUME_KEY = `streamly:resume:${VIDEO.id}`;

function formatTime(s) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

/** ?t=12 in the URL wins, otherwise resume where the viewer left off. */
function readStartTime() {
  const t = Number(new URLSearchParams(location.search).get('t'));
  if (Number.isFinite(t) && t > 0) return t;
  const saved = Number(localStorage.getItem(RESUME_KEY));
  return Number.isFinite(saved) && saved > 2 ? saved : 0;
}

export default function SamplePage() {
  const player = useRef(null);
  const lastSaved = useRef(0);
  const [startTime] = useState(readStartTime);
  const [loop, setLoop] = useState(false);
  const [theater, setTheater] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [chapterIndex, setChapterIndex] = useState(0);

  const chapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VIDEO.chapters
      .map((c, i) => ({ ...c, index: i }))
      .filter((c) => !q || c.title.toLowerCase().includes(q));
  }, [query]);

  // "T" toggles theater mode.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 't' && e.key !== 'T') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
      setTheater((x) => !x);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const jumpTo = (seconds) => {
    player.current?.seek(seconds);
    player.current?.play();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveProgress = (p) => {
    const now = Date.now();
    if (now - lastSaved.current < 2000) return;
    lastSaved.current = now;
    if (p.duration && p.currentTime > p.duration - 3) localStorage.removeItem(RESUME_KEY);
    else localStorage.setItem(RESUME_KEY, String(p.currentTime));
  };

  const copyLinkAtTime = async () => {
    const t = Math.floor(player.current?.currentTime || 0);
    const url = `${location.origin}${location.pathname}${t ? `?t=${t}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy this link:', url);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <a className="logo" href="/sample.html">
          <span className="logo-mark">▶</span> Streamly
        </a>
        <label className="search">
          <input
            type="search"
            placeholder="Search chapters"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search chapters"
          />
          <span className="search-icon" aria-hidden="true">⌕</span>
        </label>
        <a className="topbar-link" href="/">SDK demo</a>
      </header>

      <div className={`watch ${theater ? 'watch--theater' : ''}`}>
        <section className="player-area">
          <VideoPlayer
            ref={player}
            sources={VIDEO.sources}
            poster={VIDEO.poster}
            tracks={VIDEO.tracks}
            chapters={VIDEO.chapters}
            title={theater ? VIDEO.title : ''}
            startTime={startTime}
            loop={loop}
            keyboard="global"
            onTimeUpdate={(_, p) => saveProgress(p)}
            onEnded={() => localStorage.removeItem(RESUME_KEY)}
            onLoopChange={({ loop }) => setLoop(loop)}
            onChapterChange={({ index }) => setChapterIndex(index)}
          />
        </section>

        <section className="info">
          <h1 className="title">{VIDEO.title}</h1>

          <div className="meta-row">
            <div className="channel">
              <div className="avatar" aria-hidden="true">A</div>
              <div>
                <div className="channel-name">{VIDEO.channel}</div>
                <div className="channel-subs">{VIDEO.channelNote}</div>
              </div>
              <button
                className={`pill ${subscribed ? '' : 'pill--solid'}`}
                onClick={() => setSubscribed((s) => !s)}
                aria-pressed={subscribed}
              >
                {subscribed ? 'Subscribed' : 'Subscribe'}
              </button>
            </div>

            <div className="actions">
              <button className={`pill ${loop ? 'pill--on' : ''}`} onClick={() => setLoop((l) => !l)} aria-pressed={loop}>
                ⟲ Loop {loop ? 'on' : 'off'}
              </button>
              <button className={`pill ${theater ? 'pill--on' : ''}`} onClick={() => setTheater((t) => !t)} aria-pressed={theater}>
                ▭ Theater
              </button>
              <button className="pill" onClick={copyLinkAtTime}>
                {copied ? '✓ Link copied' : '↗ Share at current time'}
              </button>
            </div>
          </div>

          <div
            className={`description ${expanded ? 'description--open' : ''}`}
            onClick={() => !expanded && setExpanded(true)}
          >
            <div className="description-stats">
              {VIDEO.uploaded} · {VIDEO.chapters.length} chapters · 1080p
              {startTime > 0 && <span className="resume-chip">Started at {formatTime(startTime)}</span>}
            </div>
            <p>{VIDEO.description}</p>
            {expanded && (
              <ol className="timestamps">
                {VIDEO.chapters.map((c) => (
                  <li key={c.start}>
                    <button className="ts-link" onClick={() => jumpTo(c.start)}>{formatTime(c.start)}</button> {c.title}
                  </li>
                ))}
              </ol>
            )}
            <button
              className="more"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((x) => !x);
              }}
            >
              {expanded ? 'Show less' : '...more'}
            </button>
          </div>

          <div className="tips">
            <h2>Try it</h2>
            <ul>
              <li><kbd>Space</kbd> / <kbd>K</kbd> play · <kbd>J</kbd> / <kbd>L</kbd> ±10s · <kbd>←</kbd> / <kbd>→</kbd> ±5s · <kbd>0</kbd>–<kbd>9</kbd> jump</li>
              <li><kbd>C</kbd> captions (English / 한국어) · <kbd>&lt;</kbd> / <kbd>&gt;</kbd> speed · <kbd>F</kbd> fullscreen · <kbd>T</kbd> theater</li>
              <li>Gear menu → Quality 1080p / 720p / 480p, speed, loop. Right-click the video → Loop.</li>
              <li>Hover the progress bar to see chapter names. Reload the page to resume where you stopped.</li>
            </ul>
          </div>
        </section>

        <aside className="sidebar">
          <h2>In this video</h2>
          {chapters.length === 0 && <p className="empty">No chapters match “{query}”.</p>}
          {chapters.map((c) => (
            <button
              key={c.start}
              className={`card ${c.index === chapterIndex ? 'card--active' : ''}`}
              onClick={() => jumpTo(c.start)}
              aria-current={c.index === chapterIndex ? 'true' : undefined}
            >
              <span className="thumb">
                <img src={c.thumb} alt="" loading="lazy" />
                <span className="duration">{formatTime(c.start)}</span>
              </span>
              <span className="card-text">
                <span className="card-title">{c.title}</span>
                <span className="card-meta">Chapter {c.index + 1}</span>
                {c.index === chapterIndex && <span className="now-playing">▶ Now playing</span>}
              </span>
            </button>
          ))}
        </aside>
      </div>
    </div>
  );
}
