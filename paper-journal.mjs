// Paper simulation only. No trading keys or order endpoints.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {advanceTrade,startTrade,parseBars,defaults,MINUTE,summarize,orderAssumptions} from './paper-engine.mjs';
import {validateOrder} from './paper-order.mjs';
import {validateBackgroundJournal as validateJournal} from './paper-journal-validation.mjs';
import {updatePortfolio,validateRiskControl} from './paper-risk.mjs';
import {marketSymbol, fetchMarketCandles} from './crypto-market.mjs';
export {validateJournal};
export function updateJournal(previous,incoming,bars,end,command){
 const orders=previous?validateJournal(previous).orders.map(o=>({...o})):[];
 if(incoming){const o=validateOrder(incoming);if(!orders.some(x=>x.signal_id===o.signal_id))orders.push({...o,tracking:startTrade(o,orderAssumptions(o))});}
 for(const o of orders)o.tracking=advanceTrade(o,o.tracking,bars,end);
 orders.sort((a,b)=>Date.parse(b.timestamp)-Date.parse(a.timestamp));
 const retained=orders;
 return {schema:1,mode:'SIMULATION_ONLY',updated_at:new Date(end).toISOString(),assumptions:defaults,orders:retained,portfolio:updatePortfolio(previous?.portfolio,incoming,bars,end,command),summary:summarize(retained.map(o=>o.tracking)),retention:'Complete independent paper setup history; realized drawdown excludes open positions.'};
}
export async function run(){
 const previous=existsSync('previous-journal/paper-journal.json')?validateJournal(JSON.parse(readFileSync('previous-journal/paper-journal.json','utf8'))):null;
 const incoming=existsSync('simulated-order.json')?validateOrder(JSON.parse(readFileSync('simulated-order.json','utf8'))):null;
 if ([...(previous?.orders || []), ...(previous?.portfolio?.orders || []), ...(incoming ? [incoming] : [])].some(o => o.symbol !== marketSymbol)) throw Error('Journal market mismatch; refusing to mix market prices.');
 const command=process.env.PAPER_CONTROL?validateRiskControl(JSON.parse(process.env.PAPER_CONTROL)):undefined;
 const end=Math.floor(Date.now()/MINUTE)*MINUTE;
 const nexts=(previous?.orders||[]).filter(o=>!['CLOSED','SKIPPED'].includes(o.tracking.state)).map(o=>o.tracking.next_candle);
 for(const o of previous?.portfolio?.orders||[])if(!['CLOSED','SKIPPED'].includes(o.tracking.state))nexts.push(o.tracking.next_candle);
 if(incoming)nexts.push(startTrade(incoming,orderAssumptions(incoming)).next_candle);
 let bars=[],marketError=null;
 if(nexts.some(t=>t+MINUTE<=end)){
  try{bars=parseBars(await fetchMarketCandles(Math.max(Math.min(...nexts),end-4999*MINUTE),end,MINUTE),end);}catch{marketError='One-minute history unavailable; unresolved paper positions remain unverified.';}
 }
 const journal=updateJournal(previous,incoming,bars,end,command);journal.market_error=marketError;writeFileSync('paper-journal.json',JSON.stringify(journal));console.log(JSON.stringify({paper_only:true,asof:journal.updated_at,entries:journal.orders.length,...journal.summary}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run();
