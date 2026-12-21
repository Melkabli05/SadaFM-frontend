// Render free-tier services spin down after ~15 minutes idle, so the first
// visitor after a quiet spell waits on a cold start.
const BACKEND_HEALTH_URLS = [
  'https://sadafm-user-service-c940e44af56e.herokuapp.com/health',
  'https://sadafm-live-service-32476a473f89.herokuapp.com/health',
];

export async function POST() {
  const results = await Promise.all(
    BACKEND_HEALTH_URLS.map(async (url) => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        try {
          const response = await fetch(url, { signal: controller.signal });
          return `${url} -> ${response.status}`;
        } finally {
          clearTimeout(timeout);
        }
      } catch (error) {
        return `${url} -> error: ${error instanceof Error ? error.message : 'unknown'}`;
      }
    }),
  );
  return Response.json({ results });
}
