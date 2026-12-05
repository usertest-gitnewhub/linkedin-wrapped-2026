import React, { useEffect, useRef } from 'react';

export const ClosingToastSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let W = 0;
    let H = 0;
    let run = false;
    let last = 0;
    let rafId = 0;

    interface Bubble {
      x: number;
      y: number;
      r: number;
      v: number;
      w: number;
      a: number;
    }

    const ps: Bubble[] = Array.from({ length: 58 }, () => ({ x: 0, y: 0, r: 1, v: 20, w: 0, a: 0.4 }));

    const reset = (p: Bubble, anywhere: boolean) => {
      p.x = Math.random() * W;
      p.y = anywhere ? Math.random() * H : H + 8;
      p.r = 0.6 + Math.random() * 2.4;
      p.v = 14 + Math.random() * 36;
      p.w = Math.random() * 6.28;
      p.a = 0.25 + Math.random() * 0.6;
    };

    const size = () => {
      const d = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = Math.max(1, W * d);
      cv.height = Math.max(1, H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ps.forEach((p) => reset(p, true));
    };

    const frame = (t: number) => {
      if (!run) return;
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.y -= p.v * dt;
        p.w += dt * 1.6;
        if (p.y < -8) reset(p, false);
        const a = p.a * Math.min(1, p.y / (H * 0.35));
        const x = p.x + Math.sin(p.w) * 5;
        ctx.beginPath();
        ctx.arc(x, p.y, p.r, 0, 6.283);
        if (p.r > 1.7) {
          ctx.strokeStyle = `rgba(236, 206, 140, ${a})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(236, 206, 140, ${a})`;
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    size();
    window.addEventListener('resize', size);

    const io = new IntersectionObserver(([entry]) => {
      const was = run;
      run = entry.isIntersecting;
      if (run && !was) {
        last = 0;
        rafId = requestAnimationFrame(frame);
      }
    });
    io.observe(cv);

    return () => {
      run = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', size);
      io.disconnect();
    };
  }, []);

  const words = ['Congrats', 'everyone,', 'we', 'made', 'it', 'to', 'the', 'end', 'of', '2026.'];

  return (
    <section className="congrats wiped" id="note" ref={sectionRef} data-wipe aria-labelledby="h-note">
      <div className="wipe-band" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <canvas className="bubbles" ref={canvasRef} aria-hidden="true" />
      <div className="in" data-wipe-head>
        <p className="kicker wd" style={{ '--i': 0 } as React.CSSProperties}>
          2026 in review
        </p>
        <h2 className="say" id="h-note">
          {words.map((w, idx) => (
            <React.Fragment key={w}>
              <span
                className={`wd${idx === words.length - 1 ? ' foil' : ''}`}
                style={{ '--i': idx + 1 } as React.CSSProperties}
              >
                {w}
              </span>{' '}
            </React.Fragment>
          ))}
        </h2>
        <p className="say-sub wd" style={{ '--i': 12 } as React.CSSProperties}>
          A <b>HUGE</b> year for builders, creators, and teams. Import your public LinkedIn URL, Save-to-PDF, or
          Shares CSV below to turn your real milestones into two custom Wrapped cards.
        </p>
        <p className="say-sign mono wd" style={{ '--i': 15 } as React.CSSProperties}>
          Your Year · Unwrapped
        </p>
      </div>
    </section>
  );
};
