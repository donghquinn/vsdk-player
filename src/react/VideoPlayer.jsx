import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { VideoPlayer as CorePlayer } from '../core/VideoPlayer.js';

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** React prop -> player event */
const EVENT_PROPS = {
  onReady: 'ready',
  onPlay: 'play',
  onPause: 'pause',
  onPlaying: 'playing',
  onEnded: 'ended',
  onTimeUpdate: 'timeupdate',
  onDurationChange: 'durationchange',
  onLoadedMetadata: 'loadedmetadata',
  onVolumeChange: 'volumechange',
  onRateChange: 'ratechange',
  onSeeking: 'seeking',
  onSeeked: 'seeked',
  onWaiting: 'waiting',
  onError: 'error',
  onPlayError: 'playerror',
  onFullscreenChange: 'fullscreenchange',
  onLoopChange: 'loopchange',
  onQualityChange: 'qualitychange',
  onCaptionsChange: 'captionschange',
  onChapterChange: 'chapterchange',
};

/**
 * YouTube-style video player for React.
 *
 * `src`, `sources`, `poster`, `title`, `loop` and `chapters` update live. Other options
 * (tracks, keyboard, accentColor, ...) are read on mount; change the `key`
 * prop to re-create the player with new ones.
 *
 * The ref gives you the core player instance (play, pause, seek, setLoop, ...).
 */
export const VideoPlayer = forwardRef(function VideoPlayer(props, ref) {
  const { className, style, src, sources, poster, title, loop, chapters } = props;
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const sourceKey = JSON.stringify(sources && sources.length ? sources : src ?? null);
  const mountedSourceKey = useRef(sourceKey);

  // Create on mount (layout effect so the ref is ready before children/parents' effects).
  useIsoLayoutEffect(() => {
    const p = propsRef.current;
    const options = {};
    for (const [k, v] of Object.entries(p)) {
      if (k in EVENT_PROPS || k === 'className' || k === 'style' || k === 'children') continue;
      if (v !== undefined) options[k] = v;
    }
    const player = new CorePlayer(containerRef.current, options);
    playerRef.current = player;
    mountedSourceKey.current = sourceKey;

    const offs = Object.entries(EVENT_PROPS).map(([prop, event]) =>
      player.on(event, (...args) => propsRef.current[prop]?.(...args))
    );
    return () => {
      offs.forEach((off) => off());
      player.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => playerRef.current, []);

  useEffect(() => {
    if (!playerRef.current || sourceKey === mountedSourceKey.current) return;
    mountedSourceKey.current = sourceKey;
    playerRef.current.setSource(sources && sources.length ? sources : src);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  useEffect(() => { playerRef.current?.setPoster(poster); }, [poster]);
  useEffect(() => { playerRef.current?.setTitle(title); }, [title]);
  useEffect(() => {
    if (loop !== undefined) playerRef.current?.setLoop(loop);
  }, [loop]);

  const chaptersKey = JSON.stringify(chapters ?? []);
  const mountedChaptersKey = useRef(chaptersKey);
  useEffect(() => {
    if (!playerRef.current || chaptersKey === mountedChaptersKey.current) return;
    mountedChaptersKey.current = chaptersKey;
    playerRef.current.setChapters(chapters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaptersKey]);

  return <div ref={containerRef} className={className} style={style} />;
});
