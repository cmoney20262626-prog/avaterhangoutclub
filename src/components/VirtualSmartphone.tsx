import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Music,
  Pause,
  Play,
  Send,
  Share2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { VideoItem, WatchTogetherState } from '../../shared/types';
import { renderVideoFrame, VideoAudioSynth } from '../engine/videoEngine';

interface VirtualSmartphoneProps {
  open: boolean;
  onClose: () => void;
  videos: VideoItem[];
  initialVideoId?: string | null;
  likedIds: Record<string, boolean>;
  watchTogether: WatchTogetherState;
  onLike: (videoId: string) => void;
  onComment: (videoId: string, text: string) => void;
  onShareToChat: (video: VideoItem) => void;
  onCastToCity: (videoId: string) => void;
}

interface VideoSlideProps {
  video: VideoItem;
  isActive: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isCastLive: boolean;
  soundOn: boolean;
  onTogglePlay: () => void;
  onToggleSound: () => void;
  onLike: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onCast: () => void;
}

function VideoSlide({
  video,
  isActive,
  isPlaying,
  isLiked,
  isCastLive,
  soundOn,
  onTogglePlay,
  onToggleSound,
  onLike,
  onOpenComments,
  onShare,
  onCast,
}: VideoSlideProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startTimeRef = useRef<number>(performance.now());
  const lastTapRef = useRef<number>(0);
  const [hearts, setHearts] = useState<Array<{ id: number; x: number; y: number }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = () => {
      const elapsed = (performance.now() - startTimeRef.current) / 1000;
      renderVideoFrame(ctx, canvas.width, canvas.height, video, elapsed, isActive && isPlaying);
      if (isActive) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [isActive, isPlaying, video]);

  const handleSurfaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = performance.now();
    if (now - lastTapRef.current < 280) {
      // Double-tap to like with heart burst
      const rect = e.currentTarget.getBoundingClientRect();
      const hx = e.clientX - rect.left;
      const hy = e.clientY - rect.top;
      const hid = Date.now() + Math.random();
      setHearts((prev) => [...prev.slice(-4), { id: hid, x: hx, y: hy }]);
      window.setTimeout(() => {
        setHearts((prev) => prev.filter((h) => h.id !== hid));
      }, 680);
      onLike();
    } else {
      onTogglePlay();
    }
    lastTapRef.current = now;
  };

  return (
    <div className="relative w-full h-full shrink-0 snap-start snap-always overflow-hidden bg-slate-950">
      <canvas
        ref={canvasRef}
        width={360}
        height={640}
        className="w-full h-full object-cover"
      />

      {/* Interactive Tap Surface */}
      <div
        onClick={handleSurfaceTap}
        className="absolute inset-0 cursor-pointer"
        aria-label={`Toggle playback or double tap to like ${video.title}`}
      />

      {/* Double-tap Heart Bursts */}
      {hearts.map((h) => (
        <div
          key={h.id}
          style={{ left: h.x, top: h.y }}
          className="heart-pop pointer-events-none absolute z-20 text-rose-500"
        >
          <Heart className="w-16 h-16 fill-rose-500 drop-shadow-lg" />
        </div>
      ))}

      {/* Paused Indicator */}
      {!isPlaying && isActive && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-14 h-14 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white">
            <Play className="w-6 h-6 fill-white ml-0.5" />
          </div>
        </div>
      )}

      {/* Top Audio & Live Cast Indicator */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between">
        <div className="text-[11px] font-medium text-white/90 bg-black/55 px-2.5 py-1 rounded-lg border border-white/10">
          {isCastLive ? 'Playing on City Screens' : 'For You Feed'}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSound();
          }}
          className="pointer-events-auto w-9 h-9 rounded-lg bg-black/60 border border-white/15 flex items-center justify-center text-white hover:bg-black/80 transition-colors"
          aria-label={soundOn ? 'Mute feed audio' : 'Unmute feed audio'}
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* Bottom Scrim & Metadata */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

      <div className="pointer-events-none absolute bottom-4 left-3.5 right-16 text-white space-y-1.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span>{video.creator}</span>
          <span className="text-xs font-normal text-slate-300">{video.handle}</span>
        </div>
        <p className="text-xs font-semibold text-cyan-300">{video.title}</p>
        <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">{video.caption}</p>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-300 pt-0.5">
          <Music className="w-3.5 h-3.5 shrink-0 text-amber-400" />
          <span className="truncate">{video.trackName}</span>
        </div>
      </div>

      {/* Right Action Rail */}
      <div className="absolute right-2.5 bottom-4 flex flex-col items-center gap-3.5 z-10">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onLike();
          }}
          className="flex flex-col items-center gap-1 text-white group"
        >
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center border transition-transform active:scale-90 ${
              isLiked
                ? 'bg-rose-500 border-rose-400 text-white'
                : 'bg-black/60 border-white/15 text-white hover:bg-black/80'
            }`}
          >
            <Heart className={`w-5 h-5 ${isLiked ? 'fill-white' : ''}`} />
          </span>
          <span className="text-[11px] font-medium font-mono-tabular">
            {video.likes.toLocaleString()}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments();
          }}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="w-10 h-10 rounded-full bg-black/60 border border-white/15 flex items-center justify-center hover:bg-black/80 transition-colors">
            <MessageCircle className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium font-mono-tabular">
            {video.comments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShare();
          }}
          className="flex flex-col items-center gap-1 text-white"
        >
          <span className="w-10 h-10 rounded-full bg-black/60 border border-white/15 flex items-center justify-center hover:bg-black/80 transition-colors">
            <Share2 className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium font-mono-tabular">
            {video.shares}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCast();
          }}
          title="Broadcast to Plaza Billboard & Hangout TVs"
          className="flex flex-col items-center gap-1 text-white"
        >
          <span
            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
              isCastLive
                ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                : 'bg-black/60 border-white/15 text-cyan-300 hover:bg-black/80'
            }`}
          >
            <Tv className="w-5 h-5" />
          </span>
          <span className="text-[10px] font-medium whitespace-nowrap">
            {isCastLive ? 'Live' : 'Cast'}
          </span>
        </button>
      </div>
    </div>
  );
}

