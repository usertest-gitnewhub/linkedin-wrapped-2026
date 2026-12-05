import React, { useEffect, useRef, useState } from 'react';
import {
  THEMES,
  THEME_ORDER,
  type ExportFormat,
  type ScrapeResponse,
  type ThemeId,
  type WrappedState,
} from '../types/wrapped';
import {
  CARD_EXPORT_H,
  fileToDataUrl,
  getInitials,
  loadImage,
  renderWrappedCanvas,
  renderWrappedCanvasForCard,
  toGrayscaleCanvas,
  type LoadedMedia,
} from '../utils/canvasRenderer';

interface WrappedGeneratorProps {
  state: WrappedState;
  setState: React.Dispatch<React.SetStateAction<WrappedState>>;
  urlInput: string;
  onUrlInputChange: (val: string) => void;
  rawProfileText: string;
  onRawProfileTextChange: (val: string) => void;
  showPasteBox: boolean;
  onTogglePasteBox: () => void;
  onScrapeSubmit: (e: React.FormEvent) => void;
  onPdfUpload: (file: File) => void;
  onCsvUpload: (file: File) => void;
  isScraping: boolean;
  scrapeError: string | null;
  scrapeInfo: ScrapeResponse | null;
  onClearAll: () => void;
  onToast: (msg: string) => void;
}

