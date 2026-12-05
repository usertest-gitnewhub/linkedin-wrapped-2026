import React, { useEffect, useRef, useState } from 'react';
import {
  STORAGE_KEY,
  THEMES,
  createInitialState,
  type ScrapeResponse,
  type WrappedState,
} from './types/wrapped';
import { TopBar } from './components/TopBar';
import { HeroSection } from './components/HeroSection';
import { TickerBand } from './components/TickerBand';
import { ClosingToastSection } from './components/ClosingToastSection';
import { WrappedGenerator } from './components/WrappedGenerator';
import { CreatedBySection } from './components/CreatedBySection';

function loadSavedState(): WrappedState {
  const base = createInitialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<WrappedState>;
    if (!saved || typeof saved !== 'object') return base;

    const next: WrappedState = {
      ...base,
      active: saved.active === 1 ? 1 : 0,
      format: saved.format === 'card' ? 'card' : 'story',
      name: typeof saved.name === 'string' ? saved.name : '',
      link: typeof saved.link === 'string' ? saved.link : '',
      header: typeof saved.header === 'string' && saved.header ? saved.header : base.header,
      bw: typeof saved.bw === 'boolean' ? saved.bw : true,
      photo: typeof saved.photo === 'string' && saved.photo.startsWith('data:image/') ? saved.photo : null,
      c1: {
        ...base.c1,
        ...(saved.c1 || {}),
        theme: saved.c1?.theme && THEMES[saved.c1.theme] ? saved.c1.theme : base.c1.theme,
      },
      c2: {
        ...base.c2,
        ...(saved.c2 || {}),
        theme: saved.c2?.theme && THEMES[saved.c2.theme] ? saved.c2.theme : base.c2.theme,
        images: Array.isArray(saved.c2?.images)
          ? saved.c2.images.filter((x) => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 4)
          : [],
      },
    };
    return next;
  } catch {
    return base;
  }
}

