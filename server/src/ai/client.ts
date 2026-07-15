import Anthropic from '@anthropic-ai/sdk'

export const anthropic = new Anthropic() // reads ANTHROPIC_API_KEY from env

// Cheaper/faster model for classification and summarization; a stronger model is used
// for draft reply generation (Phase 7) — see tech-stack.md's model decision.
export const MODELS = {
  classification: 'claude-haiku-4-5',
  summarization: 'claude-haiku-4-5',
  draftReply: 'claude-sonnet-5',
} as const
