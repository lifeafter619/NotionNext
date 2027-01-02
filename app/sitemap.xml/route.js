import {
  buildDynamicSitemapFields,
  buildSitemapXml
} from '@/lib/utils/dynamicSitemap'

export const dynamic = 'force-static'
export const revalidate = 3600

export async function GET() {
  const fields = await buildDynamicSitemapFields()
  return new Response(buildSitemapXml(fields), {
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=59'
    }
  })
}
