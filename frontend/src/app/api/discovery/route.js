import { chartUrl, chartArtists } from '@/lib/discovery';

export async function GET() {
  try {
    const res = await fetch(chartUrl, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) });
    if (res.ok) return Response.json(chartArtists(await res.json()));
  } catch {
    // Explore shows curated recommendations when the chart is offline.
  }
  return Response.json([]);
}
