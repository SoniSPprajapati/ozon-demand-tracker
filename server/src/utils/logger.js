const MAX_BUFFER = 100;
const recentLogs = [];

function pushLog(level, message, meta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta ? { meta } : {}),
  };
  recentLogs.unshift(entry);
  if (recentLogs.length > MAX_BUFFER) {
    recentLogs.length = MAX_BUFFER;
  }
  const line = `[${entry.timestamp}] [${level.toUpperCase()}] ${message}`;
  if (level === 'error') {
    console.error(line, meta || '');
  } else if (level === 'warn') {
    console.warn(line, meta || '');
  } else {
    console.log(line, meta ? JSON.stringify(meta) : '');
  }
}

export const logger = {
  info: (msg, meta) => pushLog('info', msg, meta),
  warn: (msg, meta) => pushLog('warn', msg, meta),
  error: (msg, meta) => pushLog('error', msg, meta),
  getRecent: (limit = 30) => recentLogs.slice(0, limit),
};
