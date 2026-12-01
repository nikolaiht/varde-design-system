// A reader of the Markdown a write-up in `docs/` is written in: headings, paragraphs, lists,
// tables and code blocks, with bold, code and links inside a line. It gives what the text holds
// as data, and a page draws that with the components of Varde. It reads the part of Markdown the
// write-ups use and no more: what it does not know is a paragraph.

/** A run of a line: plain, bold, code, or a link. */
export interface Inline {
  text: string
  code?: boolean
  strong?: boolean
  href?: string
}

export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'code'; text: string }

/** A write-up in parts: its title, what stands before the first section, and each section under its heading. */
export interface WriteUp {
  title?: string
  intro: Block[]
  sections: { heading: string; blocks: Block[] }[]
}

const cellsOf = (line: string): string[] =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim())

const isTableRule = (line: string): boolean => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)
const ITEM = /^\s*(?:[-*]|(\d+)[.)])\s+(.*)$/

export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]!
    if (line.trim() === '') {
      index++
      continue
    }
    if (line.startsWith('```')) {
      const code: string[] = []
      for (index++; index < lines.length && !lines[index]!.startsWith('```'); index++) code.push(lines[index]!)
      index++
      blocks.push({ type: 'code', text: code.join('\n') })
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1]!.length, text: heading[2]!.trim() })
      index++
      continue
    }
    if (line.trim().startsWith('|') && index + 1 < lines.length && isTableRule(lines[index + 1]!)) {
      const header = cellsOf(line)
      const rows: string[][] = []
      for (index += 2; index < lines.length && lines[index]!.trim().startsWith('|'); index++) rows.push(cellsOf(lines[index]!))
      blocks.push({ type: 'table', header, rows })
      continue
    }
    const item = ITEM.exec(line)
    if (item) {
      const ordered = item[1] !== undefined
      const items: string[] = []
      for (; index < lines.length; index++) {
        const next = ITEM.exec(lines[index]!)
        if (next && (next[1] !== undefined) === ordered) items.push(next[2]!.trim())
        // A line that goes on from the item before it.
        else if (lines[index]!.trim() !== '' && /^\s+/.test(lines[index]!) && items.length > 0) items[items.length - 1] += ` ${lines[index]!.trim()}`
        else break
      }
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    const paragraph: string[] = []
    for (; index < lines.length && lines[index]!.trim() !== '' && !/^(#{1,6}\s|```)/.test(lines[index]!) && !ITEM.test(lines[index]!) && !lines[index]!.trim().startsWith('|'); index++) paragraph.push(lines[index]!.trim())
    if (paragraph.length === 0) {
      // A line that begins as a table and is none.
      paragraph.push(line.trim())
      index++
    }
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') })
  }
  return blocks
}

/** A write-up by its title and its sections: a level 1 heading is the title, a level 2 heading opens a section, and a deeper one is set in bold in its section. */
export function parseWriteUp(markdown: string): WriteUp {
  const writeUp: WriteUp = { intro: [], sections: [] }
  for (const block of parseBlocks(markdown)) {
    if (block.type === 'heading' && block.level === 1 && writeUp.title === undefined && writeUp.sections.length === 0) writeUp.title = block.text
    else if (block.type === 'heading' && block.level <= 2) writeUp.sections.push({ heading: block.text, blocks: [] })
    else (writeUp.sections.at(-1)?.blocks ?? writeUp.intro).push(block.type === 'heading' ? { type: 'paragraph', text: `**${block.text}**` } : block)
  }
  return writeUp
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\([^)\s]+\))/g

/** A line in runs. A link to somewhere on the web is a link, and one to a file of the repository is its text with the path as code. */
export function parseInline(text: string): Inline[] {
  const runs: Inline[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) runs.push({ text: text.slice(last, match.index) })
    const [found] = match
    if (found.startsWith('`')) runs.push({ text: found.slice(1, -1), code: true })
    else if (found.startsWith('**')) runs.push({ text: found.slice(2, -2), strong: true })
    else {
      const [, label, target] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(found)!
      if (/^https?:\/\//.test(target!)) runs.push({ text: label!, href: target! })
      else runs.push({ text: `${label} (` }, { text: target!, code: true }, { text: ')' })
    }
    last = match.index + found.length
  }
  if (last < text.length) runs.push({ text: text.slice(last) })
  return runs
}
