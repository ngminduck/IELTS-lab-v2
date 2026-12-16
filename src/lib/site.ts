function tryValidUrl(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (!parsed.hostname || !/^https?:$/.test(parsed.protocol)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function resolveSiteUrl(): string {
  return (
    tryValidUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    tryValidUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL) ??
    tryValidUrl(process.env.APP_URL) ??
    "http://localhost:3000"
  );
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "MOCK room";
export const SITE_TITLE = "MOCK room – Computer-Based Reading Practice";
export const SITE_DESCRIPTION =
  "Free, private IELTS Reading practice in a computer-based exam interface. Upload .doc, .docx or .pdf tests with automatic parsing, timing, scoring and local attempt history.";
