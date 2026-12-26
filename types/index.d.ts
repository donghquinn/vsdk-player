export interface VideoSource {
  src: string;
  /** Shown in the Quality menu, e.g. "1080p". */
  label?: string;
  type?: string;
  default?: boolean;
}

export interface TextTrackOption {
  src: string;
  srclang?: string;
  label?: string;
  kind?: 'subtitles' | 'captions';
  default?: boolean;
}

export interface Chapter {
  /** Start time in seconds. */
  start: number;
  title: string;
}

export interface ContextMenuItem {
  label: string;
  icon?: string;
  onClick?: (player: VideoPlayer) => void;
}

/** Every text the controls show or announce; `{name}` placeholders are filled in. */
export interface PlayerLabels {
  player: string;
  bigPlay: string;
  play: string;
  pause: string;
  replay: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  /** Uses {current} and {duration}. */
  seekPosition: string;
  captions: string;
  settings: string;
  pip: string;
  fullscreen: string;
  exitFullscreen: string;
  quality: string;
  subtitles: string;
  speed: string;
  normalSpeed: string;
  loop: string;
  off: string;
  auto: string;
  /** Uses {quality}. */
  autoQuality: string;
  back10: string;
  forward10: string;
}

export declare const DEFAULT_LABELS: Readonly<PlayerLabels>;

export interface VideoPlayerOptions {
  src?: string | VideoSource | Array<string | VideoSource> | null;
  sources?: VideoSource[] | null;
  poster?: string;
  title?: string;
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  volume?: number;
  startTime?: number;
  playbackRates?: number[];
  tracks?: TextTrackOption[];
  chapters?: Chapter[];
  keyboard?: boolean | 'global';
  pip?: boolean;
  accentColor?: string;
  aspectRatio?: string | 'auto' | false;
  autoHideDelay?: number;
  crossOrigin?: '' | 'anonymous' | 'use-credentials' | null;
  preload?: 'none' | 'metadata' | 'auto';
  contextMenu?: ContextMenuItem[];
  /** Element (or a function returning it) to make full screen instead of the player. */
  fullscreenTarget?: HTMLElement | (() => HTMLElement | null) | null;
  /** Replace any of the controls' texts, e.g. to translate them. */
  labels?: Partial<PlayerLabels>;
}

export interface QualityLevel {
  id: string | number;
  label: string;
}

export type PlayerEvent =
  | 'ready' | 'play' | 'pause' | 'playing' | 'ended' | 'timeupdate' | 'durationchange'
  | 'loadedmetadata' | 'volumechange' | 'ratechange' | 'seeking' | 'seeked' | 'waiting'
  | 'canplay' | 'progress' | 'error' | 'playerror' | 'fullscreenchange' | 'loopchange'
  | 'qualitychange' | 'captionschange' | 'chapterchange';

export declare class VideoPlayer {
  constructor(container: HTMLElement | string, options?: VideoPlayerOptions);
  readonly element: HTMLDivElement;
  readonly video: HTMLVideoElement;
  readonly currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  readonly volume: number;
  readonly muted: boolean;
  readonly loop: boolean;
  readonly playbackRate: number;
  readonly quality: VideoSource | null;
  readonly chapters: Chapter[];
  readonly currentChapter: Chapter | null;
  setChapters(chapters: Chapter[]): void;
  /** Quality levels from a DASH/HLS library; `current: null` means Auto. */
  setQualityLevels(
    levels: QualityLevel[] | null,
    opts?: { current?: QualityLevel['id'] | null; onSelect?: (id: QualityLevel['id'] | null) => void }
  ): void;
  /** The level actually playing while on Auto. */
  setPlayingQuality(id: QualityLevel['id'] | null): void;
  play(): Promise<void>;
  pause(): void;
  togglePlay(): void;
  seek(seconds: number): void;
  seekBy(delta: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleMute(): void;
  setPlaybackRate(rate: number): void;
  setLoop(loop: boolean): void;
  toggleLoop(): void;
  setQuality(index: number): void;
  setSource(src: VideoPlayerOptions['src'], opts?: { autoplay?: boolean; startTime?: number }): void;
  setPoster(url: string): void;
  setTitle(title: string): void;
  setCaptions(index: number): void;
  toggleCaptions(): void;
  isFullscreen(): boolean;
  toggleFullscreen(): void;
  togglePictureInPicture(): void;
  on(event: PlayerEvent, fn: (data: any, player: VideoPlayer) => void): () => void;
  off(event: PlayerEvent, fn: (data: any, player: VideoPlayer) => void): void;
  destroy(): void;
}

export declare function formatTime(seconds: number): string;
