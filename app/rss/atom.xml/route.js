import { getRssResponse } from '@/lib/utils/rssResponse'

export const dynamic = 'force-static'
export const revalidate = 600

export async function GET() {
  return getRssResponse('atom')
}
