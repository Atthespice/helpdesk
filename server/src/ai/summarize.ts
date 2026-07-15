import { z } from 'zod'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { anthropic, MODELS } from './client'

const SummarySchema = z.object({
  summary: z.string(),
})

export async function summarizeThread(
  messages: { author_type: string; body: string }[],
): Promise<string | null> {
  const transcript = messages.map((m) => `${m.author_type}: ${m.body}`).join('\n\n')

  const response = await anthropic.messages.parse({
    model: MODELS.summarization,
    max_tokens: 512,
    messages: [
      {
        role: 'user',
        content: `Summarize this support ticket conversation in 2-3 sentences for an agent who is about to pick it up and hasn't read it yet.\n\n${transcript}`,
      },
    ],
    output_config: { format: zodOutputFormat(SummarySchema) },
  })

  return response.parsed_output?.summary ?? null
}
