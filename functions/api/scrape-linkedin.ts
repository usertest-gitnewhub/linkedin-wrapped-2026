import { handleScrapeLinkedIn, type ScrapeRequestBody } from '../../server/scrapeHandler.ts';

interface PagesContext {
  request: Request;
}

const MAX_BODY_BYTES = 6 * 1024 * 1024;

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const contentLength = Number(context.request.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return Response.json({ error: 'Request payload too large (max 6 MB).' }, { status: 413 });
  }

  let body: ScrapeRequestBody;
  try {
    body = (await context.request.json()) as ScrapeRequestBody;
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const result = await handleScrapeLinkedIn(body);
  return Response.json(result.body, { status: result.status });
}
