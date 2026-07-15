// Placeholder — not implemented. Provisioned ahead of full Phase 7 KB retrieval because no
// embeddings provider is connected yet: the Claude Messages API has no embeddings endpoint,
// so this needs a separate provider. Decided on Voyage AI — Anthropic's recommended/partnered
// embeddings provider — but it needs its own account and API key (VOYAGE_API_KEY, reserved
// in server/.env.example) that doesn't exist yet. Same "provision, don't connect" shape as
// the Gmail (Phase 3) and SIS (Phase 5) decisions in tech-stack.md.
//
// When this gets built out, it needs to call Voyage's embeddings endpoint with model
// "voyage-3.5" at output_dimension 1024 — matching kb_entries.embedding's column width (see
// migration 1784012615397_create-kb-entries-table.sql). Changing model/dimension later means
// changing that column too.

export function embedText(_text: string): Promise<number[]> {
  return Promise.reject(
    new Error('Embeddings provider not yet connected — see Phase 7 in implementation-plan.md'),
  )
}
