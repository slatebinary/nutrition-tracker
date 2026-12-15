export const DB_NAME = "nutrition-tracker";
export const DB_VERSION = 4;
export const STORES = ["foods", "entries", "weights", "inventory", "recipes", "fluids", "settings"];

export function numberOrNull(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
export function estimateEnergy({ protein, fat, carbs, fiber=null, carbConvention="eu", alcoholGrams=0 }) {
  const availableCarbs=carbConvention==="us"?(fiber==null?null:carbs==null?null:carbs-fiber):carbs;
  const values=[protein,fat,availableCarbs];
  if(values.some(v=>v===null||v===undefined||!Number.isFinite(v))||(fiber!=null&&(!Number.isFinite(fiber)||fiber<0))||!Number.isFinite(alcoholGrams)||alcoholGrams<0)return null;
  return 4*protein+9*fat+4*availableCarbs+(fiber==null?0:2*fiber)+7*alcoholGrams;
}
export function checkEnergy(food, toleranceKcal = 10) {
  const info=food.beverageInfo,base=Number(food.baseQuantity)||100;
  const alcoholGrams=info&&Number.isFinite(info.volumeMlPerFoodUnit)&&info.volumeMlPerFoodUnit>0&&Number.isFinite(info.alcoholABV)&&info.alcoholABV>0
    ?base*info.volumeMlPerFoodUnit*info.alcoholABV/100*0.789:0;
  const estimate=estimateEnergy({...food,alcoholGrams});
  if(estimate===null)return {status:"insufficient-data",estimate,difference:null};
  if(food.energy==null)return {status:"estimate-only",estimate,difference:null};
  const difference=food.energy-estimate,limit=Math.max(toleranceKcal,Math.abs(food.energy)*0.075);
  return {status:Math.abs(difference)<=limit?"consistent":"review",estimate,difference,limit};
}
export function foodQuantityInBasis(food, amount, unit = food.unit) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Quantity must be greater than zero.");
  const info = food.packageInfo;
  if (!info) {
    if (unit !== food.unit) throw new Error("Unsupported food unit.");
    return amount;
  }
  if (unit === food.unit) return amount;
  if (food.unit !== "g") throw new Error("Packaged weight conversions require grams as the food basis.");
  if (unit === "g") return amount;
  const packageWeight = info.nutritionBasis === "drained" ? info.drainedWeight : info.netWeight;
  if (unit === info.packageName && packageWeight > 0) return amount * packageWeight;
  if (info.nutritionBasis === "drained" && unit === info.portionName && info.portionName) {
    const portionWeight = info.portionWeight || (info.portionsPerPackage > 0 ? info.drainedWeight / info.portionsPerPackage : null);
    if (portionWeight > 0) return amount * portionWeight;
  }
  throw new Error("This quantity unit is not available for the selected nutritional basis.");
}
export function defaultFoodQuantity(food, unit = food.unit) {
  if (unit === food.unit) return food.baseQuantity;
  return unit === "g" || unit === "ml" ? 100 : 1;
}
export function defaultDiaryAmount(unit) {
  return unit === "g" || unit === "ml" ? 100 : 1;
}
export function foodQuantityUnits(food) {
  const info = food.packageInfo;
  if (!info) return [{ value: food.unit, label: food.customUnit || food.unit }];
  const hasBasisWeight = info.nutritionBasis === "drained" ? info.drainedWeight > 0 : info.netWeight > 0;
  if (!hasBasisWeight) return [{ value: food.unit, label: food.customUnit || food.unit }];
  const units = [{ value: "g", label: hasBasisWeight ? (info.nutritionBasis === "drained" ? "g (drained)" : "g (net)") : "g" }];
  if (hasBasisWeight && info.packageName) units.push({ value: info.packageName, label: info.packageName });
  if (hasBasisWeight && info.nutritionBasis === "drained" && info.portionName && (info.portionWeight > 0 || info.portionsPerPackage > 0)) units.push({ value: info.portionName, label: info.portionName });
  return units;
}
export function scaleNutrients(food, amount, options={}) {
  const factor = amount / (food.baseQuantity || 100);
  const availableCarbs=food.carbs==null?null:(food.carbConvention==="us"?(food.fiber==null||food.fiber>food.carbs?null:food.carbs-food.fiber):food.carbs);
  const declaredEnergy=food.energy==null?null:food.energy*factor;
  const estimatedBase=estimateEnergy({...food,alcoholGrams:options.alcoholGramsPerBase??0});
  const estimatedEnergy=estimatedBase==null?null:estimatedBase*factor;
  return {protein:food.protein==null?null:food.protein*factor,fat:food.fat==null?null:food.fat*factor,carbs:availableCarbs==null?null:availableCarbs*factor,fiber:food.fiber==null?null:food.fiber*factor,energy:declaredEnergy??estimatedEnergy,...(declaredEnergy==null&&estimatedEnergy!=null?{energyEstimated:true}:{})};
}
export function sumKnown(items,key) {
  const known=items.map(x=>x[key]).filter(v=>v!==null&&v!==undefined&&Number.isFinite(v));
  return known.length?known.reduce((a,b)=>a+b,0):null;
}
export function dateKey(date=new Date()) {
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date).map(x=>[x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
export function localDateTime(date=new Date()) {
  const instant=new Date(date),local=new Date(instant.getTime()-instant.getTimezoneOffset()*60000); return local.toISOString().slice(0,16);
}
export function localDateTimeSnapshot(value) {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new RangeError("Invalid local date and time.");
  const instant=new Date(value);
  if(!Number.isFinite(instant.getTime())||localDateTime(instant)!==value) throw new RangeError("This local time does not exist because the clocks move forward for daylight saving time.");
  return {timestamp:instant.toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",utcOffsetMinutes:-instant.getTimezoneOffset()};
}
export function normalizeFoodRecord(food) {
  food.fiber??=null;
  food.carbConvention??="eu";
  return food;
}
export function normalizeEntryRecord(entry) {
  entry.nutrients??={};
  entry.nutrients.fiber??=null;
  if(entry.sourceSnapshot){entry.sourceSnapshot.fiber??=null;entry.sourceSnapshot.carbConvention??="eu";}
  return entry;
}
export function nutrientMassExceedsBasis(nutrients={},referenceQuantity,unit="g") {
  if(unit!=="g"||!Number.isFinite(referenceQuantity)||referenceQuantity<=0)return false;
  const convention=nutrients.carbConvention??"eu";
  const keys=convention==="us"?["protein","fat","carbs"]:["protein","fat","carbs","fiber"];
  const known=keys.filter(key=>nutrients[key]!==null&&nutrients[key]!==undefined&&nutrients[key]!=="");
  if(!known.length)return false;
  const total=known.reduce((sum,key)=>sum+Number(nutrients[key]),0);
  // Allow 1% for label rounding, but never accept grossly impossible totals.
  return total>referenceQuantity*1.01;
}
export function validateFood(food) {
  food.carbConvention??="eu";
  if(!["eu","us"].includes(food.carbConvention))throw new Error("Select a valid carbohydrate label convention.");
  if(food.carbConvention==="us"&&food.carbs!=null&&food.fiber!=null&&food.fiber>food.carbs)throw new Error("Fibre cannot exceed total carbohydrate on a US label.");
  if (!food.name?.trim()) throw new Error("Food name is required.");
  if (!["g","ml","piece","serving","custom"].includes(food.unit)) throw new Error("Invalid food unit.");
  if(food.unit==="custom"&&!food.customUnit?.trim())throw new Error("Enter the name of the custom unit.");
  if (!Number.isFinite(food.baseQuantity)||food.baseQuantity<=0) throw new Error("Base quantity must be greater than zero.");
  for(const key of ["protein","fat","carbs","fiber","energy"]) if(food[key]!==null&&food[key]!==undefined&&(!Number.isFinite(food[key])||food[key]<0)) throw new Error("Nutrient values must be non-negative numbers or blank.");
  if(nutrientMassExceedsBasis(food,food.baseQuantity,food.unit))throw new Error("NUTRIENT_MASS_EXCEEDS_BASIS");
  if(food.beverageInfo){const beverage=food.beverageInfo;if(!Number.isFinite(beverage.volumeMlPerFoodUnit)||beverage.volumeMlPerFoodUnit<=0)throw new Error("Beverage volume per Food unit must be greater than zero.");if(beverage.alcoholABV!=null&&(!Number.isFinite(beverage.alcoholABV)||beverage.alcoholABV<0||beverage.alcoholABV>100))throw new Error("Alcohol by volume must be between 0 and 100 percent.");}
  if (food.packageInfo) {
    const p = food.packageInfo;
    const hasNutritionalPackageBasis = p.netWeight != null || p.drainedWeight != null || p.portionsPerPackage != null || p.portionWeight != null;
    if (hasNutritionalPackageBasis && (food.unit !== "g" || !["net","drained"].includes(p.nutritionBasis))) throw new Error("Packaged foods must use grams and a net or drained nutritional basis.");
    for (const key of ["grossWeight","netWeight","drainedWeight","portionWeight"]) if (p[key] != null && (!Number.isFinite(p[key]) || p[key] <= 0)) throw new Error("Package weights must be positive numbers.");
    if (p.grossWeight != null && p.netWeight != null && p.grossWeight < p.netWeight) throw new Error("Gross weight cannot be less than net weight.");
    if (p.drainedWeight != null && p.netWeight != null && p.drainedWeight > p.netWeight) throw new Error("Drained weight cannot exceed net weight.");
    if (hasNutritionalPackageBasis && p.nutritionBasis === "net" && !(p.netWeight > 0)) throw new Error("Enter net weight when nutrition values refer to net contents.");
    if (hasNutritionalPackageBasis && p.nutritionBasis === "drained" && !(p.drainedWeight > 0)) throw new Error("Enter drained weight when nutrition values refer to drained contents.");
    if (p.portionsPerPackage != null && (!Number.isInteger(p.portionsPerPackage) || p.portionsPerPackage <= 0)) throw new Error("Number of portions must be a positive whole number.");
    if (p.portionWeight != null && !(p.portionWeight > 0)) throw new Error("Average portion weight must be positive.");
    if (food.baseQuantity <= 0) throw new Error("Nutritional basis quantity must be positive.");
  }
  return food;
}
export function validateFluidRecord(record) {
  if(!record||typeof record.id!=="string"||!record.id||typeof record.date!=="string"||typeof record.time!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(record.date)||!/^\d{2}:\d{2}$/.test(record.time)) throw new Error("Invalid fluid record date or time.");
  const [year,month,day]=record.date.split("-").map(Number),[hour,minute]=record.time.split(":").map(Number),calendarDate=new Date(Date.UTC(year,month-1,day));
  if(calendarDate.getUTCFullYear()!==year||calendarDate.getUTCMonth()!==month-1||calendarDate.getUTCDate()!==day||hour>23||minute>59) throw new Error("Invalid fluid record date or time.");
  if(!["water","tea","coffee","milk","other"].includes(record.kind)) throw new Error("Invalid beverage category.");
  if(!Number.isFinite(record.amountMl)||record.amountMl<=0||record.amountMl>10000) throw new Error("Fluid volume must be greater than zero and no more than 10,000 ml.");
  if(record.note!=null&&typeof record.note!=="string") throw new Error("Invalid fluid note.");
  return record;
}
export function validateEntry(entry) {
  if(!entry.foodName||!entry.date||!entry.time||!Number.isFinite(entry.amount)||entry.amount<=0) throw new Error("Check the diary date, time and amount.");
  if(!entry.nutrients||!["protein","fat","carbs","fiber","energy"].every(k=>entry.nutrients[k]===null||entry.nutrients[k]===undefined||Number.isFinite(entry.nutrients[k]))) throw new Error("Invalid nutrient snapshot.");
  return entry;
}
export function weightToKg(value,unit="kg") { if(!Number.isFinite(value)||value<=0)return null; return unit==="lb"?value/2.2046226218:value; }
export function weightFromKg(valueKg,unit="kg") { if(!Number.isFinite(valueKg)||valueKg<=0)return null; return unit==="lb"?valueKg*2.2046226218:valueKg; }
export function inventoryBalance(events,foodId) {
  return events.filter(e=>e.foodId===foodId).reduce((sum,e)=>sum+e.delta,0);
}
export function validateRecipe(recipe) {
  if (!recipe.name?.trim()) throw new Error("Recipe name is required.");
  if (!Number.isFinite(recipe.servings) || recipe.servings <= 0) throw new Error("Recipe servings must be greater than zero.");
  if(recipe.beverageVolumeMlPerServing!=null&&(!Number.isFinite(recipe.beverageVolumeMlPerServing)||recipe.beverageVolumeMlPerServing<=0))throw new Error("Finished beverage volume per serving must be greater than zero.");
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) throw new Error("A recipe needs at least one ingredient.");
  for (const ingredient of recipe.ingredients) {
    if(ingredient?.componentType==="direct-beverage"){
      if(!["water","tea","coffee"].includes(ingredient.beverageKind)||!Number.isFinite(ingredient.amount)||ingredient.amount<=0||ingredient.unit!=="ml")throw new Error("Direct beverage ingredients need a valid type and positive millilitre quantity.");
    }else if(!ingredient?.foodId||!Number.isFinite(ingredient.amount)||ingredient.amount<=0)throw new Error("Recipe ingredients need a food and a positive amount.");
  }
  if(recipe.ingredients.some(ingredient=>ingredient.componentType==="direct-beverage")&&recipe.beverageVolumeMlPerServing==null)throw new Error("Enter the finished beverage volume per serving for a Combination containing a plain beverage.");
  return recipe;
}
export function openDatabase() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=(event)=>{
      const db=req.result,tx=req.transaction;
      const create=(name,indexes=[])=>{const s=db.objectStoreNames.contains(name)?tx.objectStore(name):db.createObjectStore(name,{keyPath:"id"});for(const [key,path] of indexes)if(!s.indexNames.contains(key))s.createIndex(key,path,{unique:false});};
      create("foods",[["name","name"]]);create("recipes",[["name","name"]]);create("entries",[["date","date"],["foodId","foodId"]]);create("weights",[["date","date"]]);create("inventory",[["foodId","foodId"],["date","date"]]);create("fluids",[["date","date"]]);create("settings");
      // Preserve prototype v1 records if the early build was already opened.
      if(event.oldVersion===1){
        const foodCursor=tx.objectStore("foods").openCursor();
        foodCursor.onsuccess=()=>{const cur=foodCursor.result;if(!cur)return;const f=cur.value;f.unit??="g";f.baseQuantity??=100;f.customUnit??="";cur.update(f);cur.continue();};
        const entryCursor=tx.objectStore("entries").openCursor();
        entryCursor.onsuccess=()=>{const cur=entryCursor.result;if(!cur)return;const e=cur.value;e.unit??="g";e.customUnit??="";e.baseQuantity??=100;e.nutrients??={};if(!e.sourceSnapshot){const factor=(Number(e.amount)>0?Number(e.amount):100)/100;e.sourceSnapshot={baseQuantity:100,protein:e.nutrients?.protein==null?null:e.nutrients.protein/factor,fat:e.nutrients?.fat==null?null:e.nutrients.fat/factor,carbs:e.nutrients?.carbs==null?null:e.nutrients.carbs/factor,fiber:e.nutrients?.fiber==null?null:e.nutrients.fiber/factor,energy:e.nutrients?.energy==null?null:e.nutrients.energy/factor};e.nutrients.fiber??=null;}cur.update(e);cur.continue();};
      }
      if(event.oldVersion<4){
        const normalize=(name,fn)=>{const cursor=tx.objectStore(name).openCursor();cursor.onsuccess=()=>{const cur=cursor.result;if(!cur)return;const value=cur.value;fn(value);cur.update(value);cur.continue();};};
        normalize("foods",normalizeFoodRecord);
        normalize("entries",normalizeEntryRecord);
      }
    };
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};
    req.onerror=()=>reject(req.error);
  });
}
export function storeRequest(db,name,mode,action,value) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(name,mode),store=tx.objectStore(name);
    let req;
    try{req=action==="all"?store.getAll():action==="delete"?store.delete(value):action==="clear"?store.clear():store.put(value);}
    catch(e){reject(e);return;}
    let result;
    if(req){req.onsuccess=()=>{result=req.result;};req.onerror=()=>reject(req.error);}
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("Database transaction aborted."));
  });
}
export async function readAll(db) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORES,"readonly"),data={};
    for(const name of STORES){const req=tx.objectStore(name).getAll();req.onsuccess=()=>{data[name]=req.result;};req.onerror=()=>reject(req.error);}
    tx.oncomplete=()=>resolve(data);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("Backup read transaction aborted."));
  });
}
export async function checksum(text) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
export async function makeBackup(db) {
  const payload={format:"nutrition-tracker-backup",formatVersion:1,schemaVersion:DB_VERSION,exportedAt:new Date().toISOString(),data:await readAll(db)};
  return JSON.stringify({payload,sha256:await checksum(JSON.stringify(payload))},null,2);
}
export async function restoreBackup(db,raw) {
  const wrapper=JSON.parse(raw);
  if(!wrapper?.payload||typeof wrapper.sha256!=="string")throw new Error("Invalid backup structure.");
  if(await checksum(JSON.stringify(wrapper.payload))!==wrapper.sha256)throw new Error("Backup checksum mismatch.");
  const p=wrapper.payload;
  if(p.format!=="nutrition-tracker-backup"||(p.formatVersion!=null&&p.formatVersion!==1)||![2,3,DB_VERSION].includes(p.schemaVersion))throw new Error("This backup version is not supported.");
  if(p.schemaVersion===2&&!Array.isArray(p.data?.recipes))p.data.recipes=[];
  if(p.schemaVersion<4){p.data.fluids=[];p.data.settings=[];}
  for(const name of STORES)if(!Array.isArray(p.data?.[name]))throw new Error("Backup is missing "+name+".");
  for(const name of STORES){const ids=new Set();for(const item of p.data[name]){if(!item||typeof item.id!=="string"||!item.id||ids.has(item.id))throw new Error("Invalid or duplicate record ID in "+name+".");ids.add(item.id);}}
  for(const f of p.data.foods){normalizeFoodRecord(f);validateFood(f);}
  const foodIds=new Set(p.data.foods.map(f=>f.id));
  for(const recipe of p.data.recipes){validateRecipe(recipe);for(const ingredient of recipe.ingredients)if(!foodIds.has(ingredient.foodId))throw new Error("Recipe refers to a missing food.");}
  for(const e of p.data.entries){normalizeEntryRecord(e);validateEntry(e);if(!foodIds.has(e.foodId))throw new Error("Diary entry refers to a missing food.");}
  for(const fluid of p.data.fluids)validateFluidRecord(fluid);
  for(const setting of p.data.settings)if(setting.id==="hydration"&&setting.dailyTargetMl!=null&&(!Number.isFinite(setting.dailyTargetMl)||setting.dailyTargetMl<100||setting.dailyTargetMl>10000))throw new Error("Invalid fluid target in backup.");
  for(const w of p.data.weights)if(!Number.isFinite(w.value)||w.value<=0||!w.timestamp)throw new Error("Invalid weight record in backup.");
  for(const x of p.data.inventory)if(!Number.isFinite(x.delta)||!x.foodId||!foodIds.has(x.foodId))throw new Error("Invalid inventory record in backup.");
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORES,"readwrite");
    for(const name of STORES){const s=tx.objectStore(name);s.clear();for(const item of p.data[name])s.put(item);}
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("Restore transaction aborted."));
  });
}
