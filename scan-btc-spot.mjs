import { INTERVAL_MS, screen } from './tgcloud/lib/screen.js';

const end = Math.floor(Date.now() / INTERVAL_MS) * INTERVAL_MS;
const start = end - 240 * INTERVAL_MS;
const url = new URL('https://api.exchange.coinbase.com/products/BTC-USD/candles');
url.search = new URLSearchParams({
  start: new Date(start).toISOString(),
  end: new Date(end).toISOString(),
  granularity: String(INTERVAL_MS / 1000),
});

const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
if (!response.ok) throw new Error(`Coinbase Exchange HTTP ${response.status}`);
const rows = await response.json();
if (!Array.isArray(rows)) throw new Error('Unexpected Coinbase candle response');

const closed = new Map();
for (const [seconds, low, high, open, close] of rows) {
  const t = seconds * 1000;
  if (!Number.isSafeInteger(t) || t % INTERVAL_MS !== 0 ||
      ![low, high, open, close].every(value => Number.isFinite(value) && value > 0) ||
      low > Math.min(open, close) || high < Math.max(open, close)) {
    throw new Error('Invalid Coinbase candle');
  }
  if (t >= start && t + INTERVAL_MS <= end) closed.set(t, { t, l: low, h: high, c: close });
}

const candles = [];
for (let t = end - INTERVAL_MS; closed.has(t); t -= INTERVAL_MS) {
  candles.push(closed.get(t));
}
if (candles.length < 60) throw new Error('Fewer than 60 consecutive completed BTC/USD candles');
candles.reverse();

console.log(JSON.stringify({
  ...screen(candles),
  mode: 'SIMULATION_ONLY',
  source: 'Coinbase Exchange spot',
  symbol: 'BTC/USD',
  timeframe: '5m',
}, null, 2));
