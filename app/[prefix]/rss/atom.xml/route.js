import {
  getLocalizedRssParams,
  getRssResponse
} from '@/lib/utils/rssResponse'

export const dynamic = 'force-static'
export const dynamicParams = false
export const revalidate = 600

export function generateStaticParams() {
  return getLocalizedRssParams()
}

export async function GET(_request, { params }) {
  const { prefix } = await params
  return getRssResponse('atom', prefix)
}
