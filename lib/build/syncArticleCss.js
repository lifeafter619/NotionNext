const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const postcss = require('postcss')

// Selectors from react-notion-x/src/styles.css that are never used inside
// HEO static article pages (Notion app chrome, top nav, full-page covers,
// search modal, and interactive board/calendar/gallery collection views).
const UNUSED_NOTION_BASE_SELECTOR_RE =
  /\.(?:notion-header|notion-nav-header|notion-frame|notion-search|notion-calendar|notion-board|notion-gallery|notion-list-view|notion-page-cover|notion-page-icon-hero|notion-breadcrumbs|notion-breadcrumb|notion-collection-header|notion-collection-view|notion-collection-row|notion-collection-column|notion-collection-group|notion-collection-card|notion-property-)/

function pruneUnusedNotionBaseCss(css) {
  try {
    const root = postcss.parse(css)
    root.walkRules(rule => {
      if (!rule.selectors || rule.selectors.length === 0) return
      const kept = rule.selectors.filter(
        sel => !UNUSED_NOTION_BASE_SELECTOR_RE.test(sel)
      )
      if (kept.length === 0) {
        rule.remove()
      } else if (kept.length < rule.selectors.length) {
        rule.selectors = kept
      }
    })
    // Remove empty @media blocks left behind after pruning
    root.walkAtRules('media', atRule => {
      if (!atRule.nodes || atRule.nodes.length === 0) atRule.remove()
    })
    return root.toString()
  } catch {
    return css
  }
}

function minifyCssLightweight(css) {
  return String(css || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/[ \t]*\r?\n[ \t]*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

function readOptionalFile(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : ''
}

function syncArticleCssAssets(rootDir) {
  const reactNotionBase = readOptionalFile(
    path.resolve(rootDir, 'node_modules/react-notion-x/src/styles.css')
  )
  const prunedBase = reactNotionBase
    ? pruneUnusedNotionBaseCss(reactNotionBase)
    : ''
  const projectNotion = readOptionalFile(
    path.resolve(rootDir, 'styles/notion.css')
  )
  const prismCode = readOptionalFile(
    path.resolve(rootDir, 'styles/prism-code.css')
  )

  const combined = [prunedBase, projectNotion, prismCode]
    .filter(Boolean)
    .join('\n')
  if (!combined) return { notionHash: '', prismHash: '' }

  const minified = minifyCssLightweight(combined)
  const notionHash = crypto
    .createHash('sha256')
    .update(minified)
    .digest('hex')
    .slice(0, 10)

  const outPath = path.resolve(rootDir, 'public/css/notion-article.css')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const existing = fs.existsSync(outPath)
    ? fs.readFileSync(outPath, 'utf8')
    : null
  if (existing !== minified) {
    fs.writeFileSync(outPath, minified, 'utf8')
  }
  return { notionHash, prismHash: '' }
}

module.exports = { syncArticleCssAssets }
