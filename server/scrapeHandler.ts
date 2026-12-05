import * as cheerio from 'cheerio';
import { extractText } from 'unpdf';
import {
  buildWrappedFromDraft,
  parseLinkedInHtmlFree,
  parseLinkedInSharesCsvFree,
  parseLinkedInTextFree,
  type ParsedProfileDraft,
} from './linkedinFreeParser.ts';

export interface ScrapeRequestBody {
  url?: unknown;
  rawProfileText?: unknown;
  pdfBase64?: unknown;
  csvText?: unknown;
}

export interface ScrapeHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function parseLinkedInUrl(rawInput: string): {
  valid: boolean;
  normalizedUrl?: string;
  canonicalDisplay?: string;
  slug?: string;
  profileType?: 'in' | 'company' | 'pub';
  error?: string;
} {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a LinkedIn profile URL.' };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(www\.)?([a-z]{2,3}\.)?linkedin\.com\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else if (/^[a-zA-Z0-9-]{3,100}$/.test(candidate)) {
      candidate = `https://www.linkedin.com/in/${candidate}`;
    } else {
      return {
        valid: false,
        error: 'Enter a valid LinkedIn URL (for example, linkedin.com/in/username).',
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only http and https URLs are supported.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!/^(?:[a-z0-9-]+\.)?linkedin\.com$/.test(host)) {
    return {
      valid: false,
      error: 'Only public linkedin.com profile links are supported.',
    };
  }

  const pathMatch = parsed.pathname.match(/^\/(in|company|pub)\/([^/?#]+)/i);
  if (!pathMatch) {
    return {
      valid: false,
      error: 'Please link directly to a LinkedIn profile (e.g. linkedin.com/in/username).',
    };
  }

  const profileType = pathMatch[1].toLowerCase() as 'in' | 'company' | 'pub';
  const slug = decodeURIComponent(pathMatch[2]).replace(/\/+$/, '');
  if (!slug || slug.length < 2) {
    return { valid: false, error: 'Could not read the profile handle from that URL.' };
  }

  const normalizedUrl = `https://www.linkedin.com/${profileType}/${encodeURIComponent(slug)}/`;
  const canonicalDisplay = `linkedin.com/${profileType}/${slug}`;

  return {
    valid: true,
    normalizedUrl,
    canonicalDisplay,
    slug,
    profileType,
  };
}

function isAllowedLinkedInCdn(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:') return false;
    return /^(?:[a-z0-9-]+\.)?licdn\.com$/i.test(u.hostname);
  } catch {
    return false;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class TtlLruCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly ttlMs: number;

  constructor(maxEntries: number, ttlMs: number) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T): void {
    if (this.store.has(key)) this.store.delete(key);
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
    if (this.store.size > this.maxEntries) {
      const oldest = this.store.keys().next().value;
      if (oldest) this.store.delete(oldest);
    }
  }
}

interface CachedDirectScrape {
  html: string;
  blocked: boolean;
  notFound: boolean;
  draft: ParsedProfileDraft | null;
  photoDataUrl: string | null;
  collageDataUrls: string[];
}

const IMAGE_CACHE = new TtlLruCache<string>(120, 20 * 60 * 1000);
const PROFILE_CACHE = new TtlLruCache<CachedDirectScrape>(60, 10 * 60 * 1000);
const IN_FLIGHT_PROFILES = new Map<string, Promise<CachedDirectScrape>>();

async function fetchImageAsDataUrl(imageUrl: string): Promise<string | null> {
  if (!isAllowedLinkedInCdn(imageUrl)) return null;
  if (/ghost|static\.licdn\.com\/aero-v1|default-avatar/i.test(imageUrl)) {
    return null;
  }
  const cached = IMAGE_CACHE.get(imageUrl);
  if (cached) return cached;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(imageUrl, {
      signal: controller.signal,
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/png,*/*;q=0.8',
      },
    });
    if (!resp.ok) return null;
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) return null;
    const bytes = new Uint8Array(await resp.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 3 * 1024 * 1024) return null;
    const dataUrl = `data:${contentType.split(';')[0]};base64,${uint8ArrayToBase64(bytes)}`;
    IMAGE_CACHE.set(imageUrl, dataUrl);
    return dataUrl;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

interface DirectFetchResult {
  httpStatus: number | null;
  blocked: boolean;
  notFound: boolean;
  html: string;
}

const SOCIAL_PREVIEW_AGENTS = [
  'WhatsApp/2.23.20.0',
  'Twitterbot/1.0',
  'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
];

async function fetchPublicLinkedInHtml(targetUrl: string): Promise<DirectFetchResult> {
  let lastStatus: number | null = null;
  let sawBlocked = false;

  for (const userAgent of SOCIAL_PREVIEW_AGENTS) {
    let currentUrl = targetUrl;

    for (let hop = 0; hop < 3; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const resp = await fetch(currentUrl, {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent': userAgent,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Cache-Control': 'no-cache',
          },
        });
        lastStatus = resp.status;

        if (resp.status >= 300 && resp.status < 400) {
          const loc = resp.headers.get('location');
          if (!loc) break;
          const nextUrl = new URL(loc, currentUrl);
          if (
            (nextUrl.protocol !== 'https:' && nextUrl.protocol !== 'http:') ||
            !/^(?:[a-z0-9-]+\.)?linkedin\.com$/i.test(nextUrl.hostname)
          ) {
            break;
          }
          if (/\/authwall|\/login|\/uas\/login/i.test(nextUrl.pathname)) {
            sawBlocked = true;
            break;
          }
          currentUrl = nextUrl.toString();
          continue;
        }

        if (resp.status === 404) {
          return { httpStatus: 404, blocked: false, notFound: true, html: '' };
        }

        if (resp.status === 999 || resp.status === 403 || resp.status === 429) {
          sawBlocked = true;
          break;
        }

        if (resp.ok) {
          const html = await resp.text();
          const $ = cheerio.load(html);
          const title = $('title').text().trim();
          const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
          const ogDesc = $('meta[property="og:description"]').attr('content')?.trim() || '';
          if (/profile not found|page not found/i.test(title)) {
            return { httpStatus: 404, blocked: false, notFound: true, html: '' };
          }
          if (/sign in|join linkedin|security verification/i.test(title) && !ogDesc && !ogTitle) {
            sawBlocked = true;
            break;
          }
          return { httpStatus: resp.status, blocked: false, notFound: false, html };
        }
        break;
      } catch {
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return {
    httpStatus: lastStatus,
    blocked: sawBlocked || lastStatus === 999 || lastStatus === 403,
    notFound: lastStatus === 404,
    html: '',
  };
}

function createEmptyDraft(): ParsedProfileDraft {
  return {
    name: '',
    headline: '',
    location: '',
    badge: '',
    currentRole: '',
    currentCompany: '',
    followers: '',
    connections: '',
    skills: [],
    peers: [],
    experiences: [],
    education: [],
    honors: [],
    languages: [],
    posts: [],
    topPost: null,
    topMonth: null,
    totalPosts2026: 0,
  };
}

function mergeDrafts(base: ParsedProfileDraft, extra: Partial<ParsedProfileDraft>): ParsedProfileDraft {
  return {
    name: extra.name || base.name,
    headline: extra.headline || base.headline,
    location: extra.location || base.location,
    badge: extra.badge || base.badge,
    currentRole: extra.currentRole || base.currentRole,
    currentCompany: extra.currentCompany || base.currentCompany,
    followers: extra.followers || base.followers,
    connections: extra.connections || base.connections,
    skills: extra.skills?.length ? extra.skills : base.skills,
    peers: extra.peers?.length ? extra.peers : base.peers,
    experiences: extra.experiences?.length ? extra.experiences : base.experiences,
    education: extra.education?.length ? extra.education : base.education,
    honors: extra.honors?.length ? extra.honors : base.honors,
    languages: extra.languages?.length ? extra.languages : base.languages,
    posts: extra.posts?.length ? extra.posts : base.posts,
    topPost: extra.topPost || base.topPost,
    topMonth: extra.topMonth || base.topMonth,
    totalPosts2026: extra.totalPosts2026 || base.totalPosts2026,
    profileUrlFromDoc: extra.profileUrlFromDoc || base.profileUrlFromDoc,
  };
}

export async function handleScrapeLinkedIn(body: ScrapeRequestBody): Promise<ScrapeHandlerResult> {
  try {
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    const rawProfileText =
      typeof body?.rawProfileText === 'string' ? body.rawProfileText.trim().slice(0, 40000) : '';
    const pdfBase64 = typeof body?.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
    const csvText = typeof body?.csvText === 'string' ? body.csvText.trim().slice(0, 400000) : '';

    const hasLocalDocs = Boolean(rawProfileText || pdfBase64 || csvText);

    const parsedUrl = rawUrl ? parseLinkedInUrl(rawUrl) : null;
    if (rawUrl && parsedUrl && !parsedUrl.valid) {
      return { status: 400, body: { error: parsedUrl.error || 'Invalid LinkedIn URL.' } };
    }
    if (!rawUrl && !hasLocalDocs) {
      return {
        status: 400,
        body: { error: 'Enter a LinkedIn URL, or upload your LinkedIn PDF / Shares CSV / profile text.' },
      };
    }

    const startedAt = Date.now();
    let fromCache = false;
    let draft: ParsedProfileDraft | null = null;
    let photoDataUrl: string | null = null;
    let collageDataUrls: string[] = [];
    const methodsUsed: string[] = [];

    if (pdfBase64) {
      const cleanedB64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '');
      let bytes: Uint8Array;
      try {
        bytes = base64ToUint8Array(cleanedB64);
      } catch {
        return { status: 400, body: { error: 'Invalid PDF base64 encoding.' } };
      }
      if (bytes.length === 0 || bytes.length > 5 * 1024 * 1024) {
        return { status: 400, body: { error: 'PDF file must be under 5 MB.' } };
      }
      const pdfResult = await extractText(bytes, { mergePages: true });
      const pdfText = Array.isArray(pdfResult.text) ? pdfResult.text.join('\n') : String(pdfResult.text || '');
      if (pdfText.trim().length > 20) {
        draft = parseLinkedInTextFree(pdfText);
        methodsUsed.push('linkedin-pdf');
      }
    }

    if (rawProfileText) {
      const textDraft = parseLinkedInTextFree(rawProfileText);
      draft = draft ? mergeDrafts(draft, textDraft) : textDraft;
      methodsUsed.push('pasted-text');
    }

    if (csvText) {
      const csvDraft = parseLinkedInSharesCsvFree(csvText);
      draft = draft ? mergeDrafts(draft, csvDraft) : mergeDrafts(createEmptyDraft(), csvDraft);
      methodsUsed.push('shares-csv');
    }

    let directFetchBlocked = false;
    let directFetchNotFound = false;
    if (parsedUrl?.valid && parsedUrl.normalizedUrl && parsedUrl.canonicalDisplay && parsedUrl.slug) {
      const targetUrl = parsedUrl.normalizedUrl;
      let directScrape = PROFILE_CACHE.get(targetUrl);
      if (directScrape) {
        fromCache = true;
      } else {
        let pending = IN_FLIGHT_PROFILES.get(targetUrl);
        if (!pending) {
          pending = (async (): Promise<CachedDirectScrape> => {
            const direct = await fetchPublicLinkedInHtml(targetUrl);
            if (!direct.html) {
              return {
                html: '',
                blocked: direct.blocked,
                notFound: direct.notFound,
                draft: null,
                photoDataUrl: null,
                collageDataUrls: [],
              };
            }
            const { draft: htmlDraft, photoUrl, collageUrls } = parseLinkedInHtmlFree(direct.html);
            const [fetchedPhoto, ...fetchedCollage] = await Promise.all([
              photoUrl ? fetchImageAsDataUrl(photoUrl) : Promise.resolve(null),
              ...collageUrls.slice(0, 4).map((u) => fetchImageAsDataUrl(u)),
            ]);
            const result: CachedDirectScrape = {
              html: direct.html,
              blocked: direct.blocked,
              notFound: direct.notFound,
              draft: htmlDraft,
              photoDataUrl: fetchedPhoto,
              collageDataUrls: fetchedCollage.filter((u): u is string => Boolean(u)),
            };
            if (!direct.blocked) {
              PROFILE_CACHE.set(targetUrl, result);
            }
            return result;
          })().finally(() => {
            IN_FLIGHT_PROFILES.delete(targetUrl);
          });
          IN_FLIGHT_PROFILES.set(targetUrl, pending);
        }
        directScrape = await pending;
      }

      directFetchBlocked = directScrape.blocked;
      directFetchNotFound = directScrape.notFound;
      if (directScrape.draft) {
        const htmlDraft = directScrape.draft;
        if (
          htmlDraft.name ||
          htmlDraft.headline ||
          htmlDraft.experiences.length > 0 ||
          htmlDraft.posts.length > 0
        ) {
          draft = draft ? mergeDrafts(htmlDraft, draft) : htmlDraft;
          methodsUsed.push(fromCache ? 'cached-profile' : 'direct-public-html');
        }
        photoDataUrl = directScrape.photoDataUrl;
        collageDataUrls = directScrape.collageDataUrls;
      }
    }

    const hasUsableFreeData = Boolean(
      draft &&
        (draft.name ||
          draft.headline ||
          draft.experiences.length > 0 ||
          draft.skills.length > 0 ||
          draft.posts.length > 0 ||
          draft.totalPosts2026 > 0),
    );

    if (hasUsableFreeData && draft) {
      const elapsedMs = Date.now() - startedAt;
      const canonical =
        parsedUrl?.canonicalDisplay || draft.profileUrlFromDoc || 'linkedin.com/in/profile';
      const slug =
        parsedUrl?.slug ||
        (draft.profileUrlFromDoc?.split('/in/')[1] || draft.name || 'profile');

      const wrapped = buildWrappedFromDraft(draft, canonical, slug);
      return {
        status: 200,
        body: {
          profileSummary: `Extracted via ${methodsUsed.join(' + ')} · ${elapsedMs}ms`,
          dataConfidence:
            methodsUsed.length > 1 || Boolean(draft.experiences.length && draft.posts.length) ? 'high' : 'medium',
          scrapeMethod: methodsUsed.join(' + '),
          photoDataUrl,
          collageDataUrls,
          sources: parsedUrl?.normalizedUrl
            ? [{ title: parsedUrl.canonicalDisplay || 'LinkedIn Profile', uri: parsedUrl.normalizedUrl }]
            : [],
          wrapped,
        },
      };
    }

    if (directFetchNotFound) {
      return {
        status: 404,
        body: {
          error:
            'Profile not found on LinkedIn (404). Check the handle spelling, or upload your LinkedIn PDF / paste text below.',
          requiresFreeInput: true,
        },
      };
    }

    return {
      status: 422,
      body: {
        error: directFetchBlocked
          ? 'LinkedIn limited direct public preview for this profile. Upload your LinkedIn PDF (More → Save to PDF) or paste your profile text below.'
          : 'No public profile HTML was returned for that link. Upload your LinkedIn PDF (More → Save to PDF) or paste your profile text below.',
        requiresFreeInput: true,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to extract LinkedIn profile.';
    return { status: 500, body: { error: message } };
  }
}
