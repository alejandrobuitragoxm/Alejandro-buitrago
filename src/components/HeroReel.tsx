import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Pause } from 'lucide-react';
import { VideoProject } from '../types';

interface HeroReelProps {
  onOpenReel: () => void;
  featuredProject?: VideoProject;
}

/**
 * Omertá-style hero: a single full-screen clip that autoplays the moment the
 * page loads (muted, so browsers allow it), with a large serif headline over a
 * cinematic grade. Drop a file at `public/hero.mp4` and it plays automatically;
 * until then the featured project's still stands in as a poster.
 */
export const HeroReel: React.FC<HeroReelProps> = ({ featuredProject }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef<HTMLDivElement>(null);
  const autoPausedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [videoOk, setVideoOk] = useState(true);
  const [loaded, setLoaded] = useState(false);

  const poster =
    featuredProject?.thumbnailUrl ||
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?q=80&w=1600&auto=format&fit=crop';

  // Safari/React gotcha: the `muted` attribute isn't always applied to the DOM
  // property, so an unmuted video gets its autoplay blocked (browser shows a play
  // button). Force muted = true imperatively, then start playback. Retry on a few
  // events in case the first attempt is throttled.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const tryPlay = () => {
      v.muted = true;
      v.setAttribute('muted', '');
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    };
    // Lift the intro curtain only once the video is actually rendering frames,
    // so the visitor lands straight into the moving video (never on the poster).
    const reveal = () => {
      const c = document.getElementById('intro-curtain');
      if (!c) return;
      c.classList.add('hide');
      window.setTimeout(() => c.remove(), 1000);
    };
    tryPlay();
    v.addEventListener('loadeddata', tryPlay);
    v.addEventListener('canplay', tryPlay);
    v.addEventListener('playing', reveal);
    return () => {
      v.removeEventListener('loadeddata', tryPlay);
      v.removeEventListener('canplay', tryPlay);
      v.removeEventListener('playing', reveal);
    };
  }, []);

  // As the page scrolls, the pinned hero fades out and recedes slightly while
  // the content layer above scrolls up over it — so it "disappears into the
  // background" by the time the next section fills the screen. The clip is
  // paused once it's fully covered to save CPU.
  useEffect(() => {
    const el = fadeRef.current;
    if (!el) return;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    // Smooth ease so the dissolve starts gently and settles gently — no linear
    // "sliding panel" feel.
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    let raf: number | null = null;

    const apply = () => {
      raf = null;
      // Fade/recede over ~1 screen of scroll: the video stays visible behind
      // the rising (transparent) content and dissolves in place, so the page
      // only turns black once the intro text has reached the top. A gentle
      // recede keeps it feeling like it's sinking into the background.
      const raw = clamp(window.scrollY / (window.innerHeight * 1.0));
      const p = ease(raw);
      el.style.opacity = String(1 - p);
      el.style.transform = `scale(${1 - 0.04 * p}) translateY(${-4 * p}vh)`;
      // The hero's own text/controls ALSO ride up as you scroll (a touch faster
      // than the page, factor 1.2) and fade out — so they lift away toward the
      // top instead of just dissolving in place, while the content rises in from
      // below. The upward travel also keeps them clear of the incoming content.
      const chrome = chromeRef.current;
      if (chrome) {
        chrome.style.opacity = String(1 - ease(clamp(window.scrollY / (window.innerHeight * 0.4))));
        chrome.style.transform = `translate3d(0, ${-window.scrollY * 1.2}px, 0)`;
      }
      const v = videoRef.current;
      if (v) {
        if (raw >= 1) {
          if (!v.paused) {
            v.pause();
            autoPausedRef.current = true;
          }
        } else if (autoPausedRef.current && v.paused) {
          v.play().catch(() => {});
          autoPausedRef.current = false;
        }
      }
    };

    const onScroll = () => {
      if (raf != null) return;
      raf = requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, []);

  // If the video can't be used, drop the curtain so the poster shows instead.
  const revealNow = () => {
    const c = document.getElementById('intro-curtain');
    if (!c) return;
    c.classList.add('hide');
    window.setTimeout(() => c.remove(), 1000);
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    // Unmuting sometimes needs a fresh play() call on user gesture.
    if (!v.muted) v.play().catch(() => {});
    setIsMuted(v.muted);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPaused(false);
    } else {
      v.pause();
      setIsPaused(true);
    }
  };

  return (
    <section
      id="hero-reel"
      className="sticky top-0 z-0 h-[100svh] w-full overflow-hidden bg-black text-white"
    >
      {/* Everything inside fades + recedes into the background as the content
          below scrolls up and over the pinned hero (driven in the effect). */}
      <div ref={fadeRef} className="absolute inset-0 will-change-[opacity,transform]">
      {/* Full-bleed background media */}
      <div className="absolute inset-0 z-0">
        {videoOk ? (
          <video
            ref={videoRef}
            autoPlay
            loop
            muted={isMuted}
            playsInline
            preload="auto"
            poster={poster}
            onCanPlay={() => setLoaded(true)}
            onError={() => {
              setVideoOk(false);
              revealNow();
            }}
            className={`h-full w-full object-cover transition-opacity duration-[1200ms] ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {/* Drop your export here: public/hero.mp4 (H.264, 1080p) */}
            <source src="/hero.mp4" type="video/mp4" />
            <source src="/hero.webm" type="video/webm" />
          </video>
        ) : (
          <img src={poster} alt={featuredProject?.title || 'Featured film'} className="h-full w-full object-cover" />
        )}

        {/* Cinematic grade: darken edges, lift the title, add grain */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/20 to-black/40" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-grain opacity-30" />
      </div>

      {/* Hero chrome (headline + controls + scroll cue) — fades out fast so it
          never collides with the content rising over the lingering video. */}
      <div ref={chromeRef} className="absolute inset-0 z-10 will-change-[opacity]">
      {/* Headline (title removed per request; eyebrow + statement kept) */}
      <div className="relative z-10 flex h-full flex-col justify-end px-6 pb-24 sm:px-12 lg:px-16">
        <div className="max-w-5xl">
          <span className="text-[11px] uppercase tracking-[0.35em] text-zinc-300/80">
            Alejandro Buitrago — Creative Director &amp; Filmmaker
          </span>
          <p className="mt-6 max-w-md text-sm font-light leading-relaxed text-zinc-300/90 sm:text-base">
            Commercial work and personal stories, shot the same way: up close.
          </p>
        </div>
      </div>

      {/* Playback controls: pause + sound */}
      <div className="absolute bottom-8 right-6 z-20 flex items-center gap-2 sm:right-12">
        <button
          onClick={togglePlay}
          id="hero-play-toggle-btn"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/30 text-white backdrop-blur-sm hover:bg-white hover:text-black"
          title={isPaused ? 'Play' : 'Pause'}
          aria-label={isPaused ? 'Play' : 'Pause'}
        >
          {isPaused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
        </button>
        <button
          onClick={toggleMute}
          id="hero-sound-toggle-btn"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/30 text-white backdrop-blur-sm hover:bg-white hover:text-black"
          title={isMuted ? 'Enable sound' : 'Mute'}
          aria-label={isMuted ? 'Enable sound' : 'Mute'}
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Scroll cue */}
      <div className="absolute bottom-8 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 text-zinc-300/70">
        <span className="text-[10px] uppercase tracking-[0.3em]">Scroll</span>
        <span className="h-10 w-px animate-pulse bg-gradient-to-b from-white/70 to-transparent" />
      </div>
      </div>
      </div>
    </section>
  );
};
