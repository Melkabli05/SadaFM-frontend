import { handleSchedule } from '@vercel/schedules';

// Render free-tier services spin down after ~15 minutes idle, so the first
// visitor after a quiet spell waits on a cold start. This schedule pings both
// backends' public /health endpoints every 15 minutes to keep them warm.
// Runs on Vercel Schedules (Hobby allows every 15 minutes, 5,000 runs/month).
// NOTE: this file must stay .mjs, not .ts — the project has no "type": "module"
// in package.json, so a .ts function compiles to a .js file that Node treats
// as CommonJS and crashes on the import statement above.
const BACKEND_HEALTH_URLS = [
  'https://SadaFM-user-service.onrender.com/health',
  'https://live-communication-service.onrender.com/health',
];

export const POST = handleSchedule(async (metadata) => {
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
  console.log(
    `[keep-alive] ${metadata.name} run ${metadata.executionId}: ${results.join(' | ')}`,
  );
});
