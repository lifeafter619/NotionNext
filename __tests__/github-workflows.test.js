const fs = require('fs')
const path = require('path')

const WORKFLOWS_DIR = path.join(__dirname, '..', '.github', 'workflows')

function readWorkflow(fileName) {
  return fs.readFileSync(path.join(WORKFLOWS_DIR, fileName), 'utf8')
}

function getUncommentedLines(content) {
  return content
    .split(/\r?\n/)
    .filter(line => !line.trimStart().startsWith('#'))
}

function listWorkflowFiles() {
  return fs
    .readdirSync(WORKFLOWS_DIR)
    .filter(name => /\.(yml|yaml)$/i.test(name))
    .sort()
}

describe('GitHub Actions workflow safety', () => {
  test('CI runs lint, type checks, and tests for main pull requests and pushes', () => {
    const activeText = getUncommentedLines(readWorkflow('ci.yml')).join('\n')

    expect(activeText).toMatch(/^\s*pull_request:\s*$/m)
    expect(activeText).toMatch(/^\s*push:\s*$/m)
    expect(activeText).toContain('branches: [main]')
    expect(activeText).toContain('yarn lint')
    expect(activeText).toContain('yarn type-check')
    expect(activeText).toContain('yarn test --passWithNoTests')
  })

  test('upstream sync only runs manually for forks', () => {
    const activeText = getUncommentedLines(readWorkflow('sync.yaml')).join('\n')

    expect(activeText).toMatch(/^\s*workflow_dispatch:\s*$/m)
    expect(activeText).toContain('github.event.repository.fork')
    expect(activeText).not.toMatch(/^\s*schedule:\s*$/m)
  })

  test.each(['originality-proofs.yml', 'seo-submit.yml'])(
    '%s gates scheduled work',
    fileName => {
      const activeText = getUncommentedLines(readWorkflow(fileName)).join('\n')

      expect(activeText).toMatch(/^\s*schedule:\s*$/m)
      expect(activeText).toMatch(/^\s*if:\s*/m)
    }
  )

  test('no workflow uses EOL Python 3.8', () => {
    const eolPy38 = /python-version:\s*['"]?3\.8(?:['"\s]|$)/i
    const workflowFiles = listWorkflowFiles()
    expect(workflowFiles.length).toBeGreaterThan(0)

    for (const fileName of workflowFiles) {
      const activeText = getUncommentedLines(readWorkflow(fileName)).join('\n')
      expect(activeText).not.toMatch(eolPy38)
    }
  })
})
