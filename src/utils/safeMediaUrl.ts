export function sanitizeMediaUrl(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  // Allow clean relative paths under ./ or /assets/ without traversal or protocol tricks
  if (/^(\.\/|\/)?assets\/[a-zA-Z0-9_\-./]+\.(png|jpg|jpeg|webp|svg|avif)$/i.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  return undefined;
}
