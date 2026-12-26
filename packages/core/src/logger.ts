import pino from 'pino';
export type Logger = pino.Logger;
export function createLogger(level: string): Logger {
  return pino({
    level,
    base: { service: 'farmerapp-api' },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', 'apiKey', '*.pin', '*.password', '*.secret'],
      censor: '[REDACTED]',
    },
  });
}
