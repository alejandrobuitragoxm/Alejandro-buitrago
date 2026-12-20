import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { VideoProject } from '../types';

interface CinematicReelProps {
  projects: VideoProject[];
  onSelectProject: (project: VideoProject) => void;
}

/**
 * Omertá-style scroll-driven cinematic sequence.
 * Each project becomes a full-bleed "act": a sticky, full-screen panel whose
 * media (a muted looping clip if `previewVideoUrl` exists, otherwise the
 * thumbnail) scales and parallaxes as you scroll, while a large serif title
 * reveals over it. To stay smooth, only the clip currently on screen plays —
 * every other one is paused (via IntersectionObserver), so at most one video
 * ever decodes at a time.
 */
export const CinematicReel: React.FC<CinematicReelProps> = ({ projects, onSelectProject }) => {
  // Take the strongest pieces for the cinematic run; the full catalog still
  // lives in the gallery below.
  const acts = projects.slice(0, 6);

  if (acts.length === 0) return null;

  return (
    <section id="reel" className="relative w-full">
      {/* Intro line, echoing the editorial cadence of the reference */}
      <div className="relative z-10 mx-auto max-w-4xl px-6 py-28 text-center sm:py-36">
        <span className="font-mono-code text-[11px] uppercase tracking-[0.35em] text-zinc-500">
          Selected Work — In Motion
        </span>
        <h2 className="mt-6 font-cinzel text-4xl font-medium leading-[1.05] text-zinc-100 sm:text-6xl">
          Shot the same way,<br />
          <span className="italic text-zinc-400">up close.</span>
        </h2>
        <p className="mx-auto mt-6 max-w-md text-sm font-light leading-relaxed text-zinc-500">
          Scroll through the reel. Each frame breathes on its own.
        </p>
      </div>

      {acts.map((project, i) => (
        <Act key={project.id} project={project} index={i} onSelect={onSelectProject} />
      ))}
    </section>
  );
};

interface ActProps {
  project: VideoProject;
  index: number;
  onSelect: (project: VideoProject) => void;
}

// Six "personalities" so consecutive acts move differently — the reveal is now
// a soft fade + continuous parallax (no hard rectangular curtains), so the
// transitions read fluid rather than boxy.
type Motion = {
  align: 'left' | 'center' | 'right';
  scaleFrom: number;
  scaleTo: number;
  driftX: number; // horizontal parallax in px across the pin
  driftY: number; // vertical parallax in px across the pin
};

