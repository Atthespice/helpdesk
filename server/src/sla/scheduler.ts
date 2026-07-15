import cron from 'node-cron'
import { checkSlaBreaches } from './breach-check'
import { logger } from '../lib/logger'
import { captureException } from '../lib/error-tracking'

export function startSlaBreachScheduler() {
  cron.schedule('*/5 * * * *', async () => {
    try {
      const count = await checkSlaBreaches()
      if (count > 0) logger.info('SLA breach check', { breachedCount: count })
    } catch (err) {
      captureException(err, { operation: 'checkSlaBreaches' })
    }
  })
}
