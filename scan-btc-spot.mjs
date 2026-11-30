import {INTERVAL_MS, screen} from './tgcloud/lib/screen.js';
import {fetchCoinbaseCandles, consecutiveTail} from './crypto-market.mjs';
const end=Math.floor(Date.now()/INTERVAL_MS)*INTERVAL_MS;
const candles=consecutiveTail(await fetchCoinbaseCandles(end-240*INTERVAL_MS,end,INTERVAL_MS),end,INTERVAL_MS);
if(candles.length<60)throw Error('Fewer than 60 consecutive completed BTC/USD candles');
console.log(JSON.stringify({...screen(candles),mode:'SIMULATION_ONLY',source:'Coinbase Exchange spot',symbol:'BTC/USD',timeframe:'5m'},null,2));
