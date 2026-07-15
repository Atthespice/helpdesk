import { logger } from '../lib/logger'
import { captureException } from '../lib/error-tracking'

// Unlike the Gmail/SIS/Voyage "provision, don't connect" stubs, this is fully functional —
// a Slack incoming webhook is a single URL, no OAuth/schema decisions needed, so there's
// nothing to stub. It just no-ops (logged) until SLACK_WEBHOOK_URL is set.
export async function notifySlaBreach(ticketId: string, subject: string) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL
  if (!webhookUrl) {
    logger.info('SLA breach notification skipped (SLACK_WEBHOOK_URL not set)', { ticketId })
    return
  }

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: `:rotating_light: SLA breached: "${subject}" (${ticketId})` }),
    })
  } catch (err) {
    captureException(err, { operation: 'notifySlaBreach', ticketId })
  }
}