export function VirtualSmartphone({
  open,
  onClose,
  videos,
  initialVideoId,
  likedIds,
  watchTogether,
  onLike,
  onComment,
  onShareToChat,
  onCastToCity,
}: VirtualSmartphoneProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const synthRef = useRef<VideoAudioSynth | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Jump to requested video when opened from chat or billboard
  useEffect(() => {
    if (!open || !initialVideoId || !scrollerRef.current) return;
    const idx = videos.findIndex((v) => v.id === initialVideoId);
    if (idx >= 0) {
      setActiveIndex(idx);
      scrollerRef.current.scrollTo({
        top: idx * scrollerRef.current.clientHeight,
        behavior: 'smooth',
      });
    }
  }, [open, initialVideoId, videos]);

  // Manage audio synth playback
  useEffect(() => {
    if (!synthRef.current) {
      synthRef.current = new VideoAudioSynth();
    }
    const activeVideo = videos[activeIndex];
    if (open && soundOn && isPlaying && activeVideo) {
      synthRef.current.setPlayback(true, 0.85, activeVideo.theme);
    } else {
      synthRef.current.setPlayback(false, 0, activeVideo?.theme ?? 'midnight_drift');
    }
  }, [open, soundOn, isPlaying, activeIndex, videos]);

  useEffect(() => {
    return () => {
      synthRef.current?.dispose();
    };
  }, []);

  if (!open) return null;

  const activeVideo = videos[activeIndex] ?? videos[0];

  const scrollByStep = (delta: number) => {
    const nextIdx = Math.max(0, Math.min(videos.length - 1, activeIndex + delta));
    setActiveIndex(nextIdx);
    setCommentsOpen(false);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTo({
        top: nextIdx * scrollerRef.current.clientHeight,
        behavior: 'smooth',
      });
    }
  };

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < videos.length) {
      setActiveIndex(idx);
      setIsPlaying(true);
      setCommentsOpen(false);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVideo || !commentInput.trim()) return;
    onComment(activeVideo.id, commentInput.trim());
    setCommentInput('');
  };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex items-end sm:items-center justify-end p-0 sm:p-5 pointer-events-none">
      <div className="pointer-events-auto relative w-full h-full sm:w-[360px] sm:h-[680px] sm:max-h-[90vh] bg-slate-950 sm:rounded-[34px] border-0 sm:border-[6px] sm:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Sleek Phone Top Bezel */}
        <div className="shrink-0 h-11 px-4 bg-slate-950 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-tight text-white">PulseFeed</span>
            <span className="text-[11px] text-slate-400 font-mono-tabular">
              {activeIndex + 1}/{videos.length}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollByStep(-1)}
              disabled={activeIndex === 0}
              className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800 disabled:opacity-30"
              aria-label="Previous video"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(1)}
              disabled={activeIndex >= videos.length - 1}
              className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800 disabled:opacity-30"
              aria-label="Next video"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800"
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Close Virtual Smartphone"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Vertical Scroll-Snapping Video Feed */}
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-scroll snap-y snap-mandatory no-scrollbar"
        >
          {videos.map((video, idx) => (
            <VideoSlide
              key={video.id}
              video={video}
              isActive={idx === activeIndex}
              isPlaying={isPlaying}
              isLiked={Boolean(likedIds[video.id])}
              isCastLive={watchTogether.videoId === video.id && watchTogether.isPlaying}
              soundOn={soundOn}
              onTogglePlay={() => setIsPlaying((p) => !p)}
              onToggleSound={() => setSoundOn((s) => !s)}
              onLike={() => onLike(video.id)}
              onOpenComments={() => setCommentsOpen(true)}
              onShare={() => {
                onShareToChat(video);
                showToast('Shared to City Chat');
              }}
              onCast={() => {
                onCastToCity(video.id);
                showToast('Playing on Plaza & Lounge screens');
              }}
            />
          ))}
        </div>

        {/* Toast Feedback inside Phone */}
        {toast && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3 py-1.5 rounded-lg bg-slate-900 border border-cyan-500/40 text-xs font-medium text-cyan-200 shadow-lg whitespace-nowrap">
            {toast}
          </div>
        )}

        {/* Slide-Up Comments Sheet */}
        {commentsOpen && activeVideo && (
          <div className="absolute inset-x-0 bottom-0 h-[62%] bg-slate-900 border-t border-white/15 z-30 flex flex-col rounded-t-2xl">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Comments ({activeVideo.comments.length})
              </span>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Close comments"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {activeVideo.comments.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  No comments yet. Start the conversation!
                </p>
              ) : (
                activeVideo.comments.map((c) => (
                  <div key={c.id} className="space-y-0.5">
                    <div className="text-[11px] font-semibold text-cyan-300">{c.author}</div>
                    <p className="text-xs text-slate-200 leading-relaxed">{c.text}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSubmitComment}
              className="p-3 border-t border-white/10 flex items-center gap-2 bg-slate-950"
            >
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                maxLength={160}
                placeholder="Add a comment..."
                className="flex-1 bg-slate-800 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition-colors"
                aria-label="Post comment"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
