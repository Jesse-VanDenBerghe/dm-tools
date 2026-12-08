export interface ProposalChange {
  field: string
  old?: unknown
  new: unknown
}

function stableEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** Validate proposed field changes, rejecting empty arrays (without image attachments) and pure no-ops. */
export function validateProposalChanges(changes: unknown, hasAttachImage = false): ProposalChange[] {
  if (!Array.isArray(changes)) {
    throw new Error('changes must be a list of { field, old, new }')
  }

  if (changes.length === 0 && !hasAttachImage) {
    throw new Error('Proposal must include at least one change (or attachImage).')
  }

  for (const entry of changes) {
    if (
      !entry
      || typeof entry !== 'object'
      || Array.isArray(entry)
      || typeof (entry as { field?: unknown }).field !== 'string'
      || !(entry as { field: string }).field.trim()
      || !('new' in entry)
    ) {
      throw new Error('Each change must be an object with a non-empty field name and a new value.')
    }
  }

  const typed = changes as ProposalChange[]
  if (typed.length > 0 && !hasAttachImage && typed.every(c => stableEqual(c.old, c.new))) {
    throw new Error('Proposal has no actual changes (every field matches its current value).')
  }

  return typed
}
