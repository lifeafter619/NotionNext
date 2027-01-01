import Head from 'next/head'

const NOTION_CSS_HREF = process.env.NEXT_PUBLIC_NOTION_CSS_HASH
  ? `/css/notion-article.css?v=${process.env.NEXT_PUBLIC_NOTION_CSS_HASH}`
  : '/css/notion-article.css'

const NotionPageStyles = () => (
  <Head>
    <link
      key='notion-article-css'
      rel='stylesheet'
      href={NOTION_CSS_HREF}
    />
  </Head>
)

export default NotionPageStyles
