import BLOG from '@/blog.config'
import { buildRobotsTxt } from '@/lib/utils/robotsTxt'

export const dynamic = 'force-static'
export const revalidate = 86400

export async function GET() {
  return new Response(buildRobotsTxt(process.env.NEXT_PUBLIC_LINK || BLOG.LINK), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=600'
    }
  })
}
