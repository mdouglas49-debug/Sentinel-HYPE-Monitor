// Public market data only. No account or order endpoints.
export const marketSymbol = process.env.SENTINEL_MARKET || 'HYPE';
if (!['HYPE', 'BTC/USD'].includes(marketSymbol)) throw Error('Unsupported Sentinel market');
export const marketId = marketSymbol === 'BTC/USD' ? 'BTCUSD' : 'HYPE';
export const marketSource = marketSymbol === 'BTC/USD' ? 'Coinbase Exchange spot' : 'Hyperliquid';

export function parseCoinbaseCandles(rows, start, end, interval) {
  if (!Array.isArray(rows)) throw Error('Unexpected Coinbase candle response');
  const unique = new Map();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 6) throw Error('Invalid Coinbase candle');
    const [seconds, low, high, open, close, volume] = row;
    const t = seconds * 1000;
    if (!Number.isSafeInteger(t) || t % interval ||
        ![low, high, open, close, volume].every(Number.isFinite) ||
        low <= 0 || high < low || open < low || open > high || close < low || close > high || volume < 0) {
      throw Error('Invalid Coinbase candle');
    }
    if (t >= start && t + interval <= end) unique.set(t, {t, o: open, h: high, l: low, c: close});
  }
  return [...unique.values()].sort((a, b) => a.t - b.t);
}

export async function fetchCoinbaseCandles(start, end, interval) {
  // Coinbase returns at most 300 candles. Bounded history preserves real gaps.
  const boundedStart = Math.max(start, end - 299 * interval);
  const url = new URL('https://api.exchange.coinbase.com/products/BTC-USD/candles');
  url.search = new URLSearchParams({start: new Date(boundedStart).toISOString(), end: new Date(end).toISOString(), granularity: String(interval / 1000)});
  const response = await fetch(url, {headers: {'User-Agent': 'Sentinel-BTC-Scanner'}, signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw Error(`Coinbase Exchange HTTP ${response.status}`);
  return parseCoinbaseCandles(await response.json(), boundedStart, end, interval);
}

export async function fetchMarketCandles(start, end, interval) {
  if (marketSymbol === 'BTC/USD') return fetchCoinbaseCandles(start, end, interval);
  const response = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({type: 'candleSnapshot', req: {coin: 'HYPE', interval: interval === 60000 ? '1m' : '5m', startTime: start, endTime: end}}),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error(`Hyperliquid HTTP ${response.status}`);
  return (await response.json()).map(c => ({t: Number(c.t), o: Number(c.o), h: Number(c.h), l: Number(c.l), c: Number(c.c)}));
}

export function consecutiveTail(candles, end, interval) {
  const byTime = new Map(candles.map(c => [c.t, c]));
  const tail = [];
  for (let t = end - interval; byTime.has(t); t -= interval) tail.push(byTime.get(t));
  return tail.reverse();
}
