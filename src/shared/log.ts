type Level = 'debug' | 'warn' | 'error';

const emit = (level: Level, message: string, context?: object) =>
  (level === 'error' || level === 'warn' ? console.error : console.log)({
    level,
    time: new Date().toISOString(),
    msg: message,
    ...context
  });

/** Writes one object a line to the console: the level, time, message and context, with warnings and errors to stderr. */
export const log = {
  debug: (message: string, context?: object) => emit('debug', message, context),
  warn: (message: string, context?: object) => emit('warn', message, context),
  error: (message: string, error?: unknown, context?: object) => {
    const detail =
      error instanceof Error
        ? { name: error.name, message: error.message, stack: error.stack }
        : error != null
        ? { value: String(error) }
        : undefined;

    emit('error', message, { ...context, ...(detail && { error: detail }) });
  }
};
