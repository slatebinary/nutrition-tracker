import {openDatabase,storeRequest,readAll,makeBackup,restoreBackup,numberOrNull,checkEnergy,scaleNutrients,sumKnown,dateKey,localDateTime,validateFood,validateEntry,validateRecipe,inventoryBalance,weightToKg,weightFromKg} from "./core.js";
import {messages,detectLocale} from "./i18n.js";
import {aggregateDaily,summarize} from "./analytics.js";
import {calculateRecipeNutrients} from "./recipes.js";
const $=id=>document.getElementById(id), db=await openDatabase(),APP_VERSION="v0.4.4";
let languagePreference=localStorage.getItem("nutrition-locale")||"system",locale=detectLocale(),weightUnit=localStorage.getItem("nutrition-weight-unit")==="lb"?"lb":"kg",foods=[],entries=[],weights=[],inventory=[],recipes=[],editingEntry=null,editingWeight=null,weightRange="90",weightHistoryLimit="20",analyticsRange="30",weightChartOffset=0,analyticsChartOffsets={},energyGraphUnit=localStorage.getItem("nutrition-energy-graph-unit")==="kJ"?"kJ":"kcal",reminderTimer=null,reminderSnoozeTimer=null;
const t=k=>messages[locale][k]??k, uid=()=>crypto.randomUUID();
const fmt=(n,d=1)=>n==null?t("unknown"):new Intl.NumberFormat(locale,{maximumFractionDigits:d}).format(n);
const displayWeight=kg=>weightFromKg(kg,weightUnit);
const unitName=(u,custom)=>u==="custom"?(custom||t("unit_custom")):t("unit_"+u)||u;
function constrainDecimalInput(input){let value=input.value.replace(/[^0-9.,]/g,"");const separatorIndex=value.search(/[.,]/);if(separatorIndex>=0){const separator=value[separatorIndex];value=value.slice(0,separatorIndex+1)+value.slice(separatorIndex+1).replace(/[.,]/g,"").slice(0,3);}if(value[0]==="."||value[0]===",")value="0"+value;input.value=value;}
const decimalNumber=value=>Number(String(value).replace(",", "."));
function applyTheme(){document.documentElement.dataset.theme=$("theme").value;localStorage.setItem("nutrition-theme",$("theme").value);}
function status(s){$("data-status").textContent=s;}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function applyLocale(){
 document.documentElement.lang=locale;$("locale").value=languagePreference;$("locale").querySelector('option[value="system"]').textContent=t("system");$("app-version").textContent=APP_VERSION;$("app-version-header").textContent=APP_VERSION;
 const map={"subtitle":"subtitle","tab-diary":"diary","tab-foods":"foods","tab-recipes":"recipes","recipes-heading":"recipes","recipe-name-label":"recipeName","recipe-servings-label":"servings","recipe-description-label":"description","recipe-units-hint":"recipeUnitsHint","ingredients-heading":"ingredients","recipe-add-ingredient":"addIngredient","recipe-cancel":"cancel","recipe-submit":"saveRecipe","reminders-heading":"reminders","reminder-enabled-label":"reminderEnabled","reminder-kind-label":"reminderKind","reminder-save":"saveReminder","reminder-snooze":"snooze","reminder-limitation":"reminderLimitation","tab-recipes":"recipes","recipes-heading":"recipes","recipe-name-label":"recipeName","recipe-servings-label":"servings","recipe-description-label":"description","ingredients-heading":"ingredients","recipe-add-ingredient":"addIngredient","recipe-cancel":"cancel","reminders-heading":"reminders","reminder-enabled-label":"reminderEnabled","reminder-kind-label":"reminderKind","reminder-time-label":"time","reminder-save":"saveReminder","reminder-snooze":"snooze","tab-inventory":"inventory","tab-weight":"weight","weight-add":"addWeight","tab-analytics":"analytics","tab-data":"data","tab-settings":"settings","analytics-heading":"analytics","settings-heading":"settings","analytics-range-label":"period","analytics-description":"analyticsDescription","weight-range-label":"chartRange","weight-history-label":"history","diary-heading":"diary","foods-heading":"foods","inventory-heading":"inventory","weight-heading":"weight","data-heading":"data","date-label":"date","food-label":"food","amount-label":"amount","meal-label":"meal","entry-time-label":"time","entry-note-label":"entryNote","deduct-label":"deduct","totals-heading":"totals","food-name-label":"foodName","food-unit-label":"unit","base-qty-label":"baseQty","protein-label":"protein","fat-label":"fat","carbs-label":"carbs","energy-label":"declaredEnergy","food-energy-unit-label":"energyUnit","analytics-energy-unit-label":"energyGraphUnit","food-note-label":"foodNote","unit-hint":"unitHint","inventory-food-label":"food","transaction-label":"transaction","quantity-label":"quantityDelta","inventory-time-label":"time","inventory-note-label":"inventoryNote","weight-time-label":"time","weight-value-label":"weightKg","weight-note-label":"weightNote","weight-unit-label":"weightUnit","theme-label":"theme","custom-unit-label":"customUnit","entry-cancel":"cancel","food-cancel":"cancel","offline-status":"stored","data-description":"dataDescription","privacy-note":"privacyNote","export-backup":"export","export-csv":"csv","export-weight-csv":"csvWeight","export-inventory-csv":"csvInventory","restore-label":"restore","language-label":"language","language-section-heading":"languageSection","appearance-section-heading":"appearanceSection","application-info-heading":"applicationInfo","app-version-label":"appVersion"};
 for(const [id,key] of Object.entries(map))$(id).textContent=t(key);$("weight-value-label").textContent=weightUnit==="lb"?t("weightLb"):t("weightKg");$("theme").value=localStorage.getItem("nutrition-theme")||"system";$("theme").querySelectorAll("option").forEach(o=>o.textContent=t(o.value));$("weight-unit").value=weightUnit;
 $("entry-submit").textContent=editingEntry?t("update"):t("add");
 $("food-submit").textContent=t("foodSave");$("recipe-submit").textContent=$("recipe-id").value?t("update"):t("saveRecipe");$("weight-submit").textContent=t("saveWeight");$("inventory-submit").textContent=t("saveTransaction");
 for(const [id,key] of [["inventory-kind","transaction"],["entry-meal","meal"],["reminder-kind","reminderKind"]]){const el=$(id);for(const option of el.options){const k=option.value;option.textContent=t(k)||t(key);}}
 for(const id of ["food-unit"]){const el=$(id);for(const option of el.options)option.textContent=unitName(option.value);}
 for(const [id,keys] of [["weight-range",{"30":"range30","90":"range90","180":"range180","365":"range365","all":"rangeAll"}],["analytics-range",{"7":"range7","30":"range30","90":"range90","365":"range365","all":"rangeAll"}],["weight-history-limit",{"10":"last10","20":"last20","50":"last50","all":"allRecords"}]]){const el=$(id);for(const option of el.options)option.textContent=t(keys[option.value]||option.value);}
}
async function refresh(){const d=await readAll(db);foods=d.foods;entries=d.entries;weights=d.weights;inventory=d.inventory;recipes=d.recipes??[];renderFoodOptions();renderFoods();renderRecipes();renderEntries();renderInventory();renderWeights();renderAnalytics();}
function fillFoodSelect(id){const el=$(id),prior=el.value;el.replaceChildren();const blank=document.createElement("option");blank.value="";blank.textContent=t("selectFood");el.append(blank);for(const f of [...foods].sort((a,b)=>a.name.localeCompare(b.name,locale))){const o=document.createElement("option");o.value=f.id;o.textContent=f.name+" ("+unitName(f.unit,f.customUnit)+")";el.append(o);}if(foods.some(f=>f.id===prior))el.value=prior;}
function renderFoodOptions(){fillFoodSelect("entry-food");fillFoodSelect("inventory-food");}
function actionButton(label,fn,secondary=true){const b=document.createElement("button");b.type="button";b.textContent=label;if(secondary)b.className="secondary";b.addEventListener("click",fn);return b;}
function renderFoods(){
 const root=$("food-list");root.replaceChildren();
 if(!foods.length){root.textContent=t("foodEmpty");return;}
 for(const f of [...foods].sort((a,b)=>a.name.localeCompare(b.name,locale))){
  const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),name=document.createElement("strong");name.textContent=f.name;const vals=document.createElement("p");vals.textContent=[`P ${fmt(f.protein)}`,`F ${fmt(f.fat)}`,`C ${fmt(f.carbs)}`,`${fmt(f.energy==null?null:(f.energyUnit==="kJ"?f.energy*4.184:f.energy))} ${f.energyUnit||"kcal"}`].join(" · ")+` / ${fmt(f.baseQuantity)} ${unitName(f.unit,f.customUnit)}`;
  const c=checkEnergy(f),check=document.createElement("p");check.textContent=t(c.status==="review"?"energyReview":c.status==="consistent"?"energyOK":"energyUnknown");const note=document.createElement("p");note.textContent=f.note??"";info.append(name,vals,check,note);
  const buttons=document.createElement("div");buttons.className="entry-actions";buttons.append(actionButton(t("edit"),()=>editFood(f.id)),actionButton(t("delete"),async()=>{if(!confirm(t("confirm")))return;if(entries.some(e=>e.foodId===f.id)||inventory.some(x=>x.foodId===f.id)||recipes.some(r=>r.ingredients.some(i=>i.foodId===f.id))){alert(t("foodInUse"));return;}await storeRequest(db,"foods","readwrite","delete",f.id);await refresh();}));row.append(info,buttons);root.append(row);
 }
}
function editFood(id){const f=foods.find(x=>x.id===id);if(!f)return;$("food-id").value=f.id;$("food-name").value=f.name;$("food-unit").value=f.unit;$("food-custom-unit").value=f.customUnit??"";$("custom-unit-wrap").hidden=f.unit!=="custom";$("food-base").value=f.baseQuantity;$("food-protein").value=f.protein??"";$("food-fat").value=f.fat??"";$("food-carbs").value=f.carbs??"";$("food-energy").value=f.energy==null?"":(f.energyUnit==="kJ"?f.energy*4.184:f.energy);$("food-energy-unit").value=f.energyUnit==="kJ"?"kJ":"kcal";$("food-note").value=f.note??"";$("food-cancel").hidden=false;$("food-name").focus();}
function resetFood(){$("food-form").reset();$("food-id").value="";$("food-base").value="100";$("food-energy-unit").value="kcal";$("custom-unit-wrap").hidden=true;$("food-cancel").hidden=true;}
function addRecipeIngredientRow(ingredient={}){
 const row=document.createElement("div");row.className="recipe-ingredient-row";
 const select=document.createElement("select");select.setAttribute("aria-label",t("food"));select.required=true;
 const blank=document.createElement("option");blank.value="";blank.textContent=t("selectFood");select.append(blank);
 for(const food of [...foods].sort((a,b)=>a.name.localeCompare(b.name,locale))){const option=document.createElement("option");option.value=food.id;option.textContent=food.name+" ("+unitName(food.unit,food.customUnit)+")";select.append(option);}
 select.value=ingredient.foodId??"";
 const amount=document.createElement("input");amount.type="text";amount.inputMode="decimal";amount.pattern="(?:[0-9]+(?:[.,][0-9]{0,3})?|[.,][0-9]{1,3})";amount.maxLength=12;amount.value=ingredient.amount??"100";amount.required=true;amount.setAttribute("aria-label",t("amount"));amount.addEventListener("input",()=>constrainDecimalInput(amount));
 const remove=actionButton(t("remove"),()=>row.remove());remove.setAttribute("aria-label",t("removeIngredient"));
 row.append(select,amount,remove);$("recipe-ingredients").append(row);
}
function recipeNutrients(recipe){return calculateRecipeNutrients(recipe,foods);}
function renderRecipes(){
 const root=$("recipe-list");root.replaceChildren();if(!recipes.length){root.textContent=t("recipeEmpty");return;}
 for(const recipe of [...recipes].sort((a,b)=>a.name.localeCompare(b.name,locale))){
  const nutrients=recipeNutrients(recipe),row=document.createElement("article");row.className="entry";
  const info=document.createElement("div"),title=document.createElement("strong");title.textContent=recipe.name;
  const summary=document.createElement("p");summary.textContent=t("perServing")+": "+["protein","fat","carbs","energy"].map(k=>t(k)+" "+fmt(nutrients[k])+(k==="energy"?" kcal":" g")).join(" · ");
  const ingredients=document.createElement("p");ingredients.textContent=recipe.ingredients.map(i=>{const f=foods.find(x=>x.id===i.foodId);return(f?.name??t("unknown"))+" × "+fmt(i.amount,3)+" "+(f?unitName(f.unit,f.customUnit):"");}).join(" · ");
  const description=document.createElement("p");description.textContent=recipe.description||"";
  info.append(title,summary,ingredients,description);
  const buttons=document.createElement("div");buttons.className="entry-actions";
  buttons.append(actionButton(t("logServing"),()=>logRecipe(recipe.id)),actionButton(t("edit"),()=>editRecipe(recipe.id)),actionButton(t("delete"),async()=>{if(!confirm(t("confirm")))return;await storeRequest(db,"recipes","readwrite","delete",recipe.id);const syntheticId="recipe-"+recipe.id;if(!entries.some(e=>e.foodId===syntheticId)&&!recipes.some(other=>other.id!==recipe.id&&other.ingredients.some(i=>i.foodId===syntheticId)))await storeRequest(db,"foods","readwrite","delete",syntheticId);await refresh();}));
  row.append(info,buttons);root.append(row);
 }
}
function editRecipe(id){
 const recipe=recipes.find(r=>r.id===id);if(!recipe)return;
 $("recipe-id").value=recipe.id;$("recipe-name").value=recipe.name;$("recipe-servings").value=recipe.servings;$("recipe-description").value=recipe.description??"";
 $("recipe-ingredients").replaceChildren();for(const ingredient of recipe.ingredients)addRecipeIngredientRow(ingredient);
 $("recipe-submit").textContent=t("update");$("recipe-cancel").hidden=false;$("recipe-name").focus();
}
function resetRecipe(){
 $("recipe-form").reset();$("recipe-id").value="";$("recipe-servings").value="1";$("recipe-ingredients").replaceChildren();addRecipeIngredientRow();$("recipe-submit").textContent=t("saveRecipe");$("recipe-cancel").hidden=true;
}
async function logRecipe(id){
 const recipe=recipes.find(r=>r.id===id);if(!recipe)return;
 const nutrients=recipeNutrients(recipe),foodId="recipe-"+recipe.id,old=foods.find(f=>f.id===foodId),now=new Date(),date=dateKey(now),time=localDateTime(now).slice(11,16);
 const food=validateFood({id:foodId,name:recipe.name,unit:"serving",customUnit:"",baseQuantity:1,...nutrients,note:t("generatedRecipeFood"),sourceType:"recipe",recipeId:recipe.id,createdAt:old?.createdAt??now.toISOString(),updatedAt:now.toISOString()});
 await storeRequest(db,"foods","readwrite","put",food);
 const entry=validateEntry({id:uid(),foodId,foodName:recipe.name,amount:1,unit:"serving",customUnit:"",baseQuantity:1,sourceSnapshot:{baseQuantity:1,...nutrients},date,time,meal:"other",note:t("recipeDiaryNote"),nutrients,createdAt:now.toISOString(),updatedAt:now.toISOString()});
 await storeRequest(db,"entries","readwrite","put",entry);await refresh();
 document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab==="diary"));document.querySelectorAll(".panel").forEach(p=>p.hidden=p.id!=="diary");$("diary-date").value=date;renderEntries();status(t("recipeLogged"));
}
function renderEntries(){
 const date=$("diary-date").value||dateKey(),day=entries.filter(e=>e.date===date).sort((a,b)=>a.time.localeCompare(b.time)),root=$("entries");root.replaceChildren();$("day-totals").replaceChildren();
 for(const key of ["protein","fat","carbs","energy"]){const value=sumKnown(day.map(e=>e.nutrients),key);if(value===null)continue;const box=document.createElement("div");box.className="metric";const label=document.createElement("span");label.textContent=t(key);const strong=document.createElement("strong");strong.textContent=fmt(value)+(key==="energy"?" kcal":" g");box.append(label,strong);$("day-totals").append(box);}
 if(!day.length){root.textContent=t("entryEmpty");return;}
 for(const e of day){const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=`${e.time} · ${t(e.meal)} · ${e.foodName} · ${fmt(e.amount,3)} ${unitName(e.unit,e.customUnit)}`;const nutrients=document.createElement("p");nutrients.textContent=["protein","fat","carbs","energy"].map(k=>t(k)+": "+fmt(e.nutrients[k])+(k==="energy"?" kcal":" g")).join(" · ");const note=document.createElement("p");note.textContent=e.note||"";info.append(title,nutrients,note);
 const buttons=document.createElement("div");buttons.className="entry-actions";buttons.append(actionButton(t("edit"),()=>editEntry(e.id)),actionButton(t("delete"),async()=>{if(!confirm(t("confirm")))return;await reverseConsumption(e.id);await storeRequest(db,"entries","readwrite","delete",e.id);await refresh();}));row.append(info,buttons);root.append(row);}
}
function editEntry(id){const e=entries.find(x=>x.id===id);if(!e)return;editingEntry=e;$("entry-id").value=e.id;$("entry-food").value=e.foodId;$("entry-amount").value=e.amount;$("entry-meal").value=e.meal;$("entry-time").value=e.date+"T"+e.time;$("entry-note").value=e.note??"";$("deduct-inventory").checked=false;$("deduct-inventory").disabled=true;$("entry-submit").textContent=t("update");$("entry-cancel").hidden=false;}
function resetEntry(){editingEntry=null;$("entry-form").reset();$("entry-id").value="";$("entry-amount").value="1";$("entry-meal").value="lunch";$("entry-time").value=$("diary-date").value+"T"+localDateTime().slice(11,16);$("deduct-inventory").disabled=false;$("entry-cancel").hidden=true;$("entry-submit").textContent=t("add");}
async function reverseConsumption(entryId){const linked=inventory.filter(x=>x.entryId===entryId);const net=linked.reduce((sum,x)=>sum+x.delta,0);if(Math.abs(net)>1e-9){const original=linked.find(x=>x.kind==="consumption");if(original)await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId:original.foodId,foodName:original.foodName,unit:original.unit,customUnit:original.customUnit,entryId,delta:-net,kind:"reversal",date:dateKey(),time:localDateTime().slice(11),note:"Reversal of diary-linked stock deduction",createdAt:new Date().toISOString()});}}
function renderInventory(){
 const root=$("inventory-list");root.replaceChildren();if(!foods.length){root.textContent=t("inventoryEmpty");return;}
 for(const f of foods){const events=inventory.filter(x=>x.foodId===f.id),balance=inventoryBalance(inventory,f.id);const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),name=document.createElement("strong");name.textContent=f.name;const p=document.createElement("p");p.textContent=t("inventoryBalance")+": "+fmt(balance,3)+" "+unitName(f.unit,f.customUnit);const detail=document.createElement("p");detail.textContent=events.length+" "+t("transactions");info.append(name,p,detail);row.append(info);root.append(row);}
 const heading=document.createElement("h3");heading.textContent=t("transactionHistory");root.append(heading);
 for(const x of [...inventory].sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))){const f=foods.find(y=>y.id===x.foodId);const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=(x.foodName??f?.name??"Deleted food")+" · "+x.date+" "+x.time;const detail=document.createElement("p");detail.textContent=t(x.kind==="consumption"?"consumption":x.kind==="reversal"?"reversal":x.kind)+" · "+fmt(x.delta,3)+" "+(x.unit?unitName(x.unit,x.customUnit):f?unitName(f.unit,f.customUnit):"");const note=document.createElement("p");note.textContent=x.note||"";info.append(title,detail,note);row.append(info);root.append(row);}
}
function cutoffDate(days){if(days==="all")return null;const d=new Date();d.setDate(d.getDate()-Number(days));return dateKey(d);}
function renderWeights(){
 const root=$("weight-list");root.replaceChildren();renderWeightChart();$("weight-summary").replaceChildren();
 const cutoff=cutoffDate(weightRange),all=[...weights].sort((a,b)=>a.timestamp.localeCompare(b.timestamp)),data=all.filter(w=>!cutoff||w.timestamp.slice(0,10)>=cutoff),stats=summarize(data.map(w=>displayWeight(w.value)));
 if(stats.count){for(const [key,value] of [["latest",displayWeight(data.at(-1).value)],["change",displayWeight(data.at(-1).value)-displayWeight(data[0].value)],["average",stats.average],["lowest",stats.min],["highest",stats.max]]){const box=document.createElement("div");box.className="metric";const label=document.createElement("span");label.textContent=t(key);const strong=document.createElement("strong");strong.textContent=(key==="change"&&value>0?"+":"")+fmt(value,2)+" "+weightUnit;box.append(label,strong);$("weight-summary").append(box);}const count=document.createElement("div");count.className="metric";count.textContent=t("measurements")+": "+stats.count;$("weight-summary").append(count);}
 if(!all.length){root.textContent=t("weightEmpty");return;}
 const visible=weightHistoryLimit==="all"?all.slice().reverse():all.slice(-Number(weightHistoryLimit)).reverse();
 for(const w of visible){const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=new Date(w.timestamp).toLocaleString(locale)+" · "+fmt(displayWeight(w.value),2)+" "+weightUnit;const note=document.createElement("p");note.textContent=w.note||"";info.append(title,note);const buttons=document.createElement("div");buttons.className="entry-actions";buttons.append(actionButton(t("edit"),()=>editWeight(w.id)),actionButton(t("delete"),async()=>{if(confirm(t("confirm"))){await storeRequest(db,"weights","readwrite","delete",w.id);if(editingWeight?.id===w.id)resetWeight(true);await refresh();}}));row.append(info,buttons);root.append(row);}
}
function renderLineChart(host,data,label,unit){
 host.replaceChildren();if(!data.length){host.textContent=t("noAnalyticsData");return;}
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 640 250");svg.setAttribute("role","img");svg.setAttribute("aria-label",label);svg.setAttribute("class","weight-chart");const chartTitle=document.createElementNS(ns,"title");chartTitle.textContent=label+" — "+data[0].date+" to "+data.at(-1).date;svg.append(chartTitle);
 const vals=data.map(x=>x.value),lo=Math.min(...vals),hi=Math.max(...vals),range=hi-lo||Math.max(Math.abs(hi)*.02,1),left=42,right=606,top=24,bottom=182;
 const pts=data.map((x,i)=>({x:data.length===1?(left+right)/2:left+i*(right-left)/(data.length-1),y:bottom-((x.value-lo)/range)*(bottom-top)}));
 const axis=document.createElementNS(ns,"path");axis.setAttribute("d",`M${left} ${top} V${bottom} H${right}`);axis.setAttribute("fill","none");axis.setAttribute("stroke","currentColor");axis.setAttribute("opacity",".35");svg.append(axis);
 if(pts.length>1){const line=document.createElementNS(ns,"polyline");line.setAttribute("points",pts.map(p=>p.x+","+p.y).join(" "));line.setAttribute("fill","none");line.setAttribute("stroke","currentColor");line.setAttribute("stroke-width","2.5");line.setAttribute("stroke-linejoin","round");svg.append(line);}
 pts.forEach((p,i)=>{const dot=document.createElementNS(ns,"circle");dot.setAttribute("cx",p.x);dot.setAttribute("cy",p.y);dot.setAttribute("r","4");dot.setAttribute("fill","currentColor");const title=document.createElementNS(ns,"title");title.textContent=data[i].date+": "+fmt(data[i].value,2)+" "+unit;dot.append(title);svg.append(dot);});
 const min=document.createElementNS(ns,"text");min.setAttribute("x",left);min.setAttribute("y",bottom+22);min.setAttribute("font-size","12");min.textContent=fmt(lo,2)+" "+unit;svg.append(min);
 const max=document.createElementNS(ns,"text");max.setAttribute("x",right);max.setAttribute("y",top-7);max.setAttribute("text-anchor","end");max.setAttribute("font-size","12");max.textContent=fmt(hi,2)+" "+unit;svg.append(max);const first=document.createElementNS(ns,"text");first.setAttribute("x",left);first.setAttribute("y","238");first.setAttribute("font-size","11");first.textContent=new Date(data[0].date+"T12:00:00").toLocaleDateString(locale,{month:"short",day:"numeric"});svg.append(first);const last=document.createElementNS(ns,"text");last.setAttribute("x",right);last.setAttribute("y","238");last.setAttribute("text-anchor","end");last.setAttribute("font-size","11");last.textContent=new Date(data.at(-1).date+"T12:00:00").toLocaleDateString(locale,{month:"short",day:"numeric"});svg.append(last);host.append(svg);
}
function renderPagedChart(host,data,label,unit,offset,onPageChange){
 host.replaceChildren();
 if(!data.length){const chart=document.createElement("div");chart.className="chart-wrap";renderLineChart(chart,data,label,unit);host.append(chart);return;}
 const pageSize=14,totalPages=Math.max(1,Math.ceil(data.length/pageSize)),page=Math.min(Math.max(0,offset),totalPages-1),start=Math.max(0,data.length-(page+1)*pageSize),end=data.length-page*pageSize,visible=data.slice(start,end);
 const controls=document.createElement("div");controls.className="chart-pagination";
 const newer=document.createElement("button");newer.type="button";newer.className="secondary";newer.textContent=t("newer");newer.disabled=page===0;newer.addEventListener("click",()=>onPageChange(Math.max(0,page-1)));
 const older=document.createElement("button");older.type="button";older.className="secondary";older.textContent=t("older");older.disabled=end===0;older.addEventListener("click",()=>onPageChange(Math.min(totalPages-1,page+1)));
 const position=document.createElement("span");position.className="hint";position.textContent=data.length?(start+1)+"–"+end+" / "+data.length:"";
 controls.append(newer,position,older);host.append(controls);
 const chart=document.createElement("div");chart.className="chart-wrap";renderLineChart(chart,visible,label,unit);host.append(chart);
}
function renderWeightChart(){
 const host=$("weight-chart");if(!host)return;const cutoff=cutoffDate(weightRange),data=[...weights].sort((a,b)=>a.timestamp.localeCompare(b.timestamp)).filter(w=>!cutoff||w.timestamp.slice(0,10)>=cutoff).map(w=>({date:w.timestamp.slice(0,10),value:displayWeight(w.value)}));
 renderPagedChart(host,data,t("weightTrend"),weightUnit,weightChartOffset,next=>{weightChartOffset=next;renderWeightChart();});
}
function renderAnalytics(){
 const root=$("analytics-charts");if(!root)return;root.replaceChildren();const cutoff=cutoffDate(analyticsRange),daily=aggregateDaily(entries).filter(d=>!cutoff||d.date>=cutoff);
 const energyUnit=energyGraphUnit,energyFactor=energyUnit==="kJ"?4.184:1;const specs=[["protein",t("protein"),"g"],["fat",t("fat"),"g"],["carbs",t("carbs"),"g"],["energy",t("energy"),energyUnit]];
 $("analytics-summary").replaceChildren();
 for(const [key,label,unit] of specs){const values=daily.filter(d=>d[key]!==null).map(d=>d[key]*(key==="energy"?energyFactor:1)),stats=summarize(values),card=document.createElement("article");card.className="analytics-card";const heading=document.createElement("h3");heading.textContent=label;const summary=document.createElement("p");summary.className="hint";summary.textContent=stats.count?[t("average")+": "+fmt(stats.average,1)+" "+unit,t("median")+": "+fmt(stats.median,1)+" "+unit,t("lowest")+": "+fmt(stats.min,1)+" "+unit,t("highest")+": "+fmt(stats.max,1)+" "+unit,t("daysRecorded")+": "+stats.count].join(" · "):t("noAnalyticsData");card.append(heading,summary);const chart=document.createElement("div");chart.className="chart-paged";renderPagedChart(chart,daily.filter(d=>d[key]!==null).map(d=>({date:d.date,value:d[key]*(key==="energy"?energyFactor:1)})),label,unit,analyticsChartOffsets[key]??0,next=>{analyticsChartOffsets[key]=next;renderAnalytics();});card.append(chart);root.append(card);}
 const count=document.createElement("div");count.className="metric";count.textContent=t("daysWithDiary")+": "+daily.length;$("analytics-summary").append(count);
}
function editWeight(id){const w=weights.find(x=>x.id===id);if(!w)return;$("weight-form").hidden=false;$("weight-add").hidden=true;editingWeight=w;$("weight-id").value=w.id;$("weight-time").value=localDateTime(new Date(w.timestamp));$("weight-value").value=displayWeight(w.value);$("weight-unit").value=weightUnit;$("weight-note").value=w.note??"";$("weight-submit").textContent=t("update");$("weight-cancel").hidden=false;$("weight-form").scrollIntoView({behavior:"smooth",block:"start"});$("weight-value").focus({preventScroll:true});}
function resetWeight(closeForm=false){$("weight-form").reset();$("weight-id").value="";editingWeight=null;$("weight-form").hidden=closeForm;$("weight-add").hidden=!closeForm;$("weight-unit").value=weightUnit;$("weight-time").value=localDateTime();$("weight-submit").textContent=t("saveWeight");$("weight-cancel").hidden=true;}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".panel").forEach(p=>p.hidden=p.id!==b.dataset.tab);}));
$("locale").addEventListener("change",async e=>{languagePreference=e.target.value;localStorage.setItem("nutrition-locale",languagePreference);locale=detectLocale();applyLocale();loadReminder();await refresh();});
window.addEventListener("languagechange",async()=>{if(languagePreference!=="system")return;locale=detectLocale();applyLocale();loadReminder();await refresh();});
$("diary-date").value=dateKey();$("diary-date").addEventListener("change",()=>{const current=$("entry-time").value||localDateTime();$("entry-time").value=$("diary-date").value+"T"+current.slice(11,16);renderEntries();});
$("food-unit").addEventListener("change",()=>{$("food-base").value=["g","ml"].includes($("food-unit").value)?"100":"1";$("custom-unit-wrap").hidden=$("food-unit").value!=="custom";});
$("food-form").addEventListener("submit",async e=>{e.preventDefault();try{const id=$("food-id").value||uid(),old=foods.find(x=>x.id===id),energyInput=numberOrNull($("food-energy").value),enteredEnergyUnit=$("food-energy-unit").value;const food=validateFood({id,name:$("food-name").value.trim(),unit:$("food-unit").value,customUnit:$("food-custom-unit").value.trim(),baseQuantity:Number($("food-base").value),protein:numberOrNull($("food-protein").value),fat:numberOrNull($("food-fat").value),carbs:numberOrNull($("food-carbs").value),energy:energyInput===null?null:(enteredEnergyUnit==="kJ"?energyInput/4.184:energyInput),energyUnit:enteredEnergyUnit,note:$("food-note").value.trim(),createdAt:old?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});if(old&&(inventory.some(x=>x.foodId===id)||recipes.some(r=>r.ingredients.some(i=>i.foodId===id)))&&(old.unit!==food.unit||old.customUnit!==food.customUnit))throw new Error(t("unitLocked"));await storeRequest(db,"foods","readwrite","put",food);resetFood();await refresh();status(t("saved"));}catch(err){alert(err.message);}});
$("food-cancel").addEventListener("click",resetFood);