export default function App() {
  const [state, setState] = useState<WrappedState>(loadSavedState);
  const [urlInput, setUrlInput] = useState('');
  const [rawProfileText, setRawProfileText] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [scrapeInfo, setScrapeInfo] = useState<ScrapeResponse | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(0);
  const scrapeAbortRef = useRef<AbortController | null>(null);
  const wipeRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2800);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        try {
          const lite: WrappedState = {
            ...state,
            photo: null,
            c2: { ...state.c2, images: [] },
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(lite));
        } catch {
          // storage unavailable
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !('IntersectionObserver' in window)) return;

    const landSection = (sec: HTMLElement) => {
      sec.dataset.played = '1';
      sec.querySelector('[data-wipe-head]')?.classList.remove('wipe-hold');
      if (sec.id === 'note') {
        sec.classList.add('entered');
        window.setTimeout(() => sec.classList.remove('entered'), 2400);
      }
    };

    const playBand = (sec: HTMLElement) => {
      if (sec.dataset.played) return;
      sec.dataset.played = '1';
      const band = sec.querySelector<HTMLElement>('.wipe-band');
      const head = sec.querySelector<HTMLElement>('[data-wipe-head]');
      if (!band || !head) return;
      if (sec.id !== 'note') {
        band.style.height = `${Math.round(head.getBoundingClientRect().bottom - sec.getBoundingClientRect().top + 32)}px`;
      }
      band.classList.remove('go');
      void band.offsetWidth;
      band.classList.add('go');
      window.setTimeout(() => landSection(sec), 430);
      window.setTimeout(() => band.classList.remove('go'), 1200);
    };

    const wipeIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            wipeIO.unobserve(e.target);
            const sec = e.target.closest<HTMLElement>('[data-wipe]');
            if (sec) playBand(sec);
          }
        });
      },
      { threshold: 0.35 },
    );

    document.querySelectorAll<HTMLElement>('[data-wipe]').forEach((sec) => {
      const head = sec.querySelector<HTMLElement>('[data-wipe-head]');
      if (head && head.getBoundingClientRect().top > window.innerHeight) {
        head.classList.add('wipe-hold');
        wipeIO.observe(head);
      }
    });

    return () => wipeIO.disconnect();
  }, []);

  const cutToSection = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sec = target.closest<HTMLElement>('[data-wipe]');
    if (reduceMotion) {
      target.scrollIntoView({ block: 'start' });
      return;
    }
    const w = wipeRef.current;
    if (!w) {
      target.scrollIntoView({ block: 'start' });
      return;
    }
    w.classList.remove('go');
    void w.offsetWidth;
    w.classList.add('go');
    window.setTimeout(() => {
      target.scrollIntoView({ block: 'start' });
      if (sec && !sec.dataset.played) {
        sec.dataset.played = '1';
        sec.querySelector('[data-wipe-head]')?.classList.remove('wipe-hold');
      }
    }, 430);
    window.setTimeout(() => w.classList.remove('go'), 1200);
  };

  const runExtraction = async (opts: {
    pdfBase64?: string;
    csvText?: string;
  } = {}) => {
    const trimmed = urlInput.trim();
    if (!trimmed && !rawProfileText.trim() && !opts.pdfBase64 && !opts.csvText) {
      setScrapeError('Enter a LinkedIn link, upload a LinkedIn PDF / Shares CSV, or paste profile text.');
      cutToSection('make');
      return;
    }

    scrapeAbortRef.current?.abort();
    const controller = new AbortController();
    scrapeAbortRef.current = controller;

    setIsScraping(true);
    setScrapeError(null);

    try {
      const resp = await fetch('/api/scrape-linkedin', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: trimmed || undefined,
          rawProfileText: rawProfileText.trim() || undefined,
          pdfBase64: opts.pdfBase64,
          csvText: opts.csvText,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        if (data?.requiresFreeInput) {
          setShowPasteBox(true);
        }
        setScrapeError(data?.error || 'Could not extract that LinkedIn profile.');
        cutToSection('make');
        return;
      }

      const result = data as ScrapeResponse;
      setScrapeInfo(result);
      if (result.wrapped.link && !urlInput.trim()) {
        setUrlInput(`https://www.${result.wrapped.link}`);
      }
      setState((prev) => {
        const isDifferentProfile =
          Boolean(trimmed) && prev.link && prev.link.toLowerCase() !== result.wrapped.link.toLowerCase();
        const nextPhoto = result.photoDataUrl ?? (isDifferentProfile ? null : prev.photo);
        const nextCollage =
          result.collageDataUrls && result.collageDataUrls.length > 0
            ? result.collageDataUrls.slice(0, 4)
            : isDifferentProfile
              ? []
              : prev.c2.images;
        return {
          ...prev,
          name: result.wrapped.name,
          link: result.wrapped.link,
          header: result.wrapped.header,
          photo: nextPhoto,
          c1: {
            ...prev.c1,
            ...result.wrapped.c1,
          },
          c2: {
            ...prev.c2,
            ...result.wrapped.c2,
            images: nextCollage,
          },
        };
      });

      showToast(`Imported ${result.wrapped.name}'s LinkedIn Wrapped`);
      cutToSection('make');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setScrapeError('Network error while extracting profile. Please try again.');
      cutToSection('make');
    } finally {
      if (scrapeAbortRef.current === controller) {
        scrapeAbortRef.current = null;
        setIsScraping(false);
      }
    }
  };

  const handleScrapeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runExtraction();
  };

  const handlePdfUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runExtraction({ pdfBase64: reader.result });
      }
    };
    reader.onerror = () => {
      setScrapeError('Could not read the selected PDF file.');
    };
    reader.readAsDataURL(file);
  };

  const handleCsvUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void runExtraction({ csvText: reader.result });
      }
    };
    reader.onerror = () => {
      setScrapeError('Could not read the selected CSV file.');
    };
    reader.readAsText(file);
  };

  const handleClearAll = () => {
    scrapeAbortRef.current?.abort();
    scrapeAbortRef.current = null;
    setIsScraping(false);
    setState((prev) => {
      const blank = createInitialState();
      return {
        ...blank,
        active: prev.active,
        format: prev.format,
        bw: prev.bw,
        c1: { ...blank.c1, theme: prev.c1.theme, seed: prev.c1.seed },
        c2: { ...blank.c2, theme: prev.c2.theme, seed: prev.c2.seed },
      };
    });
    setScrapeInfo(null);
    setScrapeError(null);
    setRawProfileText('');
    showToast('Cleared. Import a LinkedIn PDF, link, or enter your year.');
  };

  return (
    <div className="page">
      <TopBar onNavigate={cutToSection} />

      <HeroSection
        urlInput={urlInput}
        onUrlInputChange={setUrlInput}
        onScrapeSubmit={handleScrapeSubmit}
        isScraping={isScraping}
        onNavigate={cutToSection}
      />

      <TickerBand profileName={state.name} />

      <ClosingToastSection />

      <WrappedGenerator
        state={state}
        setState={setState}
        urlInput={urlInput}
        onUrlInputChange={setUrlInput}
        rawProfileText={rawProfileText}
        onRawProfileTextChange={setRawProfileText}
        showPasteBox={showPasteBox}
        onTogglePasteBox={() => setShowPasteBox((v) => !v)}
        onScrapeSubmit={handleScrapeSubmit}
        onPdfUpload={handlePdfUpload}
        onCsvUpload={handleCsvUpload}
        isScraping={isScraping}
        scrapeError={scrapeError}
        scrapeInfo={scrapeInfo}
        onClearAll={handleClearAll}
        onToast={showToast}
      />

      <CreatedBySection />

      <footer className="foot">
        <div className="in mono">
          <span>LinkedIn Wrapped · The class of 2026</span>
          <span>Unofficial · not affiliated with LinkedIn</span>
        </div>
      </footer>

      <div id="wipe" ref={wipeRef} aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <div className={`toast${toastMsg ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
