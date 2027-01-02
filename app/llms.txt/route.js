import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'
import { buildLlmsTxt } from '@/lib/utils/llmsTxt'

export const dynamic = 'force-static'
export const revalidate = 3600

export async function GET() {
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').toLowerCase()
  const data = siteMode
    ? null
    : await fetchGlobalAllData({ from: 'llms.txt' })
  const content = buildLlmsTxt(data || {})

  return new Response(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400'
    }
  })
}
