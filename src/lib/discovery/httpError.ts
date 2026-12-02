export type DiscoveryServiceName = 'TMDB' | 'AIOMetadata';

/**
 * Formats axios / network / DNS errors into actionable diagnostics for Settings & Home.
 */
export function formatDiscoveryError(
  err: any,
  service: DiscoveryServiceName,
): string {
  const status: number | undefined = err?.response?.status;
  const upstreamMsg =
    err?.response?.data?.status_message ||
    err?.response?.data?.message ||
    err?.response?.data?.error;

  if (typeof status === 'number') {
    if (status === 401) {
      return service === 'TMDB'
        ? 'Invalid TMDB Key or Read Access Token (401).'
        : 'AIOMetadata authentication failed (401).';
    }
    if (status === 403) {
      return `${service} access forbidden (403)${upstreamMsg ? ` — ${upstreamMsg}` : ''}.`;
    }
    if (status === 404) {
      return service === 'AIOMetadata'
        ? 'AIOMetadata manifest or endpoint not found (404) — check the URL.'
        : 'TMDB resource not found (404).';
    }
    if (status === 429) {
      return `${service} rate limit reached (429) — please retry in a moment.`;
    }
    return `${service} returned HTTP ${status}${upstreamMsg ? `: ${upstreamMsg}` : ''}.`;
  }

  const code = String(err?.code || '').toUpperCase();
  const rawMsg = String(err?.message || '');
  const lower = rawMsg.toLowerCase();

  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT' || lower.includes('timeout')) {
    return `${service} request timed out — connection is slow or blocked.`;
  }

  if (
    code === 'ERR_NETWORK' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ECONNREFUSED' ||
    lower.includes('network error') ||
    lower.includes('failed to connect')
  ) {
    return `${service} network/DNS blocked — check internet or enable DNS over HTTPS in Settings.`;
  }

  return rawMsg || `Failed to connect to ${service}.`;
}