const MOTIONS: Motion[] = [
  { align: 'left', scaleFrom: 1.22, scaleTo: 1.04, driftX: 0, driftY: -46 },
  { align: 'right', scaleFrom: 1.16, scaleTo: 1.06, driftX: -54, driftY: -14 },
  { align: 'center', scaleFrom: 1.24, scaleTo: 1.03, driftX: 0, driftY: 44 },
  { align: 'left', scaleFrom: 1.18, scaleTo: 1.07, driftX: 54, driftY: -10 },
  { align: 'right', scaleFrom: 1.2, scaleTo: 1.04, driftX: -20, driftY: -48 },
  { align: 'center', scaleFrom: 1.23, scaleTo: 1.03, driftX: -44, driftY: 22 },
];

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const Act: React.FC<ActProps> = ({ project, index, onSelect }) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);

  const motion = MOTIONS[index % MOTIONS.length];
  const hasClip = Boolean(project.previewVideoUrl);

  // Scroll-linked transforms with inertial smoothing: the rendered progress
  // eases toward the scroll target each frame (lerp) instead of snapping to it,
  // which is what makes the motion feel fluid instead of stepped/boxy. Only runs
  // while the act is near the viewport, and parks itself once it settles.
  useEffect(() => {
    const outer = outerRef.current;
    const media = mediaRef.current;
    const title = titleRef.current;
    if (!outer || !media || !title) return;

    let target = 0; // scroll-driven progress [0,1]
    let current = 0; // smoothed progress that chases the target
    let settled = false; // loop parked because current ≈ target

    const reduceMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const computeTarget = () => {
      const rect = outer.getBoundingClientRect();
      const vh = window.innerHeight;
      const travel = rect.height - vh;
      target = travel > 0 ? clamp(-rect.top / travel) : 0;
    };

    const render = (p: number) => {
      // Media: continuous slow zoom-out + directional parallax drift.
      const scale = motion.scaleFrom + (motion.scaleTo - motion.scaleFrom) * p;
      const tx = motion.driftX * (p - 0.5) * 2;
      const ty = motion.driftY * (p - 0.5) * 2;
      media.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;

      // Media reveal. The FIRST act rises out of the intro's black as it
      // approaches, but its TOP edge is feathered with a gradient mask so the
      // clip melts into the black above instead of showing a hard horizontal
      // line. The feather shrinks to nothing as the act pins (full clip, no
      // faded top). Later acts crossfade quickly over the previous (opaque) act,
      // so there are no dead black stretches between them.
      if (index === 0) {
        const vh = window.innerHeight;
        const topNow = outer.getBoundingClientRect().top;
        media.style.opacity = String(easeInOut(clamp((vh - topNow) / (vh * 1.25))));
        // PERMANENT soft gradient on the top edge: the clip always melts into the
        // black above — never a straight line, while rising AND once pinned.
        const mask = 'linear-gradient(to bottom, transparent 0%, #000 18%)';
        media.style.webkitMaskImage = mask;
        media.style.maskImage = mask;
      } else {
        media.style.opacity = String(easeInOut(clamp(p / 0.12)));
      }

      // Title: eases in, holds, drifts out.
      const inP = easeInOut(clamp((p - 0.1) / 0.3));
      const outP = easeInOut(clamp((p - 0.8) / 0.2));
      const titleY = (1 - inP) * 72 - outP * 52;
      title.style.transform = `translate3d(0, ${titleY}px, 0)`;
      title.style.opacity = String(clamp(inP - outP));
    };

    const loop = () => {
      // Exponential smoothing toward the scroll target — this inertia is what
      // makes the parallax/fade feel fluid instead of stepped.
      current += (target - current) * 0.1;
      if (Math.abs(target - current) < 0.0004) {
        current = target;
        settled = true;
      }
      render(current);
      // Keep animating until the smoothed value catches the target, then park
      // the loop (restarted on the next scroll). No viewport gating, so it never
      // depends on an IntersectionObserver firing to start.
      rafRef.current = settled ? null : requestAnimationFrame(loop);
    };

    const kick = () => {
      settled = false;
      if (rafRef.current == null) rafRef.current = requestAnimationFrame(loop);
    };

    const onScroll = () => {
      computeTarget();
      if (reduceMotion) {
        current = target;
        render(current);
        return;
      }
      kick();
    };

    // Start the act slightly "closed" and glide it into place on mount.
    computeTarget();
    current = reduceMotion ? target : clamp(target - 0.12);
    render(current);
    if (!reduceMotion) kick();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null; // clear so a remount can restart the loop
    };
  }, [motion]);

  // Play only while on screen — keeps at most one clip decoding at a time.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio > 0.4) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { threshold: [0, 0.4, 0.75] }
    );
    io.observe(video);
    return () => io.disconnect();
  }, [hasClip]);

  const alignClasses =
    motion.align === 'left'
      ? 'items-start text-left'
      : motion.align === 'right'
      ? 'items-end text-right'
      : 'items-center text-center';

  const num = String(index + 1).padStart(2, '0');

  return (
    <div ref={outerRef} className="relative h-[160vh]">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden">
        {/* Media layer */}
        <div
          ref={mediaRef}
          className="absolute inset-0 will-change-[transform,opacity]"
          style={{ opacity: 0 }}
        >
          {hasClip ? (
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              src={project.previewVideoUrl}
              poster={project.thumbnailUrl}
              muted
              loop
              playsInline
              preload="metadata"
            />
          ) : (
            <img
              src={project.thumbnailUrl}
              alt={project.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          )}
        </div>

        {/* Cinematic grading + vignettes */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/25 to-black/50" />
        <div className="pointer-events-none absolute inset-0 bg-grain opacity-30" />

        {/* Title layer */}
        <div className={`relative z-10 flex w-full max-w-7xl flex-col px-6 sm:px-12 ${alignClasses}`}>
          <div ref={titleRef} className="will-change-transform">
            <div className="mb-4 flex items-center gap-3 font-mono-code text-[11px] uppercase tracking-[0.3em] text-zinc-400">
              <span className="text-zinc-500">{num}</span>
              <span className="h-px w-8 bg-zinc-500/60" />
              <span>{project.client}</span>
            </div>
            <h3 className="font-cinzel text-5xl font-medium leading-[0.98] text-white drop-shadow-[0_2px_20px_rgba(0,0,0,0.6)] sm:text-7xl lg:text-8xl">
              {project.title}
            </h3>
            <div
              className={`mt-6 flex flex-wrap items-center gap-4 ${
                motion.align === 'right' ? 'justify-end' : motion.align === 'center' ? 'justify-center' : ''
              }`}
            >
              <span className="font-mono-code text-xs uppercase tracking-widest text-zinc-400">
                {project.category} · {project.year} · {project.duration}
              </span>
              <button
                onClick={() => onSelect(project)}
                className="group flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-2.5 text-xs font-medium uppercase tracking-widest text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-black"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Watch</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