export const WrappedGenerator: React.FC<WrappedGeneratorProps> = ({
  state,
  setState,
  urlInput,
  onUrlInputChange,
  rawProfileText,
  onRawProfileTextChange,
  showPasteBox,
  onTogglePasteBox,
  onScrapeSubmit,
  onPdfUpload,
  onCsvUpload,
  isScraping,
  scrapeError,
  scrapeInfo,
  onClearAll,
  onToast,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const stageFlashRef = useRef<HTMLSpanElement>(null);
  const mediaRef = useRef<LoadedMedia>({ photo: null, photoGray: null, collage: [] });

  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [mediaTick, setMediaTick] = useState(0);
  const [armedClear, setArmedClear] = useState(false);
  const [modalUrl, setModalUrl] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    if (!modalUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        URL.revokeObjectURL(modalUrl);
        setModalUrl(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalUrl]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
      try {
        const ok = navigator.canShare({
          files: [new File([new Blob(['x'])], 'x.png', { type: 'image/png' })],
        });
        setCanNativeShare(ok);
      } catch {
        setCanNativeShare(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!document.fonts) {
      setFontsLoaded(true);
      return;
    }
    const faces = [
      '400 20px Figtree',
      '600 20px Figtree',
      '700 20px Figtree',
      '800 20px Figtree',
      '600 20px Archivo',
      'expanded 600 20px Archivo',
      'expanded 800 20px Archivo',
    ];
    Promise.allSettled(faces.map((f) => document.fonts.load(f)))
      .then(() => document.fonts.ready)
      .then(() => setFontsLoaded(true));
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      let photoImg: HTMLImageElement | null = null;
      let photoGray: HTMLCanvasElement | null = null;
      if (state.photo) {
        try {
          photoImg = await loadImage(state.photo);
          photoGray = toGrayscaleCanvas(photoImg);
        } catch {
          photoImg = null;
          photoGray = null;
        }
      }
      const collageImgs: HTMLImageElement[] = [];
      for (const src of state.c2.images) {
        try {
          collageImgs.push(await loadImage(src));
        } catch {
          // skip unreadable image
        }
      }
      if (!cancelled) {
        mediaRef.current = { photo: photoImg, photoGray, collage: collageImgs };
        setMediaTick((n) => n + 1);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [state.photo, state.c2.images]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const H = state.format === 'story' ? 1920 : CARD_EXPORT_H;
    stage.style.setProperty('--ar', (1080 / H).toFixed(4));
    const raf = requestAnimationFrame(() => {
      renderWrappedCanvas(canvas, state, mediaRef.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [state, fontsLoaded, mediaTick]);

  const triggerStageFlash = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = stageFlashRef.current;
    if (!el) return;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  };

  const triggerCameraBurst = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cam = document.createElement('div');
    cam.className = 'camera';
    cam.innerHTML = '<div class="white"></div>';
    document.body.appendChild(cam);
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => {
        const f = document.createElement('span');
        const size = 160 + Math.random() * 220;
        const x = Math.random() * window.innerWidth;
        const y = Math.random() * window.innerHeight;
        f.className = 'flash';
        f.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;--r:${Math.round(Math.random() * 180)}deg`;
        f.innerHTML = '<i></i><i></i>';
        cam.appendChild(f);
        window.setTimeout(() => f.remove(), 800);
      }, i * 110 + Math.random() * 70);
    }
    window.setTimeout(() => cam.remove(), 1600);
  };

  const setActiveCard = (idx: 0 | 1) => {
    if (state.active === idx) return;
    setState((prev) => ({ ...prev, active: idx }));
    triggerStageFlash();
  };

  const setTheme = (themeId: ThemeId) => {
    setState((prev) => {
      if (prev.active === 0) {
        return { ...prev, c1: { ...prev.c1, theme: themeId } };
      }
      return { ...prev, c2: { ...prev.c2, theme: themeId } };
    });
    triggerStageFlash();
  };

  const reswirl = () => {
    const nextSeed = Math.floor(Math.random() * 1e9);
    setState((prev) => {
      if (prev.active === 0) {
        return { ...prev, c1: { ...prev.c1, seed: nextSeed } };
      }
      return { ...prev, c2: { ...prev.c2, seed: nextSeed } };
    });
    triggerStageFlash();
  };

  const setFormat = (format: ExportFormat) => {
    setState((prev) => ({ ...prev, format }));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file, 1000);
      setState((prev) => ({ ...prev, photo: dataUrl }));
    } catch {
      onToast("That image couldn't be read. Try a JPG or PNG.");
    }
  };

  const handleCollageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - state.c2.images.length);
    e.target.value = '';
    if (!files.length) return;
    const loaded: string[] = [];
    let failed = 0;
    for (const f of files) {
      try {
        loaded.push(await fileToDataUrl(f, 800));
      } catch {
        failed++;
      }
    }
    if (failed) {
      onToast(
        failed === 1
          ? "One image couldn't be read. Try a JPG or PNG."
          : `${failed} images couldn't be read. Try JPG or PNG.`,
      );
    }
    if (loaded.length) {
      setState((prev) => ({
        ...prev,
        active: 1,
        c2: { ...prev.c2, images: [...prev.c2.images, ...loaded].slice(0, 4) },
      }));
    }
  };

  const exportFileName = (cardIdx: 0 | 1 = state.active) => {
    const slug =
      (state.name || '')
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-') || 'profile';
    return `linkedin-wrapped-2026-${slug}-${cardIdx ? 'top-moments' : 'year'}${
      state.format === 'card' ? '-card' : ''
    }.png`;
  };

  const triggerDownloadUrl = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const exportCardBlob = (cardIdx: 0 | 1, offscreen?: HTMLCanvasElement): Promise<Blob> => {
    const target = offscreen || canvasRef.current;
    if (!target) return Promise.reject(new Error('Canvas unavailable'));
    renderWrappedCanvasForCard(target, state, cardIdx, mediaRef.current);
    return new Promise((res, rej) =>
      target.toBlob((b) => (b ? res(b) : rej(new Error('Export failed'))), 'image/png'),
    );
  };

  const exportBlob = (): Promise<Blob> => exportCardBlob(state.active);

  const handleDownload = async () => {
    triggerCameraBurst();
    try {
      const blob = await exportBlob();
      const filename = exportFileName(state.active);
      const url = URL.createObjectURL(blob);
      triggerDownloadUrl(url, filename);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      onToast(`That's a wrap · saved ${filename}`);
    } catch {
      try {
        const blob = await exportBlob();
        const url = URL.createObjectURL(blob);
        setModalUrl(url);
      } catch {
        onToast('Something went wrong making the image. Try again.');
      }
    }
  };

  const handleDownloadBoth = async () => {
    triggerCameraBurst();
    try {
      const offscreen = document.createElement('canvas');
      for (const idx of [0, 1] as const) {
        const blob = await exportCardBlob(idx, offscreen);
        const filename = exportFileName(idx);
        const url = URL.createObjectURL(blob);
        triggerDownloadUrl(url, filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        if (idx === 0) await new Promise((r) => window.setTimeout(r, 220));
      }
      onToast('Saved both Card 1 and Card 2 PNGs');
    } catch {
      onToast('Could not export both cards. Try downloading one at a time.');
    }
  };

  const handleShare = async () => {
    try {
      const blob = await exportBlob();
      const file = new File([blob], exportFileName(), { type: 'image/png' });
      await navigator.share({ files: [file], title: 'My LinkedIn Wrapped 2026' });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        onToast("Sharing isn't available here. Use Download instead.");
      }
    }
  };

  const handleArmedClear = () => {
    if (armedClear) {
      setArmedClear(false);
      onClearAll();
      return;
    }
    setArmedClear(true);
    window.setTimeout(() => setArmedClear(false), 3500);
  };

  const activeCard = state.active === 0 ? state.c1 : state.c2;
  const activeTheme = THEMES[activeCard.theme];
  const exportH = state.format === 'story' ? 1920 : CARD_EXPORT_H;

  return (
    <>
      <section className="make wiped" id="make" data-wipe aria-labelledby="h-make">
        <div className="wipe-band" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="in">
          <div className="make-head" data-wipe-head>
            <p className="kicker">Your red carpet moment</p>
            <h2 className="h2" id="h-make">
              Make yours
            </h2>
            <p className="sub">
              Import directly from any public LinkedIn URL, or upload your LinkedIn Save-to-PDF file or Shares.csv.
            </p>
          </div>

          <div className="layout">
            <form className="form" id="form" autoComplete="off" onSubmit={onScrapeSubmit} noValidate>
              {/* Direct LinkedIn Extractor Panel */}
              <div className="scrape-panel">
                <div className="field">
                  <label htmlFor="scrape-url">LinkedIn profile link</label>
                  <div className="scrape-row">
                    <input
                      id="scrape-url"
                      type="url"
                      value={urlInput}
                      onChange={(e) => onUrlInputChange(e.target.value)}
                      placeholder="https://www.linkedin.com/in/your-handle"
                      disabled={isScraping}
                    />
                    <button type="submit" className="hero-scrape-btn" disabled={isScraping}>
                      {isScraping ? 'Extracting…' : 'Scrape link'}
                    </button>
                  </div>
                </div>

                <div className="row">
                  <input
                    type="file"
                    id="pdf-upload"
                    className="vh"
                    accept="application/pdf,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onPdfUpload(file);
                    }}
                  />
                  <label htmlFor="pdf-upload" className="btn-ghost">
                    Upload LinkedIn PDF
                  </label>

                  <input
                    type="file"
                    id="csv-upload"
                    className="vh"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onCsvUpload(file);
                    }}
                  />
                  <label htmlFor="csv-upload" className="btn-ghost">
                    Upload Shares.csv
                  </label>

                  <button type="button" className="link" onClick={onTogglePasteBox}>
                    {showPasteBox ? 'Hide paste box' : 'Or paste profile text'}
                  </button>
                </div>

                <p className="hint">
                  On any LinkedIn profile, click <b>More → Save to PDF</b> to import full Experience &amp; Education
                  even for private profiles.
                </p>

                {showPasteBox && (
                  <div className="field">
                    <label htmlFor="raw-profile-text">Paste LinkedIn profile / posts text</label>
                    <textarea
                      id="raw-profile-text"
                      value={rawProfileText}
                      onChange={(e) => onRawProfileTextChange(e.target.value)}
                      placeholder="Select all & copy your LinkedIn profile page (or About, Experience, Skills, Activity) and paste here..."
                    />
                  </div>
                )}

                {scrapeError && (
                  <div className="scrape-error" role="alert">
                    <div>{scrapeError}</div>
                  </div>
                )}

                {scrapeInfo && !scrapeError && (
                  <div className="scrape-meta">
                    <div>{scrapeInfo.profileSummary}</div>
                    {scrapeInfo.sources.length > 0 && (
                      <div className="scrape-sources">
                        <span>Sources:</span>
                        {scrapeInfo.sources.map((src, i) => (
                          <a key={`${src.uri}-${i}`} href={src.uri} target="_blank" rel="noopener noreferrer">
                            {src.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="notice">
                <p>
                  {state.name
                    ? `Editing ${state.name}'s Wrapped · saved in this browser.`
                    : 'Import a LinkedIn PDF / URL above or fill in your details below.'}
                </p>
                <div className="btns">
                  <button
                    type="button"
                    className={`link${armedClear ? ' is-armed' : ''}`}
                    onClick={handleArmedClear}
                  >
                    {armedClear ? 'Tap again to clear' : 'Clear all'}
                  </button>
                </div>
              </div>

              {/* Section: Both cards / About you */}
              <section className="sec" id="sec-you" aria-labelledby="h-you">
                <div className="sec-h">
                  <p className="kicker">Both cards</p>
                  <h3 id="h-you">About you</h3>
                </div>

                <div className="grid2">
                  <div className="field">
                    <label htmlFor="f-name">Your name</label>
                    <input
                      type="text"
                      id="f-name"
                      maxLength={40}
                      placeholder="Full name"
                      value={state.name}
                      onChange={(e) => setState((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="f-link">Profile link</label>
                    <input
                      type="text"
                      id="f-link"
                      maxLength={60}
                      placeholder="linkedin.com/in/username"
                      value={state.link}
                      onChange={(e) => setState((p) => ({ ...p, link: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="f-header">Top line</label>
                  <input
                    type="text"
                    id="f-header"
                    maxLength={34}
                    placeholder="My Year on LinkedIn"
                    value={state.header}
                    onChange={(e) => setState((p) => ({ ...p, header: e.target.value }))}
                  />
                </div>

                <div className="photo">
                  <div className={`thumb${state.bw ? ' bw' : ''}`} aria-hidden="true">
                    {state.photo ? <img src={state.photo} alt="" /> : getInitials(state.name)}
                  </div>
                  <div className="photo-ctl">
                    <span className="lbl">Photo</span>
                    <div className="row">
                      <input
                        type="file"
                        id="photo-input"
                        className="vh"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                      />
                      <label htmlFor="photo-input" className="btn-ghost">
                        {state.photo ? 'Change photo' : 'Upload photo'}
                      </label>
                      {state.photo && (
                        <button
                          type="button"
                          className="link"
                          onClick={() => setState((p) => ({ ...p, photo: null }))}
                        >
                          Remove
                        </button>
                      )}
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={state.bw}
                          onChange={(e) => setState((p) => ({ ...p, bw: e.target.checked }))}
                        />
                        Black and white
                      </label>
                    </div>
                    <p className="hint">
                      Auto-imported when public, or upload your own square portrait. Without a photo, your initials go
                      there.
                    </p>
                  </div>
                </div>
              </section>

              {/* Section: Card 1 */}
              <section
                className={`sec${state.active === 0 ? ' is-live' : ''}`}
                id="sec-c1"
                onFocus={() => setActiveCard(0)}
                aria-labelledby="h-c1"
              >
                <div className="sec-h">
                  <p className="kicker">Card 1</p>
                  <h3 id="h-c1">Your year</h3>
                  <p className="desc">Your top themes, highlights, and two headline numbers.</p>
                </div>

                <div className="field">
                  <label htmlFor="c1-title">Card title</label>
                  <input
                    type="text"
                    id="c1-title"
                    maxLength={30}
                    placeholder="My Year in Review"
                    value={state.c1.title}
                    onChange={(e) =>
                      setState((p) => ({ ...p, c1: { ...p.c1, title: e.target.value } }))
                    }
                  />
                  <p className="hint">Try My Year in Shipping, Hiring, Design or Engineering.</p>
                </div>

                <div className="grid2">
                  <div className="stack">
                    <div className="field">
                      <label htmlFor="c1-la">Left list heading</label>
                      <input
                        type="text"
                        id="c1-la"
                        maxLength={26}
                        placeholder="Top Focus Areas"
                        value={state.c1.listA.label}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, listA: { ...p.c1.listA, label: e.target.value } },
                          }))
                        }
                      />
                    </div>
                    <ol className="items">
                      {state.c1.listA.items.map((item, idx) => (
                        <li key={`la-${idx}`}>
                          <span aria-hidden="true">{idx + 1}</span>
                          <input
                            type="text"
                            maxLength={34}
                            aria-label={`Left list, item ${idx + 1}`}
                            value={item}
                            onChange={(e) => {
                              const next = [...state.c1.listA.items] as [string, string, string, string, string];
                              next[idx] = e.target.value;
                              setState((p) => ({
                                ...p,
                                c1: { ...p.c1, listA: { ...p.c1.listA, items: next } },
                              }));
                            }}
                          />
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="stack">
                    <div className="field">
                      <label htmlFor="c1-lb">Right list heading</label>
                      <input
                        type="text"
                        id="c1-lb"
                        maxLength={26}
                        placeholder="Top 5 Highlights"
                        value={state.c1.listB.label}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, listB: { ...p.c1.listB, label: e.target.value } },
                          }))
                        }
                      />
                    </div>
                    <ol className="items">
                      {state.c1.listB.items.map((item, idx) => (
                        <li key={`lb-${idx}`}>
                          <span aria-hidden="true">{idx + 1}</span>
                          <input
                            type="text"
                            maxLength={34}
                            aria-label={`Right list, item ${idx + 1}`}
                            value={item}
                            onChange={(e) => {
                              const next = [...state.c1.listB.items] as [string, string, string, string, string];
                              next[idx] = e.target.value;
                              setState((p) => ({
                                ...p,
                                c1: { ...p.c1, listB: { ...p.c1.listB, items: next } },
                              }));
                            }}
                          />
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                <div className="grid2">
                  <div className="stack">
                    <div className="field">
                      <label htmlFor="c1-sa-l">Left stat label</label>
                      <input
                        type="text"
                        id="c1-sa-l"
                        maxLength={24}
                        placeholder="Highlight"
                        value={state.c1.statA.label}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, statA: { ...p.c1.statA, label: e.target.value } },
                          }))
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="c1-sa-v">Left stat value</label>
                      <input
                        type="text"
                        id="c1-sa-v"
                        maxLength={24}
                        placeholder="Value or ∞"
                        value={state.c1.statA.value}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, statA: { ...p.c1.statA, value: e.target.value } },
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="stack">
                    <div className="field">
                      <label htmlFor="c1-sb-l">Right stat label</label>
                      <input
                        type="text"
                        id="c1-sb-l"
                        maxLength={24}
                        placeholder="Top Domain"
                        value={state.c1.statB.label}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, statB: { ...p.c1.statB, label: e.target.value } },
                          }))
                        }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="c1-sb-v">Right stat value</label>
                      <input
                        type="text"
                        id="c1-sb-v"
                        maxLength={30}
                        placeholder="Specialty"
                        value={state.c1.statB.value}
                        onChange={(e) =>
                          setState((p) => ({
                            ...p,
                            c1: { ...p.c1, statB: { ...p.c1.statB, value: e.target.value } },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
                <p className="hint">Type ∞ as a value to render the large infinity symbol.</p>
              </section>

              {/* Section: Card 2 */}
              <section
                className={`sec${state.active === 1 ? ' is-live' : ''}`}
                id="sec-c2"
                onFocus={() => setActiveCard(1)}
                aria-labelledby="h-c2"
              >
                <div className="sec-h">
                  <p className="kicker">Card 2</p>
                  <h3 id="h-c2">Top moments</h3>
                  <p className="desc">Your standout milestones, posts, and network moments.</p>
                </div>

                <div className="field">
                  <label htmlFor="c2-title">Card title</label>
                  <input
                    type="text"
                    id="c2-title"
                    maxLength={30}
                    placeholder="My Top Moments"
                    value={state.c2.title}
                    onChange={(e) =>
                      setState((p) => ({ ...p, c2: { ...p.c2, title: e.target.value } }))
                    }
                  />
                </div>

                <div className="field">
                  <span className="lbl">Collage images, up to 4</span>
                  <div className="collage">
                    {state.c2.images.map((src, i) => (
                      <div className="slot" key={`col-${i}`}>
                        <img src={src} alt={`Collage ${i + 1}`} />
                        <button
                          type="button"
                          className="x"
                          aria-label={`Remove collage image ${i + 1}`}
                          onClick={() =>
                            setState((p) => ({
                              ...p,
                              active: 1,
                              c2: { ...p.c2, images: p.c2.images.filter((_, idx) => idx !== i) },
                            }))
                          }
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {state.c2.images.length < 4 && (
                      <>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          id="collage-input"
                          className="vh"
                          onFocus={() => setActiveCard(1)}
                          onChange={handleCollageUpload}
                        />
                        <label htmlFor="collage-input" className="add">
                          {state.c2.images.length ? 'Add' : 'Add images'}
                        </label>
                      </>
                    )}
                  </div>
                  <p className="hint">
                    Post screenshots, event photos, or covers. With none, your portrait is used.
                  </p>
                </div>

                <div className="st" role="group" aria-label="Card 2 stats">
                  <div className="st-head" aria-hidden="true">
                    <span />
                    <span>Label</span>
                    <span>Main text</span>
                    <span>Small line</span>
                  </div>
                  {state.c2.blocks.map((block, idx) => (
                    <div className="st-row" key={`b-${idx}`}>
                      <span className="st-n" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        maxLength={24}
                        aria-label={`Stat ${idx + 1} label`}
                        placeholder="Label"
                        value={block.label}
                        onChange={(e) => {
                          const next = [...state.c2.blocks] as WrappedState['c2']['blocks'];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setState((p) => ({ ...p, c2: { ...p.c2, blocks: next } }));
                        }}
                      />
                      <input
                        type="text"
                        maxLength={40}
                        aria-label={`Stat ${idx + 1} main text`}
                        placeholder="Main highlight"
                        value={block.value}
                        onChange={(e) => {
                          const next = [...state.c2.blocks] as WrappedState['c2']['blocks'];
                          next[idx] = { ...next[idx], value: e.target.value };
                          setState((p) => ({ ...p, c2: { ...p.c2, blocks: next } }));
                        }}
                      />
                      <input
                        type="text"
                        maxLength={32}
                        aria-label={`Stat ${idx + 1} small line`}
                        placeholder="Context or metric"
                        value={block.sub}
                        onChange={(e) => {
                          const next = [...state.c2.blocks] as WrappedState['c2']['blocks'];
                          next[idx] = { ...next[idx], sub: e.target.value };
                          setState((p) => ({ ...p, c2: { ...p.c2, blocks: next } }));
                        }}
                      />
                    </div>
                  ))}
                </div>
                <p className="hint">Numbers in the small line automatically print in bold.</p>
              </section>

              <button
                type="button"
                className="btn-ghost jump"
                onClick={() =>
                  document.getElementById('preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              >
                Back to preview
              </button>
            </form>

            {/* Sticky Phone Preview */}
            <aside className="preview" id="preview" aria-label="Card preview">
              <div className="tabs" role="tablist" aria-label="Choose a card">
                <button
                  type="button"
                  className="tab"
                  role="tab"
                  aria-selected={state.active === 0}
                  onClick={() => setActiveCard(0)}
                >
                  Card 1 · Your year
                </button>
                <button
                  type="button"
                  className="tab"
                  role="tab"
                  aria-selected={state.active === 1}
                  onClick={() => setActiveCard(1)}
                >
                  Card 2 · Moments
                </button>
              </div>

              <div
                className="screen"
                style={
                  {
                    '--g1': activeTheme.glow[0],
                    '--g2': activeTheme.glow[1],
                    '--g3': activeTheme.glow[2],
                  } as React.CSSProperties
                }
              >
                <div className="aura" aria-hidden="true" />
                <div className="stage" ref={stageRef}>
                  <canvas
                    ref={canvasRef}
                    width={1080}
                    height={1920}
                    role="img"
                    aria-label={`Preview of card ${state.active + 1}: ${activeCard.title || 'untitled'}, ${activeTheme.name} colour`}
                  />
                  <span className="stage-flash" ref={stageFlashRef} aria-hidden="true" />
                </div>
              </div>

              <div className="controls">
                <div className="ctl-row">
                  <span className="lbl">Colour</span>
                  <div className="swatches">
                    {THEME_ORDER.map((id) => {
                      const theme = THEMES[id];
                      return (
                        <button
                          key={id}
                          type="button"
                          className="sw"
                          title={theme.name}
                          aria-label={`${theme.name} colour`}
                          aria-pressed={activeCard.theme === id}
                          style={{ background: theme.accent }}
                          onClick={() => setTheme(id)}
                        />
                      );
                    })}
                  </div>
                  <button type="button" className="link" onClick={reswirl}>
                    New swirl
                  </button>
                </div>

                <div className="ctl-row">
                  <span className="lbl">Format</span>
                  <div className="seg">
                    <button
                      type="button"
                      aria-pressed={state.format === 'story'}
                      onClick={() => setFormat('story')}
                    >
                      Full screen 9:16
                    </button>
                    <button
                      type="button"
                      aria-pressed={state.format === 'card'}
                      onClick={() => setFormat('card')}
                    >
                      Card only
                    </button>
                  </div>
                </div>

                <button type="button" className="btn-main" onClick={handleDownload}>
                  Download PNG
                </button>

                <div className="share-row">
                  <button type="button" className="btn-ghost" onClick={handleDownloadBoth}>
                    Download both cards
                  </button>
                  {canNativeShare && (
                    <button type="button" className="btn-ghost" onClick={handleShare}>
                      Share
                    </button>
                  )}
                </div>

                <p className="save-hint">
                  Card {state.active + 1} · 1080 × {exportH}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </section>

      {modalUrl && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              URL.revokeObjectURL(modalUrl);
              setModalUrl(null);
            }
          }}
        >
          <div className="modal-box">
            <h2 id="modal-title">Save your card</h2>
            <p>Press and hold the image, or right-click it, and choose Save Image.</p>
            <img src={modalUrl} alt="Your finished Wrapped card" />
            <button
              type="button"
              className="btn-main"
              onClick={() => {
                URL.revokeObjectURL(modalUrl);
                setModalUrl(null);
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
