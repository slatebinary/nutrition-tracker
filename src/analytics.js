export const NUTRIENTS=["protein","fat","carbs","energy"];
export function aggregateDaily(entries){
 const days=new Map();
 for(const entry of entries){
  if(!entry?.date)continue;
  if(!days.has(entry.date))days.set(entry.date,{date:entry.date,protein:null,fat:null,carbs:null,energy:null});
  const day=days.get(entry.date);
  for(const key of NUTRIENTS){const value=entry.nutrients?.[key];if(value!==null&&value!==undefined&&Number.isFinite(value))day[key]=(day[key]??0)+value;}
 }
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function summarize(values){
 const data=values.filter(v=>Number.isFinite(v)).slice().sort((a,b)=>a-b);
 if(!data.length)return{count:0,average:null,median:null,min:null,max:null};
 const middle=Math.floor(data.length/2);
 return{count:data.length,average:data.reduce((a,b)=>a+b,0)/data.length,median:data.length%2?data[middle]:(data[middle-1]+data[middle])/2,min:data[0],max:data.at(-1)};
}

const PERIODS=["week","month","quarter","halfYear","year"];
export function summarizePeriodAverages(daily,period){
 if(!PERIODS.includes(period))throw new RangeError("Unsupported analytics period");
 const buckets=new Map();
 for(const day of daily){
  if(!day?.date)continue;
  const date=new Date(day.date+"T00:00:00Z");
  if(!Number.isFinite(date.getTime()))continue;
  const year=date.getUTCFullYear(),month=date.getUTCMonth();
  let key;
  if(period==="week"){const monday=new Date(date);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));key=monday.toISOString().slice(0,10);}
  else if(period==="month")key=day.date.slice(0,7);
  else if(period==="quarter")key=year+"-Q"+(Math.floor(month/3)+1);
  else if(period==="halfYear")key=year+"-H"+(month<6?1:2);
  else key=String(year);
  if(!buckets.has(key))buckets.set(key,{protein:null,fat:null,carbs:null,energy:null});
  const bucket=buckets.get(key);
  for(const nutrient of NUTRIENTS){const value=day[nutrient];if(value!==null&&value!==undefined&&Number.isFinite(value))bucket[nutrient]=(bucket[nutrient]??0)+value;}
 }
 const metrics=Object.fromEntries(NUTRIENTS.map(nutrient=>[nutrient,summarize([...buckets.values()].map(bucket=>bucket[nutrient]).filter(value=>value!==null))]));
 return{periods:buckets.size,metrics};
}
