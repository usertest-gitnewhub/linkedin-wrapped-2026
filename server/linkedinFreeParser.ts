import * as cheerio from 'cheerio';

export interface WrappedCardsPayload {
  name: string;
  link: string;
  header: string;
  c1: {
    title: string;
    listA: { label: string; items: [string, string, string, string, string] };
    listB: { label: string; items: [string, string, string, string, string] };
    statA: { label: string; value: string };
    statB: { label: string; value: string };
  };
  c2: {
    title: string;
    blocks: [
      { label: string; value: string; sub: string },
      { label: string; value: string; sub: string },
      { label: string; value: string; sub: string },
      { label: string; value: string; sub: string },
    ];
  };
}

export interface ParsedProfileDraft {
  name: string;
  headline: string;
  location: string;
  badge: string;
  currentRole: string;
  currentCompany: string;
  followers: string;
  connections: string;
  skills: string[];
  peers: string[];
  experiences: string[];
  education: string[];
  honors: string[];
  languages: string[];
  posts: string[];
  topPost: { hook: string; metric: string } | null;
  topMonth: { month: string; detail: string } | null;
  totalPosts2026: number;
  profileUrlFromDoc?: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isRedacted(str: string): boolean {
  const s = String(str || '').trim();
  if (!s) return true;
  if (/\*{2,}/.test(s) || /^[*.\s\-–—_]+$/.test(s)) return true;
  if (
    /^(?:sign in|join linkedin|report this|view profile|contact info|posts|comments|reactions)$/i.test(s) ||
    /\b(?:sign in to view|join to view|report this post|liked this|reposted this|commented on this|celebrated this)\b/i.test(
      s,
    )
  ) {
    return true;
  }
  return false;
}

function cleanText(str: string): string {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function clip(str: string, max: number): string {
  const clean = cleanText(str);
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace >= Math.floor(max * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.replace(/[,:;.\-–—]+$/, '').trimEnd()}…`;
}

function formatCompactCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString('en-US');
}

function pad5(items: string[]): [string, string, string, string, string] {
  const unique: string[] = [];
  for (const item of items) {
    if (isRedacted(item)) continue;
    const clean = clip(item, 34);
    if (clean && !unique.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      unique.push(clean);
    }
    if (unique.length >= 5) break;
  }
  while (unique.length < 5) unique.push('');
  return unique as [string, string, string, string, string];
}

function slugToDisplayName(slug: string): string {
  const cleaned = slug
    .replace(/-[0-9a-f]{5,}$/i, '')
    .replace(/-\d+$/, '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return cleaned.join(' ') || slug;
}

function inferDomainTitle(headline: string, skills: string[], posts: string[] = []): string {
  const hay = `${headline} ${skills.join(' ')} ${posts.join(' ')}`.toLowerCase();
  if (/\b(ai|ml|machine learning|llm|artificial intelligence|data science|copilot|agents?)\b/.test(hay)) {
    return 'My Year in AI';
  }
  if (/\b(founder|co-founder|ceo|chair|startup|entrepreneur|building|vercel)\b/.test(hay)) {
    return 'My Year in Building';
  }
  if (/\b(design|ux|ui|creative|brand|art director)\b/.test(hay)) {
    return 'My Year in Design';
  }
  if (/\b(engineer|developer|software|frontend|backend|fullstack|devops|react|cloud)\b/.test(hay)) {
    return 'My Year in Shipping';
  }
  if (/\b(product|pm|growth|marketing|community|content)\b/.test(hay)) {
    return 'My Year in Growth';
  }
  if (/\b(finance|invest|vc|venture|capital|analyst)\b/.test(hay)) {
    return 'My Year in Markets';
  }
  if (/\b(student|university|fellow|intern|research)\b/.test(hay)) {
    return 'My Year in Learning';
  }
  return 'My Year in Review';
}

function inferPrimaryDomain(headline: string, skills: string[], badge: string): string {
  if (skills.length > 0 && !isRedacted(skills[0])) return clip(skills[0], 28);
  if (badge && !isRedacted(badge)) return clip(badge, 28);
  const parts = headline
    .split(/[|·•—–-]/)
    .map((s) => s.trim())
    .filter((s) => s && !isRedacted(s));
  if (parts.length > 0) return clip(parts[0], 28);
  return 'Career & Craft';
}

export function buildWrappedFromDraft(
  draft: ParsedProfileDraft,
  canonicalLink: string,
  slug: string,
): WrappedCardsPayload {
  const name = clip(draft.name || slugToDisplayName(slug), 40);
  const link = clip(canonicalLink || draft.profileUrlFromDoc || `linkedin.com/in/${slug}`, 60);
  const title = clip(inferDomainTitle(draft.headline, draft.skills, draft.posts), 30);

  // Card 1 Left List: Skills/Topics first if 3+, otherwise 2026 Posts/Articles, otherwise Network Peers, otherwise Experience
  const listAItems =
    draft.skills.length >= 3
      ? draft.skills
      : draft.posts.length >= 2
        ? draft.posts
        : draft.peers.length >= 2
          ? draft.peers
          : draft.experiences;
  const listALabel =
    draft.skills.length >= 3
      ? 'Top Focus Areas'
      : draft.posts.length >= 2
        ? '2026 Highlights'
        : draft.peers.length >= 2
          ? 'Network Peers'
          : 'Key Milestones';

  // Card 1 Right List: Career Highlights (Experience + Education + Honors + Peers if needed)
  const combinedHighlights = [
    ...draft.experiences,
    ...draft.education,
    ...draft.honors,
    ...draft.languages.map((l) => `${l} speaker`),
    ...(draft.experiences.length + draft.education.length < 3 ? draft.peers : []),
  ];
  const listBLabel = draft.experiences.length > 0 ? 'Career Highlights' : 'Top 5 Highlights';

  // Card 1 Big Stats
  let statALabel = 'Experience';
  let statAValue = draft.experiences.length ? `${draft.experiences.length} Roles` : '2026';
  if (draft.followers) {
    statALabel = 'Followers';
    statAValue = clip(draft.followers, 22);
  } else if (draft.totalPosts2026 > 0) {
    statALabel = '2026 Posts';
    statAValue = String(draft.totalPosts2026);
  } else if (draft.connections) {
    statALabel = 'Connections';
    statAValue = clip(draft.connections, 22);
  }

  const statBLabel = draft.location ? 'Based In' : 'Top Domain';
  const statBValue = draft.location
    ? clip(draft.location.split(',')[0], 28)
    : inferPrimaryDomain(draft.headline, draft.skills, draft.badge);

  // Card 2 Blocks (4 slots)
  const block1 = draft.topPost
    ? {
        label: 'Top Post',
        value: clip(draft.topPost.hook, 38),
        sub: clip(draft.topPost.metric, 30),
      }
    : {
        label: draft.currentCompany ? 'Current Role' : 'Headline',
        value: clip(draft.currentRole || draft.headline || name, 38),
        sub: clip(draft.currentCompany || draft.location || '2026 Chapter', 30),
      };

  const block2 =
    draft.topPost && (draft.currentRole || draft.headline)
      ? {
          label: draft.currentCompany ? 'Current Role' : 'Headline',
          value: clip(draft.currentRole || draft.headline, 38),
          sub: clip(draft.currentCompany || draft.location || '2026 Chapter', 30),
        }
      : {
          label: draft.skills.length ? 'Signature Skill' : 'Education',
          value: clip(
            draft.skills[0] || draft.education[0] || inferPrimaryDomain(draft.headline, draft.skills, draft.badge),
            38,
          ),
          sub: clip(draft.skills[1] ? `Plus ${draft.skills[1]}` : draft.education[1] || 'Core craft in 2026', 30),
        };

  const block3 =
    draft.followers || draft.connections
      ? {
          label: 'Audience Reach',
          value: clip(draft.followers || draft.connections, 38),
          sub: clip(
            draft.badge ||
              (draft.followers && draft.connections ? `${draft.connections} connections` : 'Active in 2026'),
            30,
          ),
        }
      : {
          label: draft.education.length ? 'Alma Mater' : 'Experience',
          value: clip(draft.education[0] || draft.experiences[1] || draft.experiences[0] || 'Independent', 38),
          sub: clip(
            draft.experiences.length > 1 ? `${draft.experiences.length} career chapters` : draft.location || '2026',
            30,
          ),
        };

  const block4 = draft.topMonth
    ? {
        label: 'Top Month',
        value: clip(draft.topMonth.month, 38),
        sub: clip(draft.topMonth.detail, 30),
      }
    : {
        label: draft.honors.length
          ? 'Recognition'
          : draft.location
            ? 'Based In'
            : draft.peers.length
              ? 'Top Peer'
              : '2026 Focus',
        value: clip(
          draft.honors[0] ||
            (draft.location ? draft.location.split(',')[0] : '') ||
            draft.peers[0] ||
            inferPrimaryDomain(draft.headline, draft.skills, draft.badge),
          38,
        ),
        sub: clip(
          draft.languages.length
            ? draft.languages.slice(0, 2).join(' · ')
            : draft.location || 'Class of 2026',
          30,
        ),
      };

  return {
    name,
    link,
    header: 'My Year on LinkedIn',
    c1: {
      title,
      listA: { label: listALabel, items: pad5(listAItems) },
      listB: { label: listBLabel, items: pad5(combinedHighlights) },
      statA: { label: statALabel, value: statAValue },
      statB: { label: statBLabel, value: statBValue },
    },
    c2: {
      title: 'My Top Moments',
      blocks: [block1, block2, block3, block4],
    },
  };
}

export function parseLinkedInHtmlFree(
  html: string,
): { draft: ParsedProfileDraft; photoUrl: string; collageUrls: string[] } {
  const $ = cheerio.load(html);
  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || '';
  const ogDesc = $('meta[property="og:description"]').attr('content')?.trim() || '';
  const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
  const ogImage = $('meta[property="og:image"]').attr('content')?.trim() || '';
  const pageTitle = $('title').text().trim();

  const draft: ParsedProfileDraft = {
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

  let photoUrl = ogImage;
  const collageUrls: string[] = [];

  interface PostMetricItem {
    hook: string;
    likes: number;
    monthIdx: number | null;
    year: number | null;
    imageUrl?: string;
  }
  const scrapedPosts: PostMetricItem[] = [];

  // 1. Parse JSON-LD Person, Article, and DiscussionForumPosting entities
  const collectEntities = (node: unknown, out: Array<Record<string, unknown>>) => {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const child of node) collectEntities(child, out);
    } else if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj['@graph'])) collectEntities(obj['@graph'], out);
      if (typeof obj['@type'] === 'string') out.push(obj);
    }
  };

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html() || '{}');
      const items: Array<Record<string, unknown>> = [];
      collectEntities(parsed, items);

      for (const item of items) {
        if (item['@type'] === 'Person') {
          if (typeof item.name === 'string' && !isRedacted(item.name) && !draft.name) {
            draft.name = cleanText(item.name);
          }
          if (typeof item.description === 'string' && !isRedacted(item.description) && !draft.headline) {
            draft.headline = cleanText(item.description);
          }
          if (
            typeof item.disambiguatingDescription === 'string' &&
            !isRedacted(item.disambiguatingDescription) &&
            !draft.badge
          ) {
            draft.badge = cleanText(item.disambiguatingDescription);
          }
          const imgObj = item.image as { contentUrl?: string } | undefined;
          if (imgObj?.contentUrl && !photoUrl) {
            photoUrl = String(imgObj.contentUrl).trim();
          }
          const addr = item.address as { addressLocality?: string; addressCountry?: string } | undefined;
          if (addr?.addressLocality && !isRedacted(addr.addressLocality)) {
            draft.location = [addr.addressLocality, addr.addressCountry]
              .map((v) => cleanText(String(v || '')))
              .filter((v) => v && !isRedacted(v))
              .join(', ');
          }
          const stat = item.interactionStatistic as { userInteractionCount?: number | string } | undefined;
          if (stat?.userInteractionCount) {
            const count = Number(stat.userInteractionCount);
            if (Number.isFinite(count) && count > 0) {
              draft.followers = formatCompactCount(count);
            }
          }
          if (Array.isArray(item.jobTitle) && item.jobTitle.length) {
            const jt = cleanText(String(item.jobTitle[0]));
            if (!isRedacted(jt)) draft.currentRole = jt;
          } else if (typeof item.jobTitle === 'string' && !isRedacted(item.jobTitle)) {
            draft.currentRole = cleanText(item.jobTitle);
          }
          if (Array.isArray(item.worksFor)) {
            for (const org of item.worksFor as Array<{ name?: string }>) {
              if (org?.name && !isRedacted(org.name)) {
                const orgName = cleanText(String(org.name));
                if (!draft.currentCompany) draft.currentCompany = orgName;
                if (!draft.experiences.some((e) => e.toLowerCase().includes(orgName.toLowerCase()))) {
                  draft.experiences.push(orgName);
                }
              }
            }
          }
          if (Array.isArray(item.alumniOf)) {
            for (const sch of item.alumniOf as Array<{ name?: string; '@type'?: string }>) {
              if (sch?.name && !isRedacted(sch.name)) {
                const sName = cleanText(String(sch.name));
                if (sch['@type'] === 'EducationalOrganization') {
                  draft.education.push(sName);
                } else if (!draft.experiences.some((e) => e.toLowerCase().includes(sName.toLowerCase()))) {
                  draft.experiences.push(sName);
                }
              }
            }
          }
          if (Array.isArray(item.awards)) {
            for (const aw of item.awards as Array<string | { name?: string }>) {
              const awName = typeof aw === 'string' ? aw : aw?.name || '';
              if (!isRedacted(awName)) draft.honors.push(cleanText(awName));
            }
          }
          if (Array.isArray(item.knowsLanguage)) {
            for (const lang of item.knowsLanguage as Array<string | { name?: string }>) {
              const langName = typeof lang === 'string' ? lang : lang?.name || '';
              if (!isRedacted(langName)) draft.languages.push(cleanText(langName));
            }
          }
        }

        if (item['@type'] === 'Article' || item['@type'] === 'DiscussionForumPosting') {
          const rawHook = cleanText(String(item.headline || item.text || ''));
          const stat = item.interactionStatistic as { userInteractionCount?: number | string } | undefined;
          const likes = Number(stat?.userInteractionCount || 0);
          const dateStr = String(item.datePublished || '');
          const d = dateStr ? new Date(dateStr) : null;
          const validDate = d && !Number.isNaN(d.getTime()) ? d : null;
          const imgObj = item.image as { url?: string; contentUrl?: string } | undefined;
          const imgUrl = cleanText(String(imgObj?.url || imgObj?.contentUrl || ''));
          if (
            imgUrl &&
            imgUrl !== photoUrl &&
            !/shrink_100|ghost|aero-v1|default-avatar/i.test(imgUrl) &&
            !collageUrls.includes(imgUrl)
          ) {
            collageUrls.push(imgUrl);
          }
          if ((rawHook && !isRedacted(rawHook)) || likes > 0) {
            scrapedPosts.push({
              hook: rawHook && !isRedacted(rawHook) ? rawHook : 'Featured LinkedIn Post',
              likes: Number.isFinite(likes) ? likes : 0,
              monthIdx: validDate ? validDate.getMonth() : null,
              year: validDate ? validDate.getFullYear() : null,
              imageUrl: imgUrl || undefined,
            });
          }
        }
      }
    } catch {
      // ignore invalid JSON-LD
    }
  });

  // Compute Top Post & Top Month from real 2026 articles/posts
  const posts2026 = scrapedPosts.filter((p) => p.year === 2026);
  const relevantPosts = posts2026.length ? posts2026 : scrapedPosts;
  draft.totalPosts2026 = posts2026.length;

  if (relevantPosts.length) {
    const sorted = [...relevantPosts].sort((a, b) => b.likes - a.likes);
    const best = sorted[0];
    draft.topPost = {
      hook: best.hook,
      metric:
        best.likes > 0
          ? `${best.likes.toLocaleString('en-US')} reactions`
          : posts2026.length
            ? `${posts2026.length} posts in 2026`
            : 'Featured post',
    };
    draft.posts = sorted.map((p) => p.hook).filter((h) => h && !isRedacted(h)).slice(0, 5);

    const monthLikes = new Map<number, { likes: number; count: number }>();
    for (const p of relevantPosts) {
      if (p.monthIdx !== null) {
        const cur = monthLikes.get(p.monthIdx) || { likes: 0, count: 0 };
        cur.likes += p.likes;
        cur.count += 1;
        monthLikes.set(p.monthIdx, cur);
      }
    }
    if (monthLikes.size > 0) {
      const bestMonth = [...monthLikes.entries()].sort(
        (a, b) => b[1].likes - a[1].likes || b[1].count - a[1].count,
      )[0];
      draft.topMonth = {
        month: MONTH_NAMES[bestMonth[0]],
        detail:
          bestMonth[1].likes > 0
            ? `${formatCompactCount(bestMonth[1].likes)} reactions`
            : `${bestMonth[1].count} ${bestMonth[1].count === 1 ? 'post' : 'posts'} shared`,
      };
    }
  }

  // 2. Fallback / supplement from OG & Title tags
  const rawHeading = ogTitle || pageTitle;
  if (rawHeading) {
    const cleanHeading = rawHeading.replace(/\s*\|\s*LinkedIn.*$/i, '').trim();
    const parts = cleanHeading.split(/\s+-\s+/);
    if (parts[0] && !isRedacted(parts[0]) && !draft.name) draft.name = cleanText(parts[0]);
    if (parts[1] && !isRedacted(parts.slice(1).join(' - '))) {
      draft.headline = cleanText(parts.slice(1).join(' - '));
    }
  }

  const desc = ogDesc || metaDesc;
  if (desc) {
    const locMatch = desc.match(/Location:\s*([^·.\n]+)/i);
    if (locMatch && !isRedacted(locMatch[1]) && !draft.location) draft.location = cleanText(locMatch[1]);
    const expMatch = desc.match(/Experience:\s*([^·.\n]+)/i);
    if (expMatch && !isRedacted(expMatch[1]) && !draft.currentCompany) {
      draft.currentCompany = cleanText(expMatch[1]);
    }
    const eduMatch = desc.match(/Education:\s*([^·.\n]+)/i);
    if (eduMatch && !isRedacted(eduMatch[1]) && !draft.education.length) {
      draft.education.push(cleanText(eduMatch[1]));
    }
    const connMatch = desc.match(/(\d[\d,+]*)\s+connections/i);
    if (connMatch) draft.connections = connMatch[1].trim();
    const folMatch = desc.match(/(\d[\d,.KMkm+]*)\s+followers/i);
    if (folMatch && !draft.followers) draft.followers = folMatch[1].trim();
  }

  // 3. DOM extraction from public LinkedIn sections
  const h1 = cleanText($('h1').first().text());
  if (h1 && !isRedacted(h1) && !draft.name) draft.name = h1;

  const headlineEl = cleanText($('.top-card-layout__headline, section.top-card-layout h2').first().text());
  if (headlineEl && !isRedacted(headlineEl)) draft.headline = headlineEl;

  const sublineText = cleanText($('.top-card-layout__first-subline, .top-card__subline-item').text());
  if (!draft.followers) {
    const fol = sublineText.match(/(\d[\d,.]*[KMkm]?)\s+followers/i);
    if (fol) draft.followers = fol[1];
  }
  if (!draft.connections) {
    const conn = sublineText.match(/(\d[\d,]*\+?)\s+connections/i);
    if (conn) draft.connections = conn[1];
  }

  const detailedExps: string[] = [];
  $('.experience-item').each((_, el) => {
    const t = cleanText($(el).find('.experience-item__title, h3').first().text());
    const sub = cleanText($(el).find('.experience-item__subtitle, h4').first().text());
    if (t && !isRedacted(t) && !draft.currentRole) draft.currentRole = t;
    if (sub && !isRedacted(sub) && !draft.currentCompany) draft.currentCompany = sub;
    if (t && !isRedacted(t) && sub && !isRedacted(sub)) detailedExps.push(`${t} · ${sub}`);
    else if (t && !isRedacted(t)) detailedExps.push(t);
  });
  if (detailedExps.length > 0) {
    draft.experiences = detailedExps;
  } else {
    $('[data-section="currentPositionsDetails"] span, [data-section="pastPositionsDetails"] span').each((_, el) => {
      const org = cleanText($(el).text());
      if (org && !isRedacted(org) && !draft.experiences.some((e) => e.toLowerCase() === org.toLowerCase())) {
        if (!draft.currentCompany) draft.currentCompany = org;
        draft.experiences.push(org);
      }
    });
  }

  $('.education__list-item').each((_, el) => {
    const sch = cleanText($(el).find('h3').first().text());
    if (sch && !isRedacted(sch)) draft.education.push(sch);
  });
  if (!draft.education.length) {
    $('[data-section="educationsDetails"] span').each((_, el) => {
      const sch = cleanText($(el).text());
      if (sch && !isRedacted(sch)) draft.education.push(sch);
    });
  }

  $('.aside-profiles-list li, [data-section="similarProfiles"] li').each((_, el) => {
    const peer = cleanText($(el).find('h3').first().text());
    if (peer && !isRedacted(peer)) draft.peers.push(peer);
  });

  if (!draft.posts.length) {
    $('[data-section="articles"] li, [data-section="posts"] li').each((_, el) => {
      const heading = cleanText($(el).find('h3, a').first().text());
      if (heading && !isRedacted(heading) && heading.length > 6 && !/reposted this/i.test(heading)) {
        draft.posts.push(heading);
      }
    });
  }

  if (!draft.experiences.length && draft.headline && !isRedacted(draft.headline)) {
    draft.experiences.push(draft.headline);
  }
  if (!draft.skills.length && draft.headline && !isRedacted(draft.headline)) {
    const tokens = draft.headline
      .split(/[|·•,/]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3 && s.length <= 32 && !isRedacted(s));
    if (tokens.length >= 2) {
      draft.skills.push(...tokens.slice(0, 5));
    }
  }

  const dedupCollage = collageUrls.filter((u, idx) => u !== photoUrl && collageUrls.indexOf(u) === idx);

  return {
    draft,
    photoUrl,
    collageUrls: dedupCollage.slice(0, 4),
  };
}

export function parseLinkedInTextFree(rawText: string): ParsedProfileDraft {
  const lines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0 && !/^Page \d+ of \d+$/i.test(l));

  const draft: ParsedProfileDraft = {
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

  const urlMatch = rawText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9-%]+)/i);
  if (urlMatch) {
    draft.profileUrlFromDoc = `linkedin.com/in/${urlMatch[1].replace(/\/+$/, '')}`;
  }

  const folMatch = rawText.match(/(\d[\d,.]*[KMkm]?)\s+followers/i);
  if (folMatch) draft.followers = folMatch[1];
  const connMatch = rawText.match(/(\d[\d,]*\+?)\s+connections/i);
  if (connMatch) draft.connections = connMatch[1];

  const impMatches = [...rawText.matchAll(/(\d[\d,]*)\s+impressions/gi)];
  if (impMatches.length) {
    const best = impMatches
      .map((m) => ({ num: Number(m[1].replace(/,/g, '')), raw: m[1] }))
      .sort((a, b) => b.num - a.num)[0];
    if (best) {
      draft.topPost = { hook: 'Top LinkedIn Post', metric: `${best.raw} impressions` };
    }
  }

  const SECTION_HEADERS = new Set([
    'contact',
    'top skills',
    'skills',
    'languages',
    'certifications',
    'honors-awards',
    'honors & awards',
    'publications',
    'summary',
    'about',
    'experience',
    'education',
    'activity',
    'posts',
    'projects',
    'volunteering',
    'recommendations',
  ]);

  let currentSection = 'header';
  const buckets: Record<string, string[]> = { header: [] };

  for (const line of lines) {
    const normalized = line.toLowerCase().replace(/:$/, '');
    if (SECTION_HEADERS.has(normalized)) {
      currentSection = normalized;
      if (!buckets[currentSection]) buckets[currentSection] = [];
      continue;
    }
    if (!buckets[currentSection]) buckets[currentSection] = [];
    buckets[currentSection].push(line);
  }

  const headerCandidates = (buckets.header || []).filter(
    (l) => !/@|linkedin\.com|http|\(\d+\)/i.test(l) && l.length >= 2 && l.length <= 80,
  );

  for (const l of headerCandidates) {
    if (!draft.name && /^[A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z.'’-]+){1,3}$/.test(l)) {
      draft.name = l;
      continue;
    }
    if (draft.name && !draft.headline && l !== draft.name) {
      draft.headline = l;
      continue;
    }
    if (
      draft.name &&
      draft.headline &&
      !draft.location &&
      /,/.test(l) &&
      l.length < 48 &&
      !/\b(at|and|for|with|building|helping)\b/i.test(l)
    ) {
      draft.location = l;
    }
  }

  if (!draft.name) {
    for (const l of lines.slice(0, 35)) {
      if (
        /^[A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z.'’-]+){1,3}$/.test(l) &&
        !SECTION_HEADERS.has(l.toLowerCase()) &&
        !/linkedin/i.test(l)
      ) {
        draft.name = l;
        const idx = lines.indexOf(l);
        if (lines[idx + 1] && !SECTION_HEADERS.has(lines[idx + 1].toLowerCase())) {
          draft.headline = lines[idx + 1];
        }
        if (lines[idx + 2] && /,/.test(lines[idx + 2]) && lines[idx + 2].length < 50) {
          draft.location = lines[idx + 2];
        }
        break;
      }
    }
  }

  const skillLines = [...(buckets['top skills'] || []), ...(buckets.skills || [])];
  for (const l of skillLines) {
    if (l.length >= 2 && l.length <= 40 && !/linkedin\.com|www\./i.test(l)) {
      if (!draft.name && /^[A-Z][a-zA-Z'’-]+(?:\s+[A-Z][a-zA-Z.'’-]+){1,3}$/.test(l)) {
        draft.name = l;
        continue;
      }
      draft.skills.push(l.replace(/^[•·\-–]\s*/, ''));
    }
  }

  for (const l of buckets.languages || []) {
    const clean = l.replace(/\([^)]*\)/g, '').trim();
    if (clean && clean.length < 30) draft.languages.push(clean);
  }
  for (const l of [
    ...(buckets['honors-awards'] || []),
    ...(buckets['honors & awards'] || []),
    ...(buckets.certifications || []),
  ]) {
    if (l.length > 3 && l.length < 60) draft.honors.push(l);
  }

  const expLines = buckets.experience || [];
  const DATE_LINE =
    /^(?:January|February|March|April|May|June|July|August|September|October|November|December|\d{4})\b.*(?:-|–|Present|\d{4})/i;
  for (let i = 0; i < expLines.length; i++) {
    const line = expLines[i];
    if (DATE_LINE.test(line)) {
      const titleLine = expLines[i - 1] || '';
      const companyLine = expLines[i - 2] || '';
      if (titleLine && !DATE_LINE.test(titleLine) && titleLine.length < 70) {
        if (!draft.currentRole) {
          draft.currentRole = titleLine;
          if (companyLine && companyLine.length < 50 && !DATE_LINE.test(companyLine)) {
            draft.currentCompany = companyLine;
          }
        }
        const entry =
          companyLine && companyLine.length < 30 && !DATE_LINE.test(companyLine) && companyLine !== titleLine
            ? `${titleLine} · ${companyLine}`
            : titleLine;
        draft.experiences.push(entry);
      }
    }
  }
  if (!draft.experiences.length && expLines.length) {
    draft.experiences.push(
      ...expLines.filter((l) => l.length > 3 && l.length < 60 && !/^\d+\s+(years?|months?)/i.test(l)).slice(0, 5),
    );
  }

  const eduLines = buckets.education || [];
  for (const l of eduLines) {
    if (l.length > 3 && l.length < 65 && !/^·|^\d{4}|^Bachelor|^Master/i.test(l)) {
      draft.education.push(l);
    }
  }
  if (!draft.education.length && eduLines.length) {
    draft.education.push(eduLines[0]);
  }

  const actLines = [...(buckets.activity || []), ...(buckets.posts || []), ...(buckets.projects || [])];
  for (const l of actLines) {
    if (l.length > 10 && l.length < 100 && !/likes?|comments?|reposts?|reactions?/i.test(l)) {
      draft.posts.push(l);
    }
  }

  if (!draft.skills.length && draft.headline) {
    const tokens = draft.headline
      .split(/[|·•,/]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3 && s.length <= 32);
    draft.skills.push(...tokens.slice(0, 5));
  }

  return draft;
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

export function parseLinkedInSharesCsvFree(csvText: string): Partial<ParsedProfileDraft> {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return {};
  const headers = rows[0].map((h) => h.toLowerCase());
  const dateIdx = headers.findIndex((h) => h.includes('date'));
  const commentIdx = headers.findIndex(
    (h) => h.includes('sharecommentary') || h.includes('commentary') || h.includes('text'),
  );

  const monthCounts = new Map<number, number>();
  const postHooks: string[] = [];
  let count2026 = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const dateStr = dateIdx >= 0 ? r[dateIdx] || '' : '';
    const text = commentIdx >= 0 ? r[commentIdx] || '' : '';
    const d = dateStr ? new Date(dateStr) : null;
    const is2026 = d && !Number.isNaN(d.getTime()) && d.getFullYear() === 2026;
    if (is2026) {
      count2026++;
      const m = d.getMonth();
      monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
    }
    if (text && (is2026 || count2026 === 0)) {
      const firstLine = text.split('\n')[0].replace(/^"|"$/g, '').trim();
      if (firstLine.length > 8) postHooks.push(firstLine);
    }
  }

  let topMonth: { month: string; detail: string } | null = null;
  if (monthCounts.size > 0) {
    const best = [...monthCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    topMonth = {
      month: MONTH_NAMES[best[0]],
      detail: `${best[1]} posts published`,
    };
  }

  return {
    totalPosts2026: count2026 || rows.length - 1,
    topMonth,
    topPost: postHooks[0]
      ? {
          hook: clip(postHooks[0], 38),
          metric: `${count2026 || rows.length - 1} total posts`,
        }
      : null,
    posts: postHooks.slice(0, 5),
  };
}
