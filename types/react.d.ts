import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react';
import type { VideoPlayer as CorePlayer, VideoPlayerOptions } from './index';

type Handler = (data: any, player: CorePlayer) => void;

export interface VideoPlayerProps extends VideoPlayerOptions {
  className?: string;
  style?: CSSProperties;
  onReady?: Handler;
  onPlay?: Handler;
  onPause?: Handler;
  onPlaying?: Handler;
  onEnded?: Handler;
  onTimeUpdate?: Handler;
  onDurationChange?: Handler;
  onLoadedMetadata?: Handler;
  onVolumeChange?: Handler;
  onRateChange?: Handler;
  onSeeking?: Handler;
  onSeeked?: Handler;
  onWaiting?: Handler;
  onError?: Handler;
  onPlayError?: Handler;
  onFullscreenChange?: (data: { fullscreen: boolean }, player: CorePlayer) => void;
  onLoopChange?: (data: { loop: boolean }, player: CorePlayer) => void;
  onQualityChange?: Handler;
  onCaptionsChange?: Handler;
  onChapterChange?: (data: { index: number; chapter: import('./index').Chapter | null }, player: CorePlayer) => void;
}

export declare const VideoPlayer: ForwardRefExoticComponent<VideoPlayerProps & RefAttributes<CorePlayer>>;
