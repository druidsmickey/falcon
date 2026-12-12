// Keeps the browser of WhatsApp from using up the memory of the server. WhatsApp Web grows the longer it stays open, most on
// a busy day, and a server with no memory left freezes. These are the decisions; routes/whatsapp.js does the restarting.
const fs = require('fs');
const { execFileSync } = require('child_process');

const MINUTE = 60 * 1000;
/** After a restart the browser is not restarted again for a low memory sooner than this (something else is using it then). */
const WATCHDOG_GAP_MS = 10 * MINUTE;
/** A login restarts a big browser only when it was started at least this long ago. */
const LOGIN_GAP_MS = 3 * 60 * MINUTE;

/** A number from the environment; "off" (or 0) switches it off (null). */
function limit(value, fallback) {
  const text = String(value === undefined ? '' : value).trim().toLowerCase();
  if (text === 'off' || text === 'false' || text === '0') return null;
  const number = Number(text);
  return text !== '' && Number.isFinite(number) && number > 0 ? number : fallback;
}

/**
 * The limits, in MB. WHATSAPP_LOW_MEMORY_MB (default 500): the browser is restarted when the server has less memory than
 * this left. WHATSAPP_LOGIN_RESTART_MB (default 700): a login restarts the browser when it uses more than this.
 */
function limits(env = process.env) {
  return {
    lowMb: limit(env.WHATSAPP_LOW_MEMORY_MB, 500),
    bigMb: limit(env.WHATSAPP_LOGIN_RESTART_MB, 700),
    // WHATSAPP_MAX_BROWSER_MB (default 2200): the browser is restarted whenever it uses more than this, logged in or not
    maxMb: limit(env.WHATSAPP_MAX_BROWSER_MB, 2200),
  };
}

/** The memory the server still has for programs (MemAvailable), in MB; null when it cannot be read (not Linux). */
function parseAvailableMb(meminfo) {
  const found = /^MemAvailable:\s+(\d+)\s*kB/m.exec(String(meminfo || ''));
  return found ? Math.round(Number(found[1]) / 1024) : null;
}

function availableMemoryMb(read = () => fs.readFileSync('/proc/meminfo', 'utf8')) {
  try {
    return parseAvailableMb(read());
  } catch {
    return null;
  }
}

/**
 * What the browser takes in MB: the processes that were started on the session folder and everything they started
 * (`ps -eo pid=,ppid=,rss=,args=`). Null when there are none.
 */
function browserMbFromPs(psText, sessionPath) {
  const rows = [];
  for (const line of String(psText || '').split('\n')) {
    const found = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (found) rows.push({ pid: Number(found[1]), ppid: Number(found[2]), kb: Number(found[3]), args: found[4] });
  }
  const mine = new Set(rows.filter(r => r.args.includes(sessionPath)).map(r => r.pid));
  if (mine.size === 0) return null;
  // processes that were started by those (a browser that runs without a zygote has its renderers as children)
  let grew = true;
  while (grew) {
    grew = false;
    for (const r of rows) {
      if (!mine.has(r.pid) && mine.has(r.ppid)) {
        mine.add(r.pid);
        grew = true;
      }
    }
  }
  return Math.round(rows.filter(r => mine.has(r.pid)).reduce((sum, r) => sum + r.kb, 0) / 1024);
}

function browserMemoryMb(sessionPath) {
  if (process.platform !== 'linux') return null;
  try {
    return browserMbFromPs(execFileSync('ps', ['-eo', 'pid=,ppid=,rss=,args='], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }), sessionPath);
  } catch {
    return null;
  }
}

/**
 * Every minute: 'restart' when the server has little memory left or the browser itself has grown too big, 'warn' (the same, but
 * it was started a moment ago, so restarting again would not help) or 'none'.
 */
function watchdogAction({ availableMb, lowMb, browserMb, maxMb, sinceStartMs }) {
  const low = availableMb != null && lowMb != null && availableMb < lowMb;
  const big = browserMb != null && maxMb != null && browserMb > maxMb;
  if (!low && !big) return 'none';
  return sinceStartMs < WATCHDOG_GAP_MS ? 'warn' : 'restart';
}

/** At a login: 'restart' only for a browser that is big and was not started lately; a small one is left alone. */
function loginAction({ browserMb, bigMb, sinceStartMs }) {
  if (browserMb === null || browserMb === undefined || bigMb === null || browserMb < bigMb) return 'none';
  return sinceStartMs < LOGIN_GAP_MS ? 'none' : 'restart';
}

// what happens elsewhere in the app that the browser has to know about: a login, and the Read messages switch
const listeners = { login: [], reading: [] };
function on(event, fn) {
  listeners[event].push(fn);
}
function emit(event, value) {
  for (const fn of listeners[event]) {
    Promise.resolve()
      .then(() => fn(value))
      .catch(error => console.log(`WhatsApp browser (${event}):`, error.message));
  }
}

module.exports = { limits, parseAvailableMb, availableMemoryMb, browserMbFromPs, browserMemoryMb, watchdogAction, loginAction, on, emit, WATCHDOG_GAP_MS, LOGIN_GAP_MS };
