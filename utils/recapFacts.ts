/** Quill writes the state snapshot as "- Label: text" bullets; short leading labels become headings. */
export function recapFacts(snapshot: string | null | undefined): Array<{ label: string; value: string }> {
  return (snapshot ?? '').split('\n').map(l => l.replace(/^\s*[-*]\s*/, '').trim()).filter(Boolean).map((line) => {
    const i = line.indexOf(': ')
    const labelled = i > 0 && i <= 40
    const value = labelled ? line.slice(i + 2) : line
    return { label: labelled ? line.slice(0, i) : '', value: value.charAt(0).toUpperCase() + value.slice(1) }
  })
}

export function recapParagraphs(recap: string | null | undefined): string[] {
  return (recap ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
}
