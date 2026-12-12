export const NUTRIENTS=["protein","fat","carbs","fiber","energy"];
export function aggregateDaily(entries){
 const days=new Map();
 for(const entry of entries){
  if(!entry?.date)continue;
  if(!days.has(entry.date))days.set(entry.date,{date:entry.date,totals:Object.fromEntries(NUTRIENTS.map(key=>[key,0])),missing:new Set()});
  const day=days.get(entry.date);
  for(const key of NUTRIENTS){const value=entry.nutrients?.[key];if(value!==null&&value!==undefined&&Number.isFinite(value))day.totals[key]+=value;else day.missing.add(key);}
 }
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(day=>({date:day.date,...Object.fromEntries(NUTRIENTS.map(key=>[key,day.missing.has(key)?null:day.totals[key]]))}));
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
  if(!buckets.has(key))buckets.set(key,{protein:null,fat:null,carbs:null,fiber:null,energy:null});
  const bucket=buckets.get(key);
  for(const nutrient of NUTRIENTS){const value=day[nutrient];if(value!==null&&value!==undefined&&Number.isFinite(value))bucket[nutrient]=(bucket[nutrient]??0)+value;}
 }
 const metrics=Object.fromEntries(NUTRIENTS.map(nutrient=>[nutrient,summarize([...buckets.values()].map(bucket=>bucket[nutrient]).filter(value=>value!==null))]));
 return{periods:buckets.size,metrics};
}

const parseDay=date=>{const [year,month,day]=date.split("-").map(Number);return new Date(Date.UTC(year,month-1,day));};
const dayKey=date=>date.toISOString().slice(0,10);
const shiftDay=(date,days)=>{const value=parseDay(date);value.setUTCDate(value.getUTCDate()+days);return dayKey(value);};
export function rollingAverageSeries(data,windowDays,extendToDate=null){
 if(!Number.isInteger(windowDays)||windowDays<1)throw new RangeError("Rolling window must be a positive number of days");
 const sorted=data.filter(point=>point?.date&&Number.isFinite(point.value)).slice().sort((a,b)=>a.date.localeCompare(b.date));
 if(!sorted.length)return[];
 const result=[];let start=0,sum=0;
 for(let index=0;index<sorted.length;index++){
  sum+=sorted[index].value;const firstDate=shiftDay(sorted[index].date,-(windowDays-1));
  while(start<=index&&sorted[start].date<firstDate){sum-=sorted[start].value;start++;}
  result.push({date:sorted[index].date,value:sum/(index-start+1),count:index-start+1});
 }
 if(extendToDate&&extendToDate>sorted.at(-1).date){
  const firstDate=shiftDay(extendToDate,-(windowDays-1));let total=0,count=0;
  for(let i=sorted.length-1;i>=0&&sorted[i].date>=firstDate;i--){total+=sorted[i].value;count++;}
  if(count)result.push({date:extendToDate,value:total/count,count});
 }
 return result;
}
export function fixedAverageSeries(data,period){
 if(!PERIODS.includes(period))throw new RangeError("Unsupported fixed averaging period");
 const buckets=new Map();
 for(const point of data.filter(item=>item?.date&&Number.isFinite(item.value))){
  const date=parseDay(point.date),year=date.getUTCFullYear(),month=date.getUTCMonth();let key,start;
  if(period==="week"){const monday=new Date(date);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));start=dayKey(monday);key=start;}
  else if(period==="month"){start=year+"-"+String(month+1).padStart(2,"0")+"-01";key=start.slice(0,7);}
  else if(period==="quarter"){const first=Math.floor(month/3)*3;start=year+"-"+String(first+1).padStart(2,"0")+"-01";key=year+"-Q"+(Math.floor(month/3)+1);}
  else if(period==="halfYear"){const first=month<6?0:6;start=year+"-"+String(first+1).padStart(2,"0")+"-01";key=year+"-H"+(first===0?1:2);}
  else{start=year+"-01-01";key=String(year);}
  const bucket=buckets.get(key)||{date:start,periodKey:key,sum:0,count:0};bucket.sum+=point.value;bucket.count++;buckets.set(key,bucket);
 }
 return[...buckets.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(bucket=>({date:bucket.date,value:bucket.sum/bucket.count,count:bucket.count,periodKey:bucket.periodKey}));
}


export function timeScalePositions(data,left,right){
 if(!data.length)return[];
 const values=data.map(point=>Number.isFinite(point.timeValue)?point.timeValue:Date.parse(point.date+"T00:00:00Z"));
 if(values.some(value=>!Number.isFinite(value)))throw new RangeError("Every chart point must have a valid date or timestamp");
 const first=values.reduce((minimum,value)=>Math.min(minimum,value),Infinity),last=values.reduce((maximum,value)=>Math.max(maximum,value),-Infinity);
 if(first===last)return values.map(()=> (left+right)/2);
 return values.map(value=>left+((value-first)/(last-first))*(right-left));
}
