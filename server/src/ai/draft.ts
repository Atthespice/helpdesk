import { anthropic, MODELS } from './client'

export async function generateDraftReply(params: {
  subject: string
  thread: { author_type: string; body: string }[]
  context: string[]
}): Promise<string | null> {
  const threadText = params.thread.map((m) => `${m.author_type}: ${m.body}`).join('\n\n')
  const contextText = params.context.length
    ? `Relevant past resolutions:\n\n${params.context.join('\n\n---\n\n')}`
    : 'No relevant past resolutions were found.'

  const response = await anthropic.messages.create({
    model: MODELS.draftReply,
    max_tokens: 1024,
    messages: [
      {
        role: 'user',
        content: `You are drafting a reply for a student support agent to review and send. Write a helpful, empathetic, professional reply to the student's ticket below. This is a DRAFT only — an agent will review and edit it before sending, so do not include a signature or a greeting placeholder like [Agent Name].\n\nSubject: ${params.subject}\n\nConversation so far:\n${threadText}\n\n${contextText}`,
      },
    ],
  })

  const textBlock = response.content.find((block) => block.type === 'text')
  return textBlock && textBlock.type === 'text' ? textBlock.text : null
}
