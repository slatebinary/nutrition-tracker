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