$("recipe-add-ingredient").addEventListener("click",()=>addRecipeIngredientRow());
$("recipe-cancel").addEventListener("click",resetRecipe);
$("recipe-form").addEventListener("submit",async e=>{
 e.preventDefault();
 try{
  const rows=[...$("recipe-ingredients").querySelectorAll(".recipe-ingredient-row")];
  const ingredients=rows.map(row=>({foodId:row.querySelector("select").value,amount:decimalNumber(row.querySelector("input").value)}));
  const id=$("recipe-id").value||uid(),old=recipes.find(r=>r.id===id);
  const recipe=validateRecipe({id,name:$("recipe-name").value.trim(),description:$("recipe-description").value.trim(),servings:Number($("recipe-servings").value),ingredients,createdAt:old?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});
  for(const item of ingredients)if(!foods.some(food=>food.id===item.foodId))throw new Error(t("recipeInvalidIngredient"));
  await storeRequest(db,"recipes","readwrite","put",recipe);resetRecipe();await refresh();status(t("saved"));
 }catch(error){alert(error.message);}
});
$("entry-form").addEventListener("submit",async e=>{e.preventDefault();try{const food=foods.find(x=>x.id===$("entry-food").value);if(!food)throw new Error(t("selectFood"));const amount=decimalNumber($("entry-amount").value),dt=$("entry-time").value;if(!Number.isFinite(amount)||amount<=0||!dt)throw new Error(t("invalidEntry"));const date=dt.slice(0,10),time=dt.slice(11,16),sameFood=editingEntry&&editingEntry.foodId===food.id,source=sameFood?editingEntry.sourceSnapshot:{protein:food.protein,fat:food.fat,carbs:food.carbs,energy:food.energy,baseQuantity:food.baseQuantity};const nutrients=scaleNutrients(source,amount);const entry=validateEntry({id:editingEntry?.id??uid(),foodId:food.id,foodName:food.name,amount,unit:sameFood?editingEntry.unit:food.unit,customUnit:sameFood?editingEntry.customUnit:food.customUnit,baseQuantity:source.baseQuantity,sourceSnapshot:source,date,time,meal:$("entry-meal").value,note:$("entry-note").value.trim(),nutrients,createdAt:editingEntry?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});const hadDeduction=editingEntry&&inventory.filter(x=>x.entryId===editingEntry.id).reduce((sum,x)=>sum+x.delta,0)<-1e-9;if(editingEntry)await reverseConsumption(editingEntry.id);await storeRequest(db,"entries","readwrite","put",entry);if((!editingEntry&&$("deduct-inventory").checked)||hadDeduction)await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId:food.id,foodName:food.name,unit:food.unit,customUnit:food.customUnit,entryId:entry.id,delta:-amount,kind:"consumption",date,time,note:"Diary-linked consumption",createdAt:new Date().toISOString()});resetEntry();await refresh();status(t("saved"));}catch(err){alert(err.message);}});
$("entry-amount").addEventListener("input",()=>constrainDecimalInput($("entry-amount")));
$("entry-cancel").addEventListener("click",resetEntry);
$("inventory-time").value=localDateTime();
$("inventory-form").addEventListener("submit",async e=>{e.preventDefault();const foodId=$("inventory-food").value,kind=$("inventory-kind").value,qty=Number($("inventory-delta").value),dt=$("inventory-time").value;if(!foodId||!Number.isFinite(qty)||qty===0||!dt||((kind==="purchase"||kind==="waste")&&qty<0)){alert(t("invalidInventory"));return;}const delta=kind==="waste"?-Math.abs(qty):qty;const selectedFood=foods.find(f=>f.id===foodId);await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId,foodName:selectedFood.name,unit:selectedFood.unit,customUnit:selectedFood.customUnit,delta,kind,date:dt.slice(0,10),time:dt.slice(11,16),note:$("inventory-note").value.trim(),createdAt:new Date().toISOString()});$("inventory-note").value="";$("inventory-delta").value="";await refresh();status(t("saved"));});
$("weight-time").value=localDateTime();
$("weight-cancel").addEventListener("click",()=>resetWeight(true));
$("weight-add").addEventListener("click",()=>{resetWeight(false);$("weight-form").hidden=false;$("weight-add").hidden=true;$("weight-form").scrollIntoView({behavior:"smooth",block:"start"});$("weight-value").focus({preventScroll:true});});
$("weight-range").addEventListener("change",e=>{weightChartOffset=0;weightRange=e.target.value;localStorage.setItem("nutrition-weight-range",weightRange);renderWeights();});
$("weight-history-limit").addEventListener("change",e=>{weightHistoryLimit=e.target.value;localStorage.setItem("nutrition-weight-history-limit",weightHistoryLimit);renderWeights();});
$("analytics-range").addEventListener("change",e=>{analyticsChartOffsets={};analyticsRange=e.target.value;localStorage.setItem("nutrition-analytics-range",analyticsRange);renderAnalytics();});
$("analytics-energy-unit").value=energyGraphUnit;$("analytics-energy-unit").addEventListener("change",e=>{energyGraphUnit=e.target.value;localStorage.setItem("nutrition-energy-graph-unit",energyGraphUnit);analyticsChartOffsets.energy=0;renderAnalytics();});
$("weight-form").addEventListener("submit",async e=>{e.preventDefault();const entered=Number($("weight-value").value),dt=$("weight-time").value;if(!Number.isFinite(entered)||entered<=0||!dt){alert(t("invalidWeight"));return;}const wasEditing=Boolean(editingWeight);const value=weightToKg(entered,weightUnit);const timestamp=new Date(dt).toISOString(),id=$("weight-id").value||uid();await storeRequest(db,"weights","readwrite","put",{id,timestamp,date:dt.slice(0,10),value,note:$("weight-note").value.trim(),createdAt:editingWeight?.createdAt??new Date().toISOString()});resetWeight(wasEditing);await refresh();status(t("saved"));});
$("export-backup").addEventListener("click",async()=>download("nutrition-tracker-backup.json",await makeBackup(db),"application/json"));
$("import-backup").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{if(!confirm(t("restoreWarning")))return;await restoreBackup(db,await file.text());await refresh();status(t("restored"));}catch(err){status(t("badBackup")+err.message);}finally{e.target.value="";}});
const csvCell=value=>{let s=String(value??"");if(typeof value==="string"&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return/[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
const exportCSV=(filename,columns,rows)=>{const csv=[columns,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");download(filename,"\uFEFF"+csv,"text/csv;charset=utf-8");status(t("csvDone"));};
$("export-csv").addEventListener("click",()=>exportCSV("nutrition-diary.csv",["date","time","meal","food","amount","unit","protein_g","fat_g","carbohydrate_g","energy_kcal","note"],entries.map(e=>[e.date,e.time,e.meal,e.foodName,e.amount,e.unit,e.nutrients.protein,e.nutrients.fat,e.nutrients.carbs,e.nutrients.energy,e.note])));
$("export-weight-csv").addEventListener("click",()=>exportCSV("nutrition-weight.csv",["timestamp","weight_kg","display_weight","display_unit","note"],weights.map(w=>[w.timestamp,w.value,displayWeight(w.value),weightUnit,w.note])));
$("export-inventory-csv").addEventListener("click",()=>exportCSV("nutrition-inventory.csv",["date","time","food","transaction","quantity_delta","unit","note"],inventory.map(x=>{const f=foods.find(y=>y.id===x.foodId);return[x.date,x.time,x.foodName??f?.name??"",x.kind,x.delta,x.unit?unitName(x.unit,x.customUnit):f?unitName(f.unit,f.customUnit):"",x.note];})));
function reminderMessage(){
 const kind=$("reminder-kind").value;return{title:t("reminderTitle"),body:kind==="weight"?t("reminderWeightBody"):t("reminderDiaryBody")};
}
function showReminder(){
 if(typeof Notification==="undefined"||Notification.permission!=="granted")return;
 const {title,body}=reminderMessage();
 if("serviceWorker"in navigator){navigator.serviceWorker.getRegistration().then(reg=>{if(reg?.showNotification)return reg.showNotification(title,{body,tag:"nutrition-daily-reminder",renotify:true});new Notification(title,{body});}).catch(()=>{new Notification(title,{body});});}
 else new Notification(title,{body});
}
function scheduleReminder(){
 if(reminderTimer)clearTimeout(reminderTimer);if(reminderSnoozeTimer){clearTimeout(reminderSnoozeTimer);reminderSnoozeTimer=null;}if(!localStorage.getItem("nutrition-reminder"))return;
 let config;try{config=JSON.parse(localStorage.getItem("nutrition-reminder"));}catch{return;}
 if(!config.enabled||typeof Notification==="undefined"||Notification.permission!=="granted")return;
 const [hour,minute]=config.time.split(":").map(Number),now=new Date(),next=new Date(now);next.setHours(hour,minute,0,0);if(next<=now)next.setDate(next.getDate()+1);
 reminderTimer=setTimeout(()=>{showReminder();scheduleReminder();},Math.max(1000,next.getTime()-now.getTime()));
}
function loadReminder(){
 let config={enabled:false,kind:"diary",time:"13:00"};try{config={...config,...JSON.parse(localStorage.getItem("nutrition-reminder")||"{}")};}catch{}
 $("reminder-enabled").checked=!!config.enabled;$("reminder-kind").value=config.kind;$("reminder-time").value=config.time;
 $("reminder-status").textContent=typeof Notification==="undefined"?t("reminderUnsupported"):Notification.permission==="granted"?t("reminderReady"):t("reminderPermissionNeeded");
}
$("reminder-save").addEventListener("click",async()=>{
 const config={enabled:$("reminder-enabled").checked,kind:$("reminder-kind").value,time:$("reminder-time").value||"13:00"};
 if(config.enabled){
  if(typeof Notification==="undefined"){$("reminder-status").textContent=t("reminderUnsupported");return;}
  if(Notification.permission!=="granted"){const permission=await Notification.requestPermission();if(permission!=="granted"){$("reminder-status").textContent=t("reminderPermissionDenied");return;}}
 }
 localStorage.setItem("nutrition-reminder",JSON.stringify(config));scheduleReminder();$("reminder-status").textContent=config.enabled?t("reminderSaved"):t("reminderDisabled");
});
$("reminder-snooze").addEventListener("click",()=>{
 if(!$("reminder-enabled").checked||typeof Notification==="undefined"||Notification.permission!=="granted"){$("reminder-status").textContent=t("reminderPermissionNeeded");return;}
 if(reminderTimer)clearTimeout(reminderTimer);if(reminderSnoozeTimer)clearTimeout(reminderSnoozeTimer);
 reminderSnoozeTimer=setTimeout(()=>{showReminder();scheduleReminder();},30*60*1000);$("reminder-status").textContent=t("reminderSnoozed");
});
$("theme").addEventListener("change",applyTheme);$("weight-unit").addEventListener("change",e=>{const previous=weightUnit,entered=Number($("weight-value").value);if($("weight-value").value&&Number.isFinite(entered)&&entered>0){const kg=weightToKg(entered,previous);weightUnit=e.target.value;$("weight-value").value=weightFromKg(kg,weightUnit);}else weightUnit=e.target.value;localStorage.setItem("nutrition-weight-unit",weightUnit);$("weight-value-label").textContent=weightUnit==="lb"?t("weightLb"):t("weightKg");renderWeights();});
weightRange=localStorage.getItem("nutrition-weight-range")||"90";weightHistoryLimit=localStorage.getItem("nutrition-weight-history-limit")||"20";analyticsRange=localStorage.getItem("nutrition-analytics-range")||"30";$("weight-range").value=weightRange;$("weight-history-limit").value=weightHistoryLimit;$("analytics-range").value=analyticsRange;$("analytics-energy-unit").value=energyGraphUnit;applyLocale();applyTheme();loadReminder();await refresh();resetRecipe();$("entry-time").value=localDateTime();scheduleReminder();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
