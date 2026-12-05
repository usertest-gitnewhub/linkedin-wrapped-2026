import React, { useEffect, useRef, useState } from 'react';
import { Award, Flame, Heart, MessageSquare, ThumbsUp } from 'lucide-react';

interface HeroSectionProps {
  urlInput: string;
  onUrlInputChange: (val: string) => void;
  onScrapeSubmit: (e: React.FormEvent) => void;
  isScraping: boolean;
  onNavigate: (id: string) => void;
}

function getCountdownText(): { ended: boolean; value: string } {
  const target = new Date(2027, 0, 1, 0, 0, 0).getTime();
  const ms = target - Date.now();
  if (ms <= 0) {
    return { ended: true, value: '2026 is a wrap' };
  }
  const s = Math.floor(ms / 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(s / 86400);
  const hours = p(Math.floor((s % 86400) / 3600));
  const mins = p(Math.floor((s % 3600) / 60));
  const secs = p(s % 60);
  return { ended: false, value: `${days}d ${hours}h ${mins}m ${secs}s` };
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  urlInput,
  onUrlInputChange,
  onScrapeSubmit,
  isScraping,
  onNavigate,
}) => {
  const heroRef = useRef<HTMLElement>(null);
  const [countdown, setCountdown] = useState(getCountdownText);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getCountdownText());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !heroRef.current) return;
    const r = heroRef.current.getBoundingClientRect();
    heroRef.current.style.setProperty('--mx', `${e.clientX - r.left}px`);
    heroRef.current.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <section className="hero" id="hero" ref={heroRef} onPointerMove={handlePointerMove} aria-labelledby="h-hero">
      <span className="hero-aura" aria-hidden="true" />
      <span className="beam beam-l" aria-hidden="true" />
      <span className="beam beam-r" aria-hidden="true" />

      {/* Depth-of-field floating LinkedIn post & reaction cards in outer wings */}
      <div className="hero-float-stage" aria-hidden="true">
        <div className="float-card float-card-l1">
          <div className="fc-head">
            <span className="fc-av" />
            <span className="fc-bar fc-bar-sm" />
          </div>
          <span className="fc-bar fc-bar-lg" />
          <span className="fc-bar fc-bar-md" />
          <div className="fc-metrics">
            <ThumbsUp size={13} strokeWidth={2.2} />
            <Heart size={13} strokeWidth={2.2} />
            <span>312</span>
          </div>
        </div>

        <div className="float-chip float-chip-l2">
          <MessageSquare size={13} strokeWidth={2} />
          <span>86</span>
        </div>

        <div className="float-icon float-icon-l3">
          <Flame size={20} strokeWidth={1.8} />
        </div>

        <div className="float-chip float-chip-r1">
          <ThumbsUp size={13} strokeWidth={2.2} />
          <span>1,248</span>
        </div>

        <div className="float-icon float-icon-r2">
          <Heart size={20} strokeWidth={1.8} />
        </div>

        <div className="float-card float-card-r3">
          <div className="fc-head">
            <span className="fc-av" />
            <span className="fc-bar fc-bar-sm" />
          </div>
          <span className="fc-bar fc-bar-lg" />
          <span className="fc-bar fc-bar-md" />
          <div className="fc-metrics">
            <Award size={13} strokeWidth={2.2} />
            <ThumbsUp size={13} strokeWidth={2.2} />
            <span>97</span>
          </div>
        </div>
      </div>

      <div className="in">
        <p className="hero-badge mono">LinkedIn Wrapped</p>

        <h1 className="hero-year-3d" id="h-hero" aria-label="2026 LinkedIn Wrapped">
          2026
        </h1>

        <p className="hero-tagline">
          <span>YOUR LINKEDIN YEAR,</span>{' '}
          <span className="hero-tagline-hl">UNWRAPPED.</span>
        </p>

        <form className="hero-scrape" onSubmit={onScrapeSubmit} noValidate>
          <label className="hero-scrape-label" htmlFor="hero-url-input">
            LinkedIn profile or company page
          </label>
          <div className="hero-scrape-bar">
            <div className="hero-scrape-field">
              <input
                id="hero-url-input"
                type="text"
                inputMode="url"
                value={urlInput}
                onChange={(e) => onUrlInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && urlInput) onUrlInputChange('');
                }}
                placeholder="linkedin.com/in/your-name"
                disabled={isScraping}
              />
              {urlInput && !isScraping && (
                <button
                  type="button"
                  className="hero-scrape-clear"
                  aria-label="Clear LinkedIn URL"
                  onClick={() => onUrlInputChange('')}
                >
                  ×
                </button>
              )}
            </div>
            <button type="submit" className="hero-scrape-btn" disabled={isScraping}>
              {isScraping ? 'Creating…' : 'Create my Wrapped'}
            </button>
          </div>
        </form>

        <p className="countdown mono" id="countdown">
          {countdown.ended ? (
            <b>2026 is a wrap</b>
          ) : (
            <>
              <span>2026 closes in</span>
              <b>{countdown.value}</b>
            </>
          )}
        </p>

        <p className="hero-note mono">
          Direct public profile scraping · PDF &amp; CSV upload ready · Unofficial
        </p>

        <a
          className="cue"
          href="#make"
          aria-label="Skip to the generator"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('make');
          }}
        />
      </div>
    </section>
  );
};
