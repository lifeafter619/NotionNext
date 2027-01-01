const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const postcss = require('postcss')

// Selectors from react-notion-x/src/styles.css and styles/notion.css that are
// never used inside HEO static article pages (Notion app chrome, top nav,
// full-page covers, search modal, and interactive board/calendar/gallery
// collection views).
const UNUSED_NOTION_SELECTOR_RE =
  /\.(?:notion-header|notion-nav-header|notion-frame|notion-app|notion-page-scroller|notion-search|notion-calendar|notion-board|notion-gallery|notion-list-view|notion-page-cover|notion-page-no-cover|notion-page-has-cover|notion-page-icon-hero|notion-page-icon-wrapper|notion-breadcrumbs|notion-breadcrumb|notion-aside|notion-full-page|notion-full-width|notion-collection-header|notion-collection-view|notion-collection-row|notion-collection-column|notion-collection-group|notion-collection-card|notion-collection-page-properties|notion-property-(?!checkbox)|notion-link-mention-preview|notion-link-mention-card)/

const normalizeSelector = sel =>
  sel
    .replace(/\s+/g, ' ')
    .replace(/\s*([>+~])\s*/g, '$1')
    .trim()

function parseAndPruneRoot(css, pruneUnused) {
  const root = postcss.parse(css)
  root.walkComments(comment => {
    comment.remove()
  })
  // Remove unprocessed Tailwind @apply directives (browsers ignore them in static CSS)
  root.walkAtRules('apply', atRule => {
    atRule.remove()
  })
  if (pruneUnused) {
    root.walkRules(rule => {
      if (!rule.selectors || rule.selectors.length === 0) return
      const kept = rule.selectors.filter(
        sel => !UNUSED_NOTION_SELECTOR_RE.test(sel)
      )
      if (kept.length === 0) {
        rule.remove()
      } else if (kept.length < rule.selectors.length) {
        rule.selectors = kept
      }
      if (!rule.nodes || rule.nodes.length === 0) {
        rule.remove()
      }
    })
    root.walkAtRules(atRule => {
      if (
        (atRule.name === 'media' || atRule.name === 'supports') &&
        (!atRule.nodes || atRule.nodes.length === 0)
      ) {
        atRule.remove()
      }
    })
  }
  return root
}

/**
 * Remove top-level non-important declarations from `baseRoot` that are
 * identically overridden by a single-selector top-level rule in `overrideRoot`,
 * and deduplicate repeated `(selector, property)` pairs within `overrideRoot`
 * (keeping the last declaration in cascade order).
 */
function deduplicateOverriddenDeclarations(baseRoot, overrideRoot) {
  if (!overrideRoot) return

  const seenInOverride = new Set()
  for (let i = overrideRoot.nodes.length - 1; i >= 0; i -= 1) {
    const node = overrideRoot.nodes[i]
    if (node.type !== 'rule' || !node.selectors || node.selectors.length !== 1) {
      continue
    }
    const sel = normalizeSelector(node.selectors[0])
    for (let j = node.nodes.length - 1; j >= 0; j -= 1) {
      const decl = node.nodes[j]
      if (decl.type !== 'decl') continue
      const key = `${sel}||${decl.prop}`
      if (!decl.important && seenInOverride.has(key)) {
        decl.remove()
      } else {
        seenInOverride.add(key)
      }
    }
    if (!node.nodes || node.nodes.length === 0) {
      node.remove()
    }
  }

  if (!baseRoot) return

  for (const node of [...baseRoot.nodes]) {
    if (node.type !== 'rule' || !node.selectors || node.selectors.length !== 1) {
      continue
    }
    const sel = normalizeSelector(node.selectors[0])
    node.walkDecls(decl => {
      if (!decl.important && seenInOverride.has(`${sel}||${decl.prop}`)) {
        decl.remove()
      }
    })
    if (!node.nodes || node.nodes.length === 0) {
      node.remove()
    }
  }
}

function stringifyMinifiedRoot(root) {
  root.walkDecls(decl => {
    decl.raws.before = ''
    decl.raws.between = ':'
    decl.value = decl.value.replace(/\s+/g, ' ').trim()
    if (decl.important) {
      decl.raws.important = '!important'
    }
  })
  root.walkRules(rule => {
    rule.raws.before = ''
    rule.raws.between = ''
    rule.raws.after = ''
    rule.raws.semicolon = false
    if (rule.selectors) {
      rule.selector = rule.selectors.map(normalizeSelector).join(',')
    }
  })
  root.walkAtRules(atRule => {
    atRule.raws.before = ''
    atRule.raws.between = ''
    atRule.raws.after = ''
    atRule.raws.afterName = ' '
    if (atRule.params) {
      atRule.params = atRule.params
        .replace(/\s+/g, ' ')
        .replace(/\s*:\s*/g, ':')
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')')
        .trim()
    }
  })
  return root.toString().trim()
}

function readOptionalFile(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : ''
}

function syncArticleCssAssets(rootDir) {
  const reactNotionBase = readOptionalFile(
    path.resolve(rootDir, 'node_modules/react-notion-x/src/styles.css')
  )
  const projectNotion = readOptionalFile(
    path.resolve(rootDir, 'styles/notion.css')
  )
  const prismCode = readOptionalFile(
    path.resolve(rootDir, 'styles/prism-code.css')
  )

  if (!reactNotionBase && !projectNotion && !prismCode) {
    return { notionHash: '', prismHash: '' }
  }

  let minified = ''
  try {
    const baseRoot = reactNotionBase
      ? parseAndPruneRoot(reactNotionBase, true)
      : null
    const projectRoot = projectNotion
      ? parseAndPruneRoot(projectNotion, true)
      : null
    const prismRoot = prismCode ? parseAndPruneRoot(prismCode, false) : null

    deduplicateOverriddenDeclarations(baseRoot, projectRoot)

    minified = [baseRoot, projectRoot, prismRoot]
      .filter(Boolean)
      .map(stringifyMinifiedRoot)
      .filter(Boolean)
      .join('')
  } catch {
    minified = [reactNotionBase, projectNotion, prismCode]
      .filter(Boolean)
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/[ \t]*\r?\n[ \t]*/g, '')
      .trim()
  }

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
