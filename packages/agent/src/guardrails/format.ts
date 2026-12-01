import type { CheckResult, Finding } from './check.ts'

// A result of `check` written out: as text, for whoever runs the command to read, and as JSON,
// for a program.

/** `1 file`, `3 files`. */
function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function block(finding: Finding): string {
  return [
    `${finding.file}:${finding.line}:${finding.column}  ${finding.rule}`,
    `  ${finding.found}`,
    `  Why: ${finding.why}`,
    `  Use instead: ${finding.instead}`,
    `  Read more: ${finding.more}`,
  ].join('\n')
}

/**
 * The result as text: a block for each finding, with a blank line after it, and a last line that
 * counts the findings, the files they are in and the files that were checked. With no finding it
 * is that one line. When no file was checked, because none of what was named is a `.vue` file,
 * the last line says that and not that nothing was found. The warning of the result is not in the text: it is not about a file.
 */
export function formatText(result: CheckResult): string {
  const files = counted(result.filesChecked, 'file')
  const nothingChecked = 'No .vue files to check.'
  if (result.findings.length === 0) return result.filesChecked === 0 ? nothingChecked : `No findings in ${files}.`
  const withFindings = new Set(result.findings.map((finding) => finding.file)).size
  const total =
    result.filesChecked === 0 ? nothingChecked : `${counted(result.findings.length, 'finding')} in ${withFindings} of ${files}.`
  return [...result.findings.map(block), total].join('\n\n')
}

/** The result as JSON: `{ "findings": Finding[], "filesChecked": number, "warning"?: string }`. */
export function formatJson(result: CheckResult): string {
  return JSON.stringify(result, null, 2)
}
