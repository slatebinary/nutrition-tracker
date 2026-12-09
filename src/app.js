import { openDatabase, storeRequest, readAll, makeBackup, restoreBackup, numberOrNull, checkEnergy, scaleNutrients, sumKnown, dateKey } from "./core.js";
import { messages, detectLocale } from "./i18n.js";

const $ = id => document.getElementById(id);
const db = await openDatabase();
let locale = detectLocale();
let foods = [];
let entries = [];
let weights = [];
const t = key => messages[locale][key] ?? key;
const uid = () => crypto.randomUUID();
const fmt = (n, digits = 1) => n == null ? "—" : new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
const localDateTime = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0,16);
};
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function applyLocale() {
  document.documentElement.lang = locale;
  $("locale").value = locale;
  const map = { "tab-diary":"diary", "tab-foods":"foods", "tab-weight":"weight", "tab-data":"data", "diary-heading":"diary", "foods-heading":"foodLibrary", "weight-heading":"weightRecords", "food-label":"food", "amount-label":"amount", "entry-note-label":"note", "food-name-label":"foodName", "protein-label":"protein", "fat-label":"fat", "carbs-label":"carbs", "energy-label":"energy", "food-note-label":"note", "weight-date-label":"dateTime", "weight-value-label":"weightValue", "weight-note-label":"note", "add-entry":"add", "save-food":"save", "save-weight":"save", "export-backup":"backup", "export-csv":"csv", "import-label":"restore", "offline-status":"stored" };
  for (const [id,key] of Object.entries(map)) $(id).textContent = t(key);
}
function setStatus(message) { $("data-status").textContent = message; }
async function refresh() {
  const all = await readAll(db);
  foods = all.foods; entries = all.entries; weights = all.weights;
  renderFoods(); renderFoodOptions(); renderEntries(); renderWeights();
}
function renderFoodOptions() {
  const select = $("entry-food"); const prior = select.value;
  select.replaceChildren();
  for (const food of foods.sort((a,b)=>a.name.localeCompare(b.name, locale))) {
    const option = document.createElement("option"); option.value = food.id; option.textContent = food.name; select.append(option);
  }
  if (foods.some(f=>f.id===prior)) select.value = prior;
}
function renderFoods() {
  const root = $("food-list"); root.replaceChildren();
  for (const food of [...foods].sort((a,b)=>a.name.localeCompare(b.name,locale))) {
    const check = checkEnergy(food);
    const row = document.createElement("article"); row.className="entry";
    const info = document.createElement("div");
    const title = document.createElement("strong"); title.textContent=food.name; info.append(title);
    const p = document.createElement("p");
    p.textContent = [`P ${fmt(food.protein)}`,`F ${fmt(food.fat)}`,`C ${fmt(food.carbs)}`,`kcal ${fmt(food.energy)}`].join(" · ");
    const status = document.createElement("p");
    status.textContent = check.status==="review" ? t("energyReview") : check.status==="consistent" ? t("energyOK") : t("energyUnknown");
    info.append(p,status);
    const del = document.createElement("button"); del.type="button"; del.textContent=t("deleted");
    del.addEventListener("click", async()=>{if(confirm(t("confirmDelete"))){await storeRequest(db,"foods","readwrite","delete",food.id);await refresh();}});
    row.append(info,del); root.append(row);
  }
}
function renderEntries() {
  const selected = $("diary-date").value || dateKey();
  const day = entries.filter(e=>e.date===selected).sort((a,b)=>a.time.localeCompare(b.time));
  const root = $("entries"); root.replaceChildren();
  const totals = ["protein","fat","carbs","energy"].map(key=>[key,sumKnown(day.map(e=>e.nutrients),key)]);
  $("day-totals").replaceChildren();
  for (const [key,value] of totals) {
    if (value == null) continue;
    const metric=document.createElement("div");metric.className="metric";
    const label=document.createElement("span");label.textContent=t(key);
    const strong=document.createElement("strong");strong.textContent=fmt(value)+ (key==="energy"?" kcal":" g");
    metric.append(label,strong);$("day-totals").append(metric);
  }
  if (!day.length) { const p=document.createElement("p");p.textContent=t("empty");root.append(p); }
  for (const entry of day) {
    const row=document.createElement("article");row.className="entry";
    const info=document.createElement("div");const title=document.createElement("strong");title.textContent=`${entry.time} · ${entry.foodName} · ${fmt(entry.amount)} g`;
    const note=document.createElement("p");note.textContent=entry.note||"";
    const nutrient=document.createElement("p");nutrient.textContent=["protein","fat","carbs","energy"].map(k=>`${k}: ${fmt(entry.nutrients[k])}`).join(" · ");
    info.append(title,nutrient,note);
    const del=document.createElement("button");del.textContent=t("deleted");del.addEventListener("click",async()=>{if(confirm(t("confirmDelete"))){await storeRequest(db,"entries","readwrite","delete",entry.id);await refresh();}});
    row.append(info,del);root.append(row);
  }
}
function renderWeights() {
  const root=$("weight-list");root.replaceChildren();
  for(const item of [...weights].sort((a,b)=>b.timestamp.localeCompare(a.timestamp))){
    const row=document.createElement("article");row.className="entry";
    const info=document.createElement("div");const title=document.createElement("strong");title.textContent=`${new Date(item.timestamp).toLocaleString(locale)} · ${fmt(item.value,2)} kg`;
    const note=document.createElement("p");note.textContent=item.note||"";info.append(title,note);
    const del=document.createElement("button");del.textContent=t("deleted");del.addEventListener("click",async()=>{if(confirm(t("confirmDelete"))){await storeRequest(db,"weights","readwrite","delete",item.id);await refresh();}});
    row.append(info,del);root.append(row);
  }
}
document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===button));
  document.querySelectorAll(".panel").forEach(panel=>panel.hidden=panel.id!==button.dataset.tab);
}));
$("locale").addEventListener("change",e=>{locale=e.target.value;localStorage.setItem("nutrition-locale",locale);applyLocale();refresh();});
$("diary-date").value=dateKey();$("diary-date").addEventListener("change",renderEntries);
$("food-form").addEventListener("submit",async e=>{
  e.preventDefault();const name=$("food-name").value.trim();if(!name)return;
  const food={id:uid(),name,protein:numberOrNull($("food-protein").value),fat:numberOrNull($("food-fat").value),carbs:numberOrNull($("food-carbs").value),energy:numberOrNull($("food-energy").value),note:$("food-note").value.trim(),createdAt:new Date().toISOString()};
  await storeRequest(db,"foods","readwrite","put",food);e.target.reset();await refresh();
});
$("entry-form").addEventListener("submit",async e=>{
  e.preventDefault();const food=foods.find(f=>f.id===$("entry-food").value);const amount=Number($("entry-amount").value);if(!food||!Number.isFinite(amount)||amount<=0)return;
  const nutrients=scaleNutrients(food,amount);
  const date=$("diary-date").value||dateKey();
  const entry={id:uid(),foodId:food.id,foodName:food.name,amount,unit:"g",date,time:new Date().toLocaleTimeString(locale,{hour:"2-digit",minute:"2-digit",hour12:false}),note:$("entry-note").value.trim(),nutrients,createdAt:new Date().toISOString()};
  await storeRequest(db,"entries","readwrite","put",entry);$("entry-note").value="";await refresh();
});
$("weight-time").value=localDateTime();
$("weight-form").addEventListener("submit",async e=>{
  e.preventDefault();const value=Number($("weight-value").value);if(!Number.isFinite(value)||value<=0)return;
  const timestamp=new Date($("weight-time").value).toISOString();
  const item={id:uid(),timestamp,date:timestamp.slice(0,10),value,note:$("weight-note").value.trim()};
  await storeRequest(db,"weights","readwrite","put",item);$("weight-note").value="";$("weight-time").value=localDateTime();await refresh();
});
$("export-backup").addEventListener("click",async()=>{download("nutrition-tracker-backup.json",await makeBackup(db),"application/json");setStatus(t("exported"));});
$("import-backup").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{if(!confirm(t("confirmDelete")))return;await restoreBackup(db,await file.text());await refresh();setStatus(t("restored"));}
  catch(error){setStatus(error.message);}finally{e.target.value="";}
});
$("export-csv").addEventListener("click",()=>{
  const header=["date","time","food","amount_g","protein_g","fat_g","carbs_g","energy_kcal","note"];
  const rows=entries.map(e=>[e.date,e.time,e.foodName,e.amount,e.nutrients.protein,e.nutrients.fat,e.nutrients.carbs,e.nutrients.energy,e.note]);
  const csv=[header,...rows].map(row=>row.map(v=>{const s=String(v??"");return /[",\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;}).join(",")).join("\r\n");
  download("nutrition-diary.csv",csv,"text/csv;charset=utf-8");
});
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
applyLocale();
await refresh();
