const ts = () => new Date().toISOString();
const MAX = 300;
const buffer = [];
const listeners = [];

function emit(level, m) {
  const line = `${ts()} ${level} ${m}`;
  buffer.push(line);
  if (buffer.length > MAX) buffer.shift();
  if (level === 'ERROR') console.error(line);
  else if (level === 'WARN ') console.warn(line);
  else console.log(line);
  for (const cb of listeners) {
    try { cb(line); } catch {}
  }
}

const logger = {
  info: (m) => emit('INFO ', m),
  warn: (m) => emit('WARN ', m),
  error: (m) => emit('ERROR', m),
  buffer: () => buffer.slice(),
  onLine: (cb) => listeners.push(cb)
};

module.exports = { logger };
