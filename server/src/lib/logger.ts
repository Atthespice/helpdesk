type LogFields = Record<string, unknown>

// One JSON object per line to stdout — the shape any log aggregator (CloudWatch, Datadog,
// a simple `docker logs | jq`) expects, without pulling in a logging dependency for it.
function log(level: 'info' | 'warn' | 'error', message: string, fields: LogFields) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, message, ...fields }))
}

export const logger = {
  info: (message: string, fields: LogFields = {}) => log('info', message, fields),
  warn: (message: string, fields: LogFields = {}) => log('warn', message, fields),
  error: (message: string, fields: LogFields = {}) => log('error', message, fields),
}
