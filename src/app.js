import {openDatabase,storeRequest,readAll,makeBackup,restoreBackup,numberOrNull,checkEnergy,estimateEnergy,nutrientMassExceedsBasis,scaleNutrients,sumKnown,dateKey,localDateTime,localDateTimeSnapshot,validateFood,validateEntry,validateFluidRecord,validateRecipe,inventoryBalance,weightToKg,weightFromKg,foodQuantityInBasis,foodQuantityUnits,defaultFoodQuantity,defaultDiaryAmount} from "./core.js";
import {messages,detectLocale} from "./i18n.js";
import {aggregateDaily,summarize,summarizePeriodAverages,rollingAverageSeries,fixedAverageSeries,timeScalePositions} from "./analytics.js";
import {calculateRecipeNutrients,calculateRecipeBeverage} from "./recipes.js";
import {calculateBeverageContribution,fluidConsumptionContribution,calculateCombinationBeverage,summarizeBeverageContributions,defaultBeverageVolumePerFoodUnit} from "./consumption.js";
import {getPreparationProfiles,getPreparationPresets,validatePreparationProfiles,scalePreparationNutrients,snapshotPreparationConsumption} from "./preparations.js";
import {backupIsFresh,mostRecentDailyOccurrence,mostRecentScheduledOccurrence,nextScheduledOccurrence,resolveBackupReminderPolicy} from "./backup-reminders.js";
import {foodConsolidationBlockReason,consolidateFoodRecords} from "./food-consolidation.js";
const $=id=>document.getElementById(id), db=await openDatabase(),APP_VERSION="v0.13.3",APP_URL="https://slatebinary.github.io/nutrition-tracker/";
let triggerUpdateCheck=()=>{},waitingUpdateVersion="";
let foodPreparationDrafts=[],activeFoodPreparationId=null;
let languagePreference=localStorage.getItem("nutrition-locale")||"system",locale=detectLocale(),weightUnit=localStorage.getItem("nutrition-weight-unit")==="lb"?"lb":"kg",foods=[],entries=[],weights=[],inventory=[],recipes=[],fluids=[],hydrationTargetMl=null,editingFluid=null,selectedFluidKind="water",editingEntry=null,editingWeight=null,weightRange="90",weightHistoryLimit="20",analyticsRange="30",chartDensity=localStorage.getItem("nutrition-chart-density")||"12",chartMode=localStorage.getItem("nutrition-chart-mode")||"daily",chartPeriod=localStorage.getItem("nutrition-chart-period")||"7",legacyFavouriteFoodIds=(()=>{try{return new Set(JSON.parse(localStorage.getItem("nutrition-favourite-foods")||"[]"));}catch{return new Set();}})(),recentFoods=JSON.parse(localStorage.getItem("nutrition-recent-foods")||"[]"),analyticsVisibility=(()=>{try{const saved=JSON.parse(localStorage.getItem("nutrition-analytics-visibility")||"{}");return Object.fromEntries(["protein","fat","carbs","fiber","energy"].map(k=>[k,saved[k]!==false]));}catch{return{protein:true,fat:true,carbs:true,fiber:true,energy:true};}})(),energyGraphUnit=localStorage.getItem("nutrition-energy-graph-unit")==="kJ"?"kJ":"kcal",reminderTimer=null,reminderSnoozeTimer=null,backupReminderTimer=null,backupReminderSnoozeTimer=null,weeklyBackupReminderTimer=null,weeklyBackupReminderSnoozeTimer=null;
const t=k=>messages[locale][k]??k, uid=()=>crypto.randomUUID();
let startupStage="module evaluation / event wiring",startupError="";
window.addEventListener("error",event=>{startupError=(event.message||"Uncaught error")+(event.filename?" · "+event.filename.split("/").pop():"")+(event.lineno?":"+event.lineno:"");});
window.addEventListener("unhandledrejection",event=>{const reason=event.reason;startupError="Unhandled rejection: "+(reason?.message??String(reason));});
const timeZoneMessages={
 "en-US":{foodSearchTools:"Find or add foods or combinations",timeZoneLabel:"Current device time zone",invalidLocalTime:"That local time does not exist because the clocks move forward for daylight saving time. Choose another time.",storageDiagnosticButton:"Inspect this app’s storage",storageDiagnosticTitle:"Storage diagnostic",storageDiagnosticHelp:"Read-only inspection of the database used by this app instance. No records are changed.",storageDiagnosticView:"View inspection results",storageDiagnosticHide:"Hide inspection results"},
 "en-GB":{foodSearchTools:"Find or add foods or combinations",timeZoneLabel:"Current device time zone",invalidLocalTime:"That local time does not exist because the clocks move forward for daylight saving time. Choose another time.",storageDiagnosticButton:"Inspect this app’s storage",storageDiagnosticTitle:"Storage diagnostic",storageDiagnosticHelp:"Read-only inspection of the database used by this app instance. No records are changed.",storageDiagnosticView:"View inspection results",storageDiagnosticHide:"Hide inspection results"},
 es:{foodSearchTools:"Buscar o añadir alimentos o recetas",timeZoneLabel:"Zona horaria del dispositivo",invalidLocalTime:"Esa hora local no existe porque el reloj avanza por el horario de verano. Elige otra hora.",storageDiagnosticButton:"Inspeccionar el almacenamiento de esta aplicación",storageDiagnosticTitle:"Diagnóstico de almacenamiento",storageDiagnosticHelp:"Inspección de solo lectura de la base de datos utilizada por esta instancia. No se modifican registros.",storageDiagnosticView:"Ver resultados de la inspección",storageDiagnosticHide:"Ocultar resultados de la inspección"},
 fr:{foodSearchTools:"Rechercher ou ajouter des aliments ou des recettes",timeZoneLabel:"Fuseau horaire de l’appareil",invalidLocalTime:"Cette heure locale n’existe pas car l’horloge avance lors du passage à l’heure d’été. Choisissez une autre heure.",storageDiagnosticButton:"Inspecter le stockage de cette application",storageDiagnosticTitle:"Diagnostic du stockage",storageDiagnosticHelp:"Inspection en lecture seule de la base de données utilisée par cette instance. Aucun enregistrement n’est modifié.",storageDiagnosticView:"Voir les résultats de l’inspection",storageDiagnosticHide:"Masquer les résultats de l’inspection"}
};
for(const [language,extra] of Object.entries(timeZoneMessages))Object.assign(messages[language],extra);
function updateTimeZoneInfo(){
 const now=new Date(),zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",offset=-now.getTimezoneOffset(),sign=offset>=0?"+":"-",absolute=Math.abs(offset),utc="UTC"+sign+String(Math.floor(absolute/60)).padStart(2,"0")+":"+String(absolute%60).padStart(2,"0");
 $("timezone-info").textContent=t("timeZoneLabel")+": "+zone+" · "+utc;
}
function localDateTimeMetadata(value){try{return localDateTimeSnapshot(value);}catch{throw new Error(t("invalidLocalTime"));}}
const FOOD_CATEGORIES=["vegetables","fruits","meat","fish-seafood","dairy","eggs","fats-oils","nuts-seeds","grains-legumes","prepared","beverages","other"];
const foodDuplicateMessages={
 "en-US":{foodDuplicateTitle:"A food with this name already exists.",foodDuplicateBody:"Use the existing food and add a preparation profile, or choose a distinct name for a separate food.",foodDuplicateExisting:"Open existing food",foodDuplicateRename:"Choose a different name",foodDuplicateDiscardConfirm:"Discard the unsaved changes and open the existing food?"},
 "en-GB":{foodDuplicateTitle:"A food with this name already exists.",foodDuplicateBody:"Use the existing food and add a preparation profile, or choose a distinct name for a separate food.",foodDuplicateExisting:"Open existing food",foodDuplicateRename:"Choose a different name",foodDuplicateDiscardConfirm:"Discard the unsaved changes and open the existing food?"},
 es:{foodDuplicateTitle:"Ya existe un alimento con este nombre.",foodDuplicateBody:"Usa el alimento existente y añade un perfil de preparación, o elige un nombre distinto para crear otro alimento.",foodDuplicateExisting:"Abrir alimento existente",foodDuplicateRename:"Elegir otro nombre",foodDuplicateDiscardConfirm:"¿Descartar los cambios sin guardar y abrir el alimento existente?"},
 fr:{foodDuplicateTitle:"Un aliment portant ce nom existe déjà.",foodDuplicateBody:"Utilisez l’aliment existant et ajoutez un profil de préparation, ou choisissez un nom distinct pour créer un autre aliment.",foodDuplicateExisting:"Ouvrir l’aliment existant",foodDuplicateRename:"Choisir un autre nom",foodDuplicateDiscardConfirm:"Abandonner les modifications non enregistrées et ouvrir l’aliment existant ?"}
};
for(const [language,extra] of Object.entries(foodDuplicateMessages))Object.assign(messages[language],extra);
function renderFoodCategoryOptions(){const select=$("food-category"),selected=select.value||"other";select.replaceChildren(...FOOD_CATEGORIES.map(value=>{const option=document.createElement("option");option.value=value;option.textContent=t("category_"+value);return option;}));select.value=FOOD_CATEGORIES.includes(selected)?selected:"other";}
const fmt=(n,d=1)=>n==null?t("unknown"):new Intl.NumberFormat(locale,{maximumFractionDigits:d}).format(n);
const displayWeight=kg=>weightFromKg(kg,weightUnit);
const unitName=(u,custom)=>u==="custom"?(custom||t("unit_custom")):t("unit_"+u)||u;
function constrainDecimalInput(input){let value=input.value.replace(/[^0-9.,]/g,"");const separatorIndex=value.search(/[.,]/);if(separatorIndex>=0){const separator=value[separatorIndex];value=value.slice(0,separatorIndex+1)+value.slice(separatorIndex+1).replace(/[.,]/g,"").slice(0,3);}if(value[0]==="."||value[0]===",")value="0"+value;input.value=value;}
const decimalNumber=value=>Number(String(value).replace(",", "."));
const systemThemeMedia=window.matchMedia?.("(prefers-color-scheme: dark)")??null;
function applyTheme(){
 const preference=$("theme").value;
 const resolved=preference==="system"?(systemThemeMedia?(systemThemeMedia.matches?"dark":"light"):"system"):preference;
 document.documentElement.dataset.theme=resolved;
 document.documentElement.style.colorScheme=resolved==="system"?"normal":resolved;
 const themeColor=document.querySelector('meta[name="theme-color"]');
 if(themeColor)themeColor.setAttribute("content",resolved==="dark"?"#0b1217":"#18232d");
 localStorage.setItem("nutrition-theme",preference);
}
if(systemThemeMedia){
 const updateSystemTheme=()=>{if($("theme").value==="system")applyTheme();};
 if(typeof systemThemeMedia.addEventListener==="function")systemThemeMedia.addEventListener("change",updateSystemTheme);
 else if(typeof systemThemeMedia.addListener==="function")systemThemeMedia.addListener(updateSystemTheme);
}
function status(s){$("data-status").textContent=s;}
async function inspectCurrentStorage(){
 const button=$("storage-diagnostic-run"),output=$("storage-diagnostic-output"),state=$("storage-diagnostic-status"),view=$("storage-diagnostic-view");
 button.disabled=true;state.textContent="Inspecting…";output.textContent="";output.hidden=true;view.hidden=true;view.textContent=t("storageDiagnosticView");
 try{
  const storeNames=Array.from(db.objectStoreNames),counts={};
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(storeNames,"readonly");
   for(const name of storeNames){const request=tx.objectStore(name).count();request.onsuccess=()=>{counts[name]=request.result;};request.onerror=()=>reject(request.error);}
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error("Read-only transaction aborted."));
  });
  let directReadReport;
  try{const data=await readAll(db);directReadReport=storeNames.map(name=>name+": "+(Array.isArray(data[name])?data[name].length:"unavailable")).join(" · ");}
  catch(error){directReadReport="FAILED: "+(error?.message??String(error));}
  let knownDatabases;
  if(typeof indexedDB.databases==="function"){
   try{knownDatabases=(await indexedDB.databases()).map(item=>item.name+" (version "+(item.version??"unknown")+")").join(" · ")||"None reported";}
   catch(error){knownDatabases="Listing unavailable: "+error.message;}
  }else knownDatabases="Not supported by this browser";
  const standalone=navigator.standalone===true||Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
  const lines=[
   "Read-only inspection completed successfully.",
   "Page origin: "+location.origin,
   "Launch mode: "+(standalone?"Home Screen / standalone":"Browser tab"),
   "Application version: "+APP_VERSION,
   "Browser time: "+new Date().toISOString(),
   "Database opened by this app: "+db.name,
   "Database version: "+db.version,
   "Known databases in this storage context:",
   knownDatabases,
   "Object stores: "+storeNames.join(", "),
   ...storeNames.map(name=>"Records in "+name+": "+counts[name]),
   "Direct application readAll() test: "+directReadReport,
   "Startup stage: "+startupStage,
   "Last captured startup error: "+(startupError||"None captured"),
   "Records loaded into application memory:",
   "Foods array: "+foods.length,
   "Diary entries array: "+entries.length,
   "Inventory array: "+inventory.length,
   "Combinations array: "+recipes.length,
   "Weight records array: "+weights.length,
   "Rendered Food list items: "+$("food-list").querySelectorAll(".entry").length,
   "Rendered Combination list items: "+$("recipe-list").querySelectorAll(".entry").length,
   "Rendered Weight list items: "+$("weight-list").children.length,
   "Rendered Food list text: "+$("food-list").textContent.trim().slice(0,160),
   "Rendered Combination list text: "+$("recipe-list").textContent.trim().slice(0,160),
   "Rendered Weight list text: "+$("weight-list").textContent.trim().slice(0,160)
  ];
  output.textContent=lines.join(String.fromCharCode(10));view.hidden=false;view.textContent=t("storageDiagnosticView");state.textContent="Read-only inspection completed successfully.";
 }catch(error){state.textContent="Inspection failed: "+error.message;output.textContent="No records were changed. Please send this error message.";view.hidden=false;view.textContent=t("storageDiagnosticView");}
 finally{button.disabled=false;}
}
async function copyStorageDiagnostic(){
 const output=$("storage-diagnostic-output"),state=$("storage-diagnostic-copy-status"),text=output.textContent.trim();
 if(!text){state.textContent="Run the diagnostic before copying.";return;}
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else{const field=document.createElement("textarea");field.value=text;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Clipboard unavailable");}
  state.textContent="Diagnostic results copied.";
 }catch{state.textContent="Copy failed. Please select and copy the results manually.";}
}
function confirmDelete(){return confirm(t("confirm"))&&confirm(t("confirmAgain"));}
function confirmRestore(){return confirm(t("restoreWarning"))&&confirm(t("confirmRestoreAgain"));}
async function copyVersion(){try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(APP_VERSION);}else{const field=document.createElement("textarea");field.value=APP_VERSION;field.setAttribute("readonly","");field.style.position="absolute";field.style.left="-9999px";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Clipboard unavailable");}$("version-copy-status").textContent=t("versionCopied")+" "+APP_VERSION;$("version-copy-status-header").textContent=t("versionCopied")+" "+APP_VERSION;}catch{$("version-copy-status").textContent=t("versionCopyFailed");$("version-copy-status-header").textContent=t("versionCopyFailed");}}
async function shareApplication(){
 const status=$("share-status");
 if(typeof navigator.share==="function"){
  try{await navigator.share({title:"Nutrition Tracker",text:t("shareAppText"),url:APP_URL});status.textContent=t("shareComplete");return;}
  catch(error){if(error?.name==="AbortError")return;}
 }
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(APP_URL);
  else{const field=document.createElement("textarea");field.value=APP_URL;field.setAttribute("readonly","");field.style.position="absolute";field.style.left="-9999px";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Clipboard unavailable");}
  status.textContent=t("shareCopied");
 }catch{status.textContent=t("shareFailed");}
}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);}
const diaryChartNavigationMessages={
 "en-US":{previousDay:"Previous day",nextDay:"Next day",today:"Today",older:"Older",newer:"Newer",chartHistory:"Chart history",chartPoint:"Point"},
 "en-GB":{previousDay:"Previous day",nextDay:"Next day",today:"Today",older:"Older",newer:"Newer",chartHistory:"Chart history"},
 es:{previousDay:"Día anterior",nextDay:"Día siguiente",today:"Hoy",older:"Más antiguo",newer:"Más reciente",chartHistory:"Historial del gráfico",chartPoint:"Punto"},
 fr:{previousDay:"Jour précédent",nextDay:"Jour suivant",today:"Aujourd’hui",older:"Plus ancien",newer:"Plus récent",chartHistory:"Historique du graphique",chartPoint:"Point"}
};
for(const [language,extra] of Object.entries(diaryChartNavigationMessages))Object.assign(messages[language],extra);
const chartSelectionMessages={
 "en-US":{selectChartPoint:"Tap a point to see its value",proteinShort:"P",fatShort:"F",carbsShort:"C",energyShort:"E"},
 "en-GB":{selectChartPoint:"Tap a point to see its value",proteinShort:"P",fatShort:"F",carbsShort:"C",energyShort:"E"},
 es:{selectChartPoint:"Toca un punto para ver su valor",proteinShort:"Prot.",fatShort:"Gr.",carbsShort:"Carb.",energyShort:"Energ."},
 fr:{selectChartPoint:"Touchez un point pour voir sa valeur",proteinShort:"Prot.",fatShort:"Lip.",carbsShort:"Gluc.",energyShort:"Én."}
};
for(const [language,extra] of Object.entries(chartSelectionMessages))Object.assign(messages[language],extra);

const chartAverageMessages={
 "en-US":{chartMode:"Graph view",chartPeriod:"Average period",dailyMode:"Daily values",rollingMode:"Rolling average",fixedMode:"Calendar average",averageCount:"measurements / recorded days",period7:"Weekly (7 days)",period30:"Monthly (30 days)",period90:"3 months",period180:"6 months",period365:"1 year"},
 "en-GB":{chartMode:"Graph view",chartPeriod:"Average period",dailyMode:"Daily values",rollingMode:"Rolling average",fixedMode:"Calendar average",averageCount:"measurements / recorded days",period7:"Weekly (7 days)",period30:"Monthly (30 days)",period90:"3 months",period180:"6 months",period365:"1 year"},
 es:{chartMode:"Vista del gráfico",chartPeriod:"Período medio",dailyMode:"Valores diarios",rollingMode:"Promedio móvil",fixedMode:"Promedio natural",averageCount:"mediciones / días registrados",period7:"Semanal (7 días)",period30:"Mensual (30 días)",period90:"3 meses",period180:"6 meses",period365:"1 año"},
 fr:{chartMode:"Vue du graphique",chartPeriod:"Période de moyenne",dailyMode:"Valeurs quotidiennes",rollingMode:"Moyenne glissante",fixedMode:"Moyenne calendaire",averageCount:"mesures / jours enregistrés",period7:"Hebdomadaire (7 jours)",period30:"Mensuel (30 jours)",period90:"3 mois",period180:"6 mois",period365:"1 an"}
};
for(const [language,extra] of Object.entries(chartAverageMessages))Object.assign(messages[language],extra);
function applyChartControlLabels(){
 for(const id of ["weight-chart-mode-label","analytics-chart-mode-label"])$(id).textContent=t("chartMode");
 for(const id of ["weight-chart-period-label","analytics-chart-period-label"])$(id).textContent=t("chartPeriod");
 for(const id of ["weight-chart-mode","analytics-chart-mode"]){const el=$(id);for(const option of el.options)option.textContent=t(({daily:"dailyMode",rolling:"rollingMode",fixed:"fixedMode"})[option.value]);el.value=chartMode;}
 for(const id of ["weight-chart-period","analytics-chart-period"]){const el=$(id);for(const option of el.options)option.textContent=t("period"+option.value);el.value=chartPeriod;el.disabled=chartMode==="daily";}
}
function applyLocale(){
 applyChartControlLabels();updateTimeZoneInfo();document.documentElement.lang=locale;$("locale").value=languagePreference;$("locale").querySelector('option[value="system"]').textContent=t("system");$("app-version").textContent=APP_VERSION;$("app-version-header").textContent=APP_VERSION;$("diary-prev-day").setAttribute("aria-label",t("previousDay"));$("diary-next-day").setAttribute("aria-label",t("nextDay"));$("diary-today").textContent=t("today");$("app-version-copy").setAttribute("aria-label",t("copyVersion"));$("app-version-copy-settings").setAttribute("aria-label",t("copyVersion"));$("app-share").textContent=t("shareApp");
 const map={"unit-hint":"unitHint","backup-last-external":"backupLastExternalLabel","backup-next-reminder":"backupNextReminderLabel","backup-due-title":"backupNoticeTitle","backup-due-export":"backupNoticeButton","recipe-add-beverage":"addPlainBeverageComponent","recipe-beverage-volume-label":"recipeBeverageVolume","recipe-beverage-help":"recipeBeverageHelp","beverage-info-heading":"beverageInfoHeading","alcohol-summary-heading":"alcoholSummaryHeading","food-is-beverage-label":"foodIsBeverage","food-beverage-volume-label":"foodBeverageVolume","food-beverage-volume-help":"foodBeverageVolumeHelp","food-beverage-abv-label":"foodBeverageABV","beverage-info-help":"beverageInfoHelp","entry-quantity-basis-label":"entryQuantityBasis","preparation-yield-enabled-label":"preparationYieldEnabled","preparation-yield-factor-label":"preparationYieldFactor","preparation-yield-method-label":"preparationYieldMethod","preparation-yield-help":"preparationYieldHelp","preparation-portions-heading":"preparationPortions","preparation-portions-help":"preparationPortionsHelp","preparation-portion-add":"portionVariantAdd","preparation-profiles-heading":"preparationProfiles","preparation-profiles-help":"preparationProfilesHelp","preparation-manager-help":"preparationManagerHelp","preparation-advanced-summary":"preparationAdvanced","advanced-preparation-summary":"preparationProfiles","advanced-package-summary":"packageInfo","advanced-beverage-summary":"beverageInfoHeading","preparation-select-label":"preparationSelect","preparation-name-label":"preparationName","preparation-name-help":"preparationDefaultNameHelp","preparation-preset-help":"preparationPresetHelp","preparation-preset-apply":"preparationPresetApply","preparation-preset-add":"preparationPresetAdd","entry-preparation-label":"entryPreparation","preparation-add":"preparationAdd","preparation-remove":"preparationRemove","preparation-restore-default":"preparationRestoreDefault","preparation-custom-label":"preparationCustomLabel","preparation-custom-create":"preparationCustomCreate","preparation-default-help":"preparationDefaultHelp","backup-reminders-heading":"backupReminder","backup-reminder-enabled-label":"backupReminderEnabled","backup-reminder-time-label":"backupReminderTime","backup-reminder-save":"saveBackupReminder","backup-reminder-snooze":"snoozeBackupReminder","backup-reminder-limitation":"reminderLimitation","check-updates":"checkUpdates","apply-update":"installUpdate","update-notice-header":"updateAvailableButton","update-backup-heading":"updateBackupHeading","update-backup-warning":"updateBackupWarning","update-backup-export":"updateBackupExport","update-install-without-backup":"updateInstallWithoutBackup","update-install-after-backup":"updateInstallAfterBackup","update-backup-cancel":"updateBackupCancel","weekly-backup-reminders-heading":"weeklyBackupReminder","weekly-backup-reminder-enabled-label":"weeklyBackupReminderEnabled","weekly-backup-reminder-weekday-label":"weeklyBackupReminderWeekday","weekly-backup-reminder-time-label":"weeklyBackupReminderTime","subtitle":"subtitle","tab-diary":"diary","nav-library":"libraryNav","nav-progress":"progressNav","nav-more":"moreNav","tab-foods":"foods","tab-recipes":"recipes","recipes-heading":"recipes","recipe-name-label":"recipeName","recipe-servings-label":"servings","recipe-description-label":"description","recipe-units-hint":"recipeUnitsHint","ingredients-heading":"ingredients","recipe-add-ingredient":"addIngredient","recipe-cancel":"cancel","recipe-submit":"saveRecipe","recipe-add-toggle":"addRecipe","inventory-add-toggle":"addInventoryTransaction","entry-advanced-summary":"entryMoreDetails","reminders-heading":"reminders","reminder-enabled-label":"reminderEnabled","reminder-kind-label":"reminderKind","reminder-save":"saveReminder","reminder-snooze":"snooze","reminder-limitation":"reminderLimitation","tab-recipes":"recipes","recipes-heading":"recipes","recipe-name-label":"recipeName","recipe-servings-label":"servings","recipe-description-label":"description","ingredients-heading":"ingredients","recipe-add-ingredient":"addIngredient","recipe-cancel":"cancel","reminders-heading":"reminders","reminder-enabled-label":"reminderEnabled","reminder-kind-label":"reminderKind","reminder-time-label":"time","reminder-save":"saveReminder","reminder-snooze":"snooze","tab-inventory":"inventory","tab-weight":"weight","weight-add":"addWeight","tab-analytics":"analytics","tab-data":"data","tab-settings":"settings","analytics-heading":"analytics","settings-heading":"settings","analytics-range-label":"period","analytics-description":"analyticsDescription","food-search-label":"searchFullLibrary","food-search-summary":"addFoodHeading","diary-recent-heading":"recentFoodsHeading","diary-favourite-heading":"favouriteFoodsHeading","food-category-filter-label":"foodCategoryFilter","inventory-search-label":"searchInventoryFoods","inventory-category-label":"foodCategoryFilter","recipe-food-search-label":"searchIngredients","recipe-food-category-label":"foodCategoryFilter","analytics-visibility-heading":"analyticsVisibility","analytics-visibility-help":"analyticsVisibilityHelp","analytics-visible-protein-label":"protein","analytics-visible-fat-label":"fat","analytics-visible-carbs-label":"carbs","analytics-visible-fiber-label":"fiber","analytics-visible-energy-label":"energy","weight-range-label":"chartRange","chart-density-label":"chartDensity","weight-chart-mode-label":"chartMode","weight-chart-period-label":"chartPeriod","analytics-chart-mode-label":"chartMode","analytics-chart-period-label":"chartPeriod","analytics-chart-density-label":"chartDensity","weight-history-label":"history","diary-heading":"diary","foods-heading":"foods","saved-foods-heading":"savedFoods","saved-combinations-heading":"savedCombinations","food-list-search-label":"searchSavedFoods","food-list-category-label":"foodCategoryFilter","food-list-favourites-label":"show","food-consolidation-heading":"foodConsolidationHeading","food-consolidation-help":"foodConsolidationHelp","food-consolidation-source-label":"foodConsolidationSource","food-consolidation-target-label":"foodConsolidationTarget","food-consolidation-submit":"foodConsolidationAction","recipe-search-label":"searchSavedCombinations","recipe-favourites-label":"show","recipe-sort-label":"sort","inventory-heading":"inventory","weight-heading":"weight","data-heading":"data","date-label":"date","food-label":"food","amount-label":"amount","meal-label":"meal","entry-time-label":"time","entry-note-label":"entryNote","deduct-label":"deduct","totals-heading":"totals","food-name-label":"foodName","food-category-label":"foodCategory","food-sort-label":"sortFoods","food-unit-label":"unit","base-qty-label":"baseQty","protein-label":"proteinGrams","fat-label":"fatGrams","carbs-label":"carbsGrams","fiber-label":"fiberGrams","carb-convention-label":"carbConvention","carb-convention-help":"carbConventionHelp","fiber-help":"fiberHelp","energy-label":"declaredEnergy","food-energy-unit-label":"energyUnit","analytics-energy-unit-label":"energyGraphUnit","food-note-label":"foodNote","unit-hint":"unitHint","inventory-food-label":"food","transaction-label":"transaction","quantity-label":"quantityDelta","inventory-time-label":"time","inventory-note-label":"inventoryNote","weight-time-label":"time","weight-value-label":"weightKg","weight-note-label":"weightNote","weight-unit-label":"weightUnit","theme-label":"theme","custom-unit-label":"customUnit","entry-cancel":"cancel","food-cancel":"cancel","offline-status":"stored","data-description":"dataDescription","storage-diagnostic-heading":"storageDiagnosticTitle","storage-diagnostic-help":"storageDiagnosticHelp","storage-diagnostic-run":"storageDiagnosticButton","privacy-note":"privacyNote","export-backup":"export","export-csv":"csv","export-weight-csv":"csvWeight","export-inventory-csv":"csvInventory","export-fluid-csv":"exportFluids","export-foods-csv":"exportFoods","export-combinations-csv":"exportCombinations","restore-label":"restore","language-label":"language","language-section-heading":"languageSection","appearance-section-heading":"appearanceSection","application-info-heading":"applicationInfo","app-version-label":"appVersion","fluid-heading":"fluidHeading","fluid-help":"fluidHelp","fluid-kind-label":"fluidKind","fluid-amount-label":"fluidAmount","fluid-time-label":"fluidTime","fluid-note-label":"fluidNote","hydration-settings-heading":"hydration","hydration-settings-help":"hydrationHelp","hydration-target-label":"hydrationTarget","hydration-target-save":"hydrationTargetSave","package-info-heading":"packageInfo","package-info-help":"packageInfoHelp","gross-weight-label":"grossWeight","net-weight-label":"netWeight","drained-weight-label":"drainedWeight","nutrition-basis-label":"nutritionBasis","package-name-label":"packageName","portions-label":"portions","portion-name-label":"portionName","portion-weight-label":"portionWeight","portion-estimate-help":"portionEstimateHelp"};
 for(const [id,key] of Object.entries(map)){const el=$(id);if(!el)continue;const icon=el.querySelector(".nav-icon");if(icon)el.replaceChildren(icon,document.createTextNode(t(key)));else el.textContent=t(key);}$("fluid-kind").querySelectorAll("option").forEach(o=>o.textContent=t("beverage_"+o.value));$("food-carb-convention").querySelectorAll("option").forEach(o=>o.textContent=t("carbConvention_"+o.value));$("entry-quantity-basis").querySelectorAll("option").forEach(o=>o.textContent=t(o.value==="gross"?"grossWeightEstimate":"edibleWeight"));$("food-nutrition-basis").querySelector('option[value="net"]').textContent=t("netContents");$("food-nutrition-basis").querySelector('option[value="drained"]').textContent=t("drainedContents");$("weight-value-label").textContent=weightUnit==="lb"?t("weightLb"):t("weightKg");$("theme").value=localStorage.getItem("nutrition-theme")||"system";$("theme").querySelectorAll("option").forEach(o=>o.textContent=t(o.value));$("weight-unit").value=weightUnit;
 if(!$("fluid-time").value)$("fluid-time").value=localDateTime().slice(11,16);$("fluid-submit").textContent=t("saveBeverage");$("fluid-cancel").textContent=t("cancel");$("fluid-heading").textContent=t("fluidHeading");$("fluid-help").textContent=t("fluidHelp");$("fluid-amount-label").textContent=t("fluidAmount");$("fluid-time-label").textContent=t("fluidTime");$("fluid-choice-water").textContent=t("beverage_water");$("fluid-choice-tea").textContent=t("beverage_tea");$("fluid-choice-coffee").textContent=t("beverage_coffee");$("fluid-choice-group").setAttribute("aria-label",t("fluidKindGroup"));document.querySelectorAll(".fluid-choice").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.fluidKind===selectedFluidKind)));if(!lastSavedFluidId)$("fluid-undo-button").textContent=t("undo");$("hydration-target-save").textContent=t("hydrationTargetSave");$("entry-submit").textContent=editingEntry?t("update"):t("add");
 $("food-add-toggle").textContent=$("food-form").hidden?t("addNewFood"):t("closeFoodForm");$("food-add-toggle").setAttribute("aria-expanded",String(!$("food-form").hidden));$("food-submit").textContent=t("foodSave");$("recipe-add-toggle").textContent=$("recipe-form").hidden?t("addRecipe"):t("closeForm");$("recipe-add-toggle").setAttribute("aria-expanded",String(!$("recipe-form").hidden));$("recipe-submit").textContent=$("recipe-id").value?t("update"):t("saveRecipe");$("inventory-add-toggle").textContent=$("inventory-form").hidden?t("addInventoryTransaction"):t("closeForm");$("inventory-add-toggle").setAttribute("aria-expanded",String(!$("inventory-form").hidden));$("weight-submit").textContent=t("saveWeight");$("inventory-submit").textContent=t("saveTransaction");
 for(const [id,key] of [["inventory-kind","transaction"],["entry-meal","meal"],["reminder-kind","reminderKind"]]){const el=$(id);for(const option of el.options){const k=option.value;option.textContent=t(k)||t(key);}}
 $("food-package-name").placeholder=t("packageNameExample");$("food-portion-name").placeholder=t("portionNameExample");$("food-preparation-name").placeholder=t("preparationNamePlaceholder");$("preparation-custom-description").placeholder=t("preparationCustomPlaceholder");renderPreparationPresetOptions();const activePreparation=foodPreparationDrafts.find(profile=>profile.id===activeFoodPreparationId);if(activePreparation){saveActivePreparationDraft();renderPreparationPortions(activePreparation);}$("food-preparation-select").setAttribute("aria-label",t("preparationSelect"));$("entry-preparation").setAttribute("aria-label",t("preparationSelect"));for(const select of document.querySelectorAll(".recipe-preparation-select"))select.setAttribute("aria-label",t("preparationSelect"));renderFoodCategoryOptions();for(const id of ["entry-food-category","inventory-food-category","recipe-food-category","food-list-category"])if($(id))populateFoodCategoryFilter($(id));$("food-sort").querySelector('option[value="favourites"]').textContent=t("sortFavouritesFirst");$("food-sort").querySelector('option[value="name"]').textContent=t("sortName");$("food-sort").querySelector('option[value="category"]').textContent=t("sortCategory");$("food-sort").querySelector('option[value="recent"]').textContent=t("sortRecentlyUsed");$("recipe-sort").querySelector('option[value="favourites"]').textContent=t("sortFavouritesFirst");$("recipe-sort").querySelector('option[value="name"]').textContent=t("sortName");for(const id of ["food-list-favourites","recipe-list-favourites"]){$(id).querySelector('option[value="all"]').textContent=t("allItems");$(id).querySelector('option[value="favourites"]').textContent=t("favouritesOnly");}if(waitingUpdateVersion){const updateLabel=t("updateAvailableVersion").replace("{version}",waitingUpdateVersion);$("update-notice-header").textContent=updateLabel;$("update-notice-header").setAttribute("aria-label",updateLabel);$("update-status").textContent=updateLabel;}
  for(const id of ["food-unit"]){const el=$(id);for(const option of el.options)option.textContent=unitName(option.value);}
 for(const [id,keys] of [["weight-range",{"30":"range30","90":"range90","180":"range180","365":"range365","all":"rangeAll"}],["analytics-range",{"7":"range7","30":"range30","90":"range90","180":"range180","365":"range365","all":"rangeAll"}],["weight-history-limit",{"10":"last10","20":"last20","50":"last50","all":"allRecords"}]]){const el=$(id);for(const option of el.options)option.textContent=t(keys[option.value]||option.value);}for(const id of ["chart-density","analytics-chart-density"])$(id).querySelector('option[value="all"]').textContent=t("allPoints");
}
async function refresh(){startupStage="refresh: reading IndexedDB";const d=await readAll(db);if(legacyFavouriteFoodIds.size){for(const food of d.foods){if(legacyFavouriteFoodIds.has(food.id)&&food.favorite!==true){food.favorite=true;await storeRequest(db,"foods","readwrite","put",food);}}localStorage.removeItem("nutrition-favourite-foods");legacyFavouriteFoodIds.clear();}startupStage="refresh: assigning records";foods=d.foods;entries=d.entries;weights=d.weights;inventory=d.inventory;recipes=d.recipes??[];fluids=d.fluids??[];hydrationTargetMl=(d.settings??[]).find(x=>x.id==="hydration")?.dailyTargetMl??null;$("hydration-target").value=hydrationTargetMl??"";startupStage="refresh: rendering lists";renderFoodOptions();refreshRecipeIngredientOptions();renderFoods();renderFoodConsolidationControls();renderRecipes();renderEntries();renderInventory();renderWeights();renderAnalytics();renderBackupReminderNotice();scheduleBackupReminder();scheduleWeeklyBackupReminder();startupStage="refresh: complete";}
function recipeDiaryFood(recipe){return{id:"recipe:"+recipe.id,name:recipe.name,unit:"serving",customUnit:"",baseQuantity:1,...recipeNutrients(recipe),sourceType:"recipe",recipeId:recipe.id};}
function snapshotRecipeIngredients(recipe){return recipe.ingredients.map(ingredient=>{if(ingredient.componentType==="direct-beverage"){const beverageSnapshot=fluidConsumptionContribution({kind:ingredient.beverageKind,amountMl:ingredient.amount});return {componentType:"direct-beverage",beverageKind:ingredient.beverageKind,amount:ingredient.amount,unit:"ml",beverageSnapshot};}const food=foods.find(item=>item.id===ingredient.foodId);if(!food)throw new Error(t("recipeInvalidIngredient"));const snapshot=snapshotPreparationConsumption(food,ingredient.amount,ingredient.unit??food.unit,ingredient.preparationId??null);const beverageSnapshot=food.beverageInfo?calculateBeverageContribution(snapshot.resolvedQuantity,food.beverageInfo):null;return {foodId:food.id,foodName:food.name,amount:ingredient.amount,unit:ingredient.unit??food.unit,preparationId:snapshot.profileId,preparationSnapshot:snapshot,beverageInfo:food.beverageInfo??null,beverageSnapshot};});}
function resolveDiaryFood(id){const food=foods.find(item=>item.id===id);if(food)return food;const recipeId=String(id).startsWith("recipe:")?String(id).slice(7):String(id).startsWith("recipe-")?String(id).slice(7):null;const recipe=recipes.find(item=>item.id===recipeId);return recipe?recipeDiaryFood(recipe):null;}
function fillFoodSelect(id,includeRecipes=false,query="",category="all"){const el=$(id),prior=el.value;el.replaceChildren();const blank=document.createElement("option");blank.value="";blank.textContent=t("selectFood");el.append(blank);const baseFoods=filteredFoods(query,category);if(baseFoods.length){const group=document.createElement("optgroup");group.label=t("food");for(const f of baseFoods){const o=document.createElement("option");o.value=f.id;o.textContent=f.name+" ("+unitName(f.unit,f.customUnit)+")";group.append(o);}el.append(group);}if(includeRecipes){const q=query.trim().toLocaleLowerCase(locale),matchingRecipes=recipes.filter(recipe=>!q||recipe.name.toLocaleLowerCase(locale).includes(q)).sort((a,b)=>Number(b.favorite===true)-Number(a.favorite===true)||a.name.localeCompare(b.name,locale));if(matchingRecipes.length){const group=document.createElement("optgroup");group.label=t("recipes");for(const recipe of matchingRecipes){const o=document.createElement("option");o.value="recipe:"+recipe.id;o.textContent=recipe.name+" ("+t("perServing").toLowerCase()+")";group.append(o);}el.append(group);}}if(resolveDiaryFood(prior)){if(![...el.options].some(option=>option.value===prior)){const recipeId=String(prior).startsWith("recipe-")?String(prior).slice(7):null;const legacyRecipe=recipes.find(recipe=>recipe.id===recipeId);const selected=resolveDiaryFood(prior);const legacy=document.createElement("option");legacy.value=prior;legacy.textContent=legacyRecipe?legacyRecipe.name+" ("+t("perServing").toLowerCase()+")":selected.name+" ("+(selected.sourceType==="recipe"?t("perServing").toLowerCase():unitName(selected.unit,selected.customUnit))+")";legacy.hidden=true;el.append(legacy);}el.value=prior;}}
function populateFoodCategoryFilter(select){const current=select.value||"all";select.replaceChildren();const all=document.createElement("option");all.value="all";all.textContent=t("allCategories");select.append(all);for(const category of FOOD_CATEGORIES){const option=document.createElement("option");option.value=category;option.textContent=t("category_"+category);select.append(option);}select.value=current;}
function filteredFoods(query="",category="all"){const q=query.trim().toLocaleLowerCase(locale);return foods.filter(food=>food.sourceType!=="recipe"&&(category==="all"||(food.category||"other")===category)&&(!q||food.name.toLocaleLowerCase(locale).includes(q))).sort((a,b)=>Number(b.favorite===true)-Number(a.favorite===true)||Number(recentFoods.includes(b.id))-Number(recentFoods.includes(a.id))||a.name.localeCompare(b.name,locale));}
function lastPreparationForFood(food){try{const saved=JSON.parse(localStorage.getItem("nutrition-last-preparation-by-food")||"{}");return typeof saved[food.id]==="string"?saved[food.id]:null;}catch{return null;}}
function rememberPreparationForFood(food,profileId){if(!food||!profileId||food.sourceType==="recipe")return;try{const saved=JSON.parse(localStorage.getItem("nutrition-last-preparation-by-food")||"{}");saved[food.id]=profileId;localStorage.setItem("nutrition-last-preparation-by-food",JSON.stringify(saved));}catch{}}
function chooseDiaryFood(foodId){fillFoodSelect("entry-food",true,"","all");$("entry-food").value=foodId;$("entry-food-search").value="";$("entry-food-results-wrap").hidden=true;$("entry-food-results-status").textContent="";$("entry-food").dispatchEvent(new Event("change"));}
function renderDiaryQuickFoods(){const recentRoot=$("diary-recent-foods"),favouriteRoot=$("diary-favourite-foods");recentRoot.replaceChildren();favouriteRoot.replaceChildren();const recent=recentFoods.map(id=>foods.find(food=>food.id===id&&food.sourceType!=="recipe")).filter(Boolean).slice(0,8),recentIds=new Set(recent.map(food=>food.id)),favourites=foods.filter(food=>food.sourceType!=="recipe"&&food.favorite===true&&!recentIds.has(food.id)).sort((a,b)=>a.name.localeCompare(b.name,locale,{sensitivity:"base"})).slice(0,8);for(const food of recent){const button=actionButton(food.name,()=>chooseDiaryFood(food.id));button.classList.add("diary-quick-food");recentRoot.append(button);}for(const food of favourites){const button=actionButton(food.name,()=>chooseDiaryFood(food.id));button.classList.add("diary-quick-food");favouriteRoot.append(button);}$("diary-recent-section").hidden=recent.length===0;$("diary-favourite-section").hidden=favourites.length===0;}
function renderFoodOptions(){const query=$("entry-food-search").value.trim();fillFoodSelect("entry-food",true,query,"all");$("entry-food-results-wrap").hidden=!query;$("entry-food-results-status").textContent=query&&$("entry-food").options.length<2?t("noFoodMatches"):"";renderDiaryQuickFoods();fillFoodSelect("inventory-food",false,$("inventory-food-search").value,$("inventory-food-category").value);const selected=resolveDiaryFood($("entry-food").value);if(selected)populateQuantityUnits($("entry-unit"),selected);const stock=foods.find(f=>f.id===$("inventory-food").value);if(stock)populateQuantityUnits($("inventory-unit"),stock);}
function setEntryDefaultAmount(food,unit=$("entry-unit").value){$("entry-amount").value=String(defaultDiaryAmount(unit));}
function populateQuantityUnits(select,food,selected){const current=selected??select.value;select.replaceChildren();for(const item of foodQuantityUnits(food)){const option=document.createElement("option");option.value=item.value;option.textContent=item.value==="g"&&item.label==="g (net)"?t("gramsNet"):item.value==="g"&&item.label==="g (drained)"?t("gramsDrained"):item.label;select.append(option);}if([...select.options].some(o=>o.value===current))select.value=current;}
function populatePreparationQuantityUnits(select,food,profileId,selected){populateQuantityUnits(select,food,selected);const profile=getPreparationProfiles(food).find(item=>item.id===profileId);for(const portion of profile?.portions??[]){if([...select.options].some(option=>option.value===portion.unit))continue;const option=document.createElement("option");option.value=portion.unit;option.textContent=portion.name;select.append(option);}if([...select.options].some(option=>option.value===selected))select.value=selected;}
function actionButton(label,fn,secondary=true){const b=document.createElement("button");b.type="button";b.textContent=label;if(secondary)b.className="secondary";b.addEventListener("click",fn);return b;}
function renderFoods(){
 const root=$("food-list");root.replaceChildren();
 const allFoods=foods.filter(food=>food.sourceType!=="recipe");
 if(!allFoods.length){root.textContent=t("foodEmpty");return;}
 const query=$("food-list-search").value.trim().toLocaleLowerCase(locale),category=$("food-list-category").value||"all",favouritesOnly=$("food-list-favourites").value==="favourites";
 const matching=allFoods.filter(food=>(!query||food.name.toLocaleLowerCase(locale).includes(query))&&(category==="all"||(food.category||"other")===category)&&(!favouritesOnly||food.favorite===true));
 if(!matching.length){root.textContent=t("noFoodMatches");return;}
 const categoryName=f=>t("category_"+(f.category||"other")),byName=(a,b)=>a.name.localeCompare(b.name,locale,{sensitivity:"base"}),recentIndex=id=>{const i=recentFoods.indexOf(id);return i<0?Number.MAX_SAFE_INTEGER:i;};
 const sort=$("food-sort").value;
 const ordered=[...matching].sort((a,b)=>{
  if(sort==="category")return categoryName(a).localeCompare(categoryName(b),locale,{sensitivity:"base"})||byName(a,b);
  if(sort==="recent")return recentIndex(a.id)-recentIndex(b.id)||byName(a,b);
  if(sort==="name")return byName(a,b);
  return Number(b.favorite===true)-Number(a.favorite===true)||byName(a,b);
 });
 let activeCategory=null;
 for(const f of ordered){
  const category=f.category||"other",categoryNameText=t("category_"+category);
  if(sort==="category"&&categoryNameText!==activeCategory){activeCategory=categoryNameText;const heading=document.createElement("h3");heading.className="food-category-heading";heading.textContent=categoryNameText;root.append(heading);}
  const row=document.createElement("article");row.className="entry library-item";
  const info=document.createElement("div"),name=document.createElement("strong");name.textContent=f.name;
  const categoryLabel=document.createElement("p");categoryLabel.className="food-category-label";categoryLabel.textContent=categoryNameText;
  const profiles=getPreparationProfiles(f),defaultProfile=profiles.find(profile=>profile.isDefault)||profiles[0],profileNutrients=defaultProfile?.nutrients??{},reference=defaultProfile?.reference??{quantity:f.baseQuantity??100,unit:f.unit??"g"};
  const nutritionSummary=document.createElement("p");nutritionSummary.className="food-nutrition-summary";
  nutritionSummary.textContent=profiles.map(profile=>{
   const values=profile.nutrients??{},basis=profile.reference??reference,parts=[["P",values.protein],["F",values.fat],["C",values.carbs],[t("fiber"),values.fiber]].filter(([,value])=>value!=null).map(([label,value])=>label+" "+fmt(value,1)+" g");
   if(values.energy!=null)parts.push(fmt(values.energy,0)+" kcal");
   const profileLabel=(profile.isDefault?t("preparationDefaultPrefix"):"")+profile.name;
   return profileLabel+" — "+(parts.length?parts.join(" · "):t("nutritionNotEntered"))+" / "+fmt(basis.quantity,3)+" "+unitName(basis.unit,f.customUnit);
  }).join("\n");
  const details=document.createElement("details");details.className="library-item-details";const summaryLabel=document.createElement("summary");summaryLabel.textContent=t("viewDetails");
  const vals=document.createElement("p");vals.textContent=[`P ${fmt(profileNutrients.protein)}`,`F ${fmt(profileNutrients.fat)}`,`${t("declaredCarbs")} ${fmt(profileNutrients.carbs)} (${t("carbConvention_"+(profileNutrients.carbConvention??"eu"))})`,`${t("fiber")} ${fmt(profileNutrients.fiber)}`,`${fmt(profileNutrients.energy)} kcal`].join(" · ")+` / ${fmt(reference.quantity,3)} ${unitName(reference.unit,f.customUnit)}`;
  const c=checkEnergy({...profileNutrients,baseQuantity:reference.quantity}),check=document.createElement("p");check.textContent=c.status==="estimate-only"?t("energyEstimateLibrary").replace("{value}",fmt(c.estimate,1)):t(c.status==="review"?"energyReview":c.status==="consistent"?"energyOK":"energyUnknown");
  const packageNote=document.createElement("p");if(f.packageInfo){const p=f.packageInfo;packageNote.textContent=[p.grossWeight!=null?t("grossShort")+" "+fmt(p.grossWeight,3)+" g":null,p.netWeight!=null?t("netShort")+" "+fmt(p.netWeight,3)+" g":null,p.drainedWeight!=null?t("drainedShort")+" "+fmt(p.drainedWeight,3)+" g":null].filter(Boolean).join(" · ")+(p.nutritionBasis?" · "+t("nutritionBasis")+": "+t(p.nutritionBasis==="drained"?"drainedContents":"netContents"):"");}
  const note=document.createElement("p");note.textContent=f.note??"";
  details.append(summaryLabel,vals,check,packageNote,note);info.append(name,categoryLabel,nutritionSummary,details);
  const buttons=document.createElement("div");buttons.className="entry-actions";
  const favourite=document.createElement("button");favourite.type="button";favourite.className="secondary favourite-toggle";favourite.textContent=f.favorite===true?"★":"☆";favourite.setAttribute("aria-label",t(f.favorite===true?"removeFavourite":"addFavourite"));favourite.setAttribute("aria-pressed",String(f.favorite===true));favourite.title=t(f.favorite===true?"removeFavourite":"addFavourite");
  favourite.addEventListener("click",async()=>{favourite.disabled=true;try{await storeRequest(db,"foods","readwrite","put",{...f,favorite:f.favorite!==true,updatedAt:new Date().toISOString()});await refresh();}catch(error){favourite.disabled=false;alert(error.message);}});
  buttons.append(favourite,actionButton(t("edit"),()=>editFood(f.id)),actionButton(t("duplicateFood"),()=>duplicateFood(f.id)),actionButton(t("delete"),async()=>{if(entries.some(e=>e.foodId===f.id)||inventory.some(x=>x.foodId===f.id)||recipes.some(r=>r.ingredients.some(i=>i.foodId===f.id))){alert(t("foodInUse"));return;}if(!confirmDelete())return;await storeRequest(db,"foods","readwrite","delete",f.id);await refresh();}));
  row.append(info,buttons);root.append(row);
 }
}
function renderFoodConsolidationControls(){
 const sourceSelect=$("food-consolidation-source"),targetSelect=$("food-consolidation-target");
 if(!sourceSelect||!targetSelect)return;
 const priorSource=sourceSelect.value,priorTarget=targetSelect.value;
 const option=(value,label)=>{const item=document.createElement("option");item.value=value;item.textContent=label;return item;};
 sourceSelect.replaceChildren(option("",t("selectFood")));
 for(const food of foods.filter(item=>item.sourceType!=="recipe").sort((a,b)=>a.name.localeCompare(b.name,locale)))sourceSelect.append(option(food.id,food.name+" ("+unitName(food.unit,food.customUnit)+")"));
 sourceSelect.value=foods.some(food=>food.id===priorSource)?priorSource:"";
 targetSelect.replaceChildren(option("",t("selectFood")));
 for(const food of foods.filter(item=>item.sourceType!=="recipe"&&item.id!==sourceSelect.value).sort((a,b)=>a.name.localeCompare(b.name,locale)))targetSelect.append(option(food.id,food.name+" ("+unitName(food.unit,food.customUnit)+")"));
 targetSelect.value=foods.some(food=>food.id===priorTarget&&food.id!==sourceSelect.value)?priorTarget:"";
 updateFoodConsolidationPreview();
}
function updateFoodConsolidationPreview(){
 const source=foods.find(food=>food.id===$("food-consolidation-source").value),target=foods.find(food=>food.id===$("food-consolidation-target").value),button=$("food-consolidation-submit"),statusText=$("food-consolidation-status");
 if(!source||!target){statusText.textContent=t("foodConsolidationChoose");button.disabled=true;return;}
 if(!$("food-form").hidden){statusText.textContent=t("foodConsolidationCloseEditor");button.disabled=true;return;}
 const reason=foodConsolidationBlockReason(source,target);
 if(reason){statusText.textContent=t(reason);button.disabled=true;return;}
 const profileCount=getPreparationProfiles(source).length,entryCount=entries.filter(item=>item.foodId===source.id).length,inventoryCount=inventory.filter(item=>item.foodId===source.id).length,recipeCount=recipes.reduce((sum,recipe)=>sum+(recipe.ingredients??[]).filter(item=>item.foodId===source.id).length,0);
 statusText.textContent=t("foodConsolidationPreview").replace("{entries}",entryCount).replace("{inventory}",inventoryCount).replace("{recipes}",recipeCount).replace("{profiles}",profileCount);
 button.disabled=false;
}
async function runFoodConsolidation(){
  const source=foods.find(food=>food.id===$("food-consolidation-source").value),target=foods.find(food=>food.id===$("food-consolidation-target").value);
  if(!source||!target)return;
  if(!$("food-form").hidden){$("food-consolidation-status").textContent=t("foodConsolidationCloseEditor");return;}
  const reason=foodConsolidationBlockReason(source,target);
  if(reason){$("food-consolidation-status").textContent=t(reason);return;}
  const button=$("food-consolidation-submit");button.disabled=true;
  try{
   await exportJsonBackup();
   const result=await consolidateFoodRecords(db,{sourceId:source.id,targetId:target.id,sourceDefaultName:source.name,sourceProfiles:getPreparationProfiles(source),targetProfiles:getPreparationProfiles(target)});
   try{
    const saved=JSON.parse(localStorage.getItem("nutrition-last-preparation-by-food")||"{}");
    if(saved[source.id]&&result.profileMap[saved[source.id]]&&!saved[target.id])saved[target.id]=result.profileMap[saved[source.id]];
    delete saved[source.id];localStorage.setItem("nutrition-last-preparation-by-food",JSON.stringify(saved));
    recentFoods=[...new Set(recentFoods.map(id=>id===source.id?target.id:id))].slice(0,12);localStorage.setItem("nutrition-recent-foods",JSON.stringify(recentFoods));
    const legacy=JSON.parse(localStorage.getItem("nutrition-favourite-foods")||"[]");
    if(Array.isArray(legacy)){localStorage.setItem("nutrition-favourite-foods",JSON.stringify([...new Set(legacy.map(id=>id===source.id?target.id:id))]));legacyFavouriteFoodIds=new Set(legacyFavouriteFoodIds.has(source.id)?[...legacyFavouriteFoodIds].filter(id=>id!==source.id).concat(target.id):[...legacyFavouriteFoodIds]);}
   }catch{}
   await refresh();
   status(t("foodConsolidationDone").replace("{source}",result.foodName).replace("{target}",target.name));
  }catch(error){button.disabled=false;$("food-consolidation-status").textContent=t("foodConsolidationError")+error.message;}
}
function showFoodForm(open){$("food-form").hidden=!open;$("food-add-toggle").textContent=open?t("closeFoodForm"):t("addNewFood");$("food-add-toggle").setAttribute("aria-expanded",String(open));if(open)$("food-form").scrollIntoView({behavior:"smooth",block:"start"});updateFoodConsolidationPreview();}
function normalizeFoodName(name){return String(name??"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase();}
function findFoodNameDuplicate(name,excludeId=""){const normalized=normalizeFoodName(name);if(!normalized)return null;return foods.find(food=>food.id!==excludeId&&normalizeFoodName(food.name)===normalized)||null;}
function updateFoodDuplicateWarning(){
 const warning=$("food-duplicate-warning"),duplicate=findFoodNameDuplicate($("food-name").value,$("food-id").value);
 warning.hidden=!duplicate;
 if(!duplicate){delete warning.dataset.foodId;return null;}
 warning.dataset.foodId=duplicate.id;
 $("food-duplicate-title").textContent=t("foodDuplicateTitle");
 $("food-duplicate-body").textContent=t("foodDuplicateBody");
 $("food-duplicate-existing-name").textContent=duplicate.name;
 $("food-duplicate-open").textContent=t("foodDuplicateExisting");
 $("food-duplicate-rename").textContent=t("foodDuplicateRename");
 return duplicate;
}
function preparationNutrientsFromForm(){const energyInput=numberOrNull($("food-energy").value),energyUnit=$("food-energy-unit").value;return {protein:numberOrNull($("food-protein").value),fat:numberOrNull($("food-fat").value),carbs:numberOrNull($("food-carbs").value),fiber:numberOrNull($("food-fiber").value),carbConvention:$("food-carb-convention").value,energy:energyInput===null?null:(energyUnit==="kJ"?energyInput/4.184:energyInput)};}
function saveActivePreparationDraft(){const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(!profile)return;if(profile.isDefault)profile.name=t("preparationDefaultName");else profile.name=$("food-preparation-name").value.trim()||profile.name;profile.reference={quantity:Number($("food-base").value),unit:$("food-unit").value==="custom"?"custom":$("food-unit").value,weightBasis:$("food-unit").value==="ml"?"volume":"edible"};profile.nutrients=preparationNutrientsFromForm();profile.portions=[...$("preparation-portions").querySelectorAll(".preparation-portion-row")].flatMap(row=>{const name=row.querySelector(".preparation-portion-name").value.trim(),edibleQuantity=numberOrNull(row.querySelector(".preparation-portion-amount").value);if(!name&&edibleQuantity===null)return [];return [{id:row.dataset.portionId||uid(),name,unit:name,quantity:1,edibleQuantity,edibleUnit:profile.reference.unit}];});if($("preparation-yield-enabled").checked){if(profile.reference.unit!=="g")throw new Error(t("preparationYieldRequiresGrams"));profile.yieldConversion={inputBasis:"gross",outputBasis:"edible",inputUnit:"g",outputUnit:"g",factor:Number($("preparation-yield-factor").value),method:$("preparation-yield-method").value.trim()};}else profile.yieldConversion=null;}
function loadPreparationDraft(id){const profile=foodPreparationDrafts.find(item=>item.id===id);if(!profile)return;activeFoodPreparationId=id;refreshPreparationSelector();$("food-preparation-name").value=profile.isDefault?t("preparationDefaultName"):profile.name;$("food-preparation-name").readOnly=profile.isDefault;$("food-preparation-name").setAttribute("aria-readonly",String(profile.isDefault));$("preparation-add").textContent=t("preparationAdd");$("food-preparation-select").disabled=false;$("food-base").value=profile.reference?.quantity??100;$("food-protein").value=profile.nutrients?.protein??"";$("food-fat").value=profile.nutrients?.fat??"";$("food-carbs").value=profile.nutrients?.carbs??"";$("food-fiber").value=profile.nutrients?.fiber??"";$("food-carb-convention").value=profile.nutrients?.carbConvention??"eu";$("food-energy").value=profile.nutrients?.energy??"";$("food-energy-unit").value="kcal";$("food-preparation-select").value=id;$("preparation-remove").disabled=profile.isDefault===true;const yieldConfig=profile.yieldConversion??null;$("preparation-yield-enabled").checked=Boolean(yieldConfig);$("preparation-yield-enabled").disabled=profile.reference?.unit!=="g";$("preparation-yield-fields").hidden=!yieldConfig;$("preparation-yield-factor").value=yieldConfig?.factor??"";$("preparation-yield-method").value=yieldConfig?.method??"";renderPreparationPortions(profile);updateFoodNutritionStatus(profile);}
function updateFoodNutrientMassValidity(){
 const nutrients=preparationNutrientsFromForm(),base=Number($("food-base").value),unit=$("food-unit").value;
 const invalid=nutrientMassExceedsBasis(nutrients,base,unit),message=invalid?t("nutrientMassError"):"";
 $("food-protein").setCustomValidity(message);$("food-fat").setCustomValidity(message);$("food-carbs").setCustomValidity(message);$("food-fiber").setCustomValidity(message);
 $("food-nutrient-validation").textContent=message;
 $("food-nutrient-validation").classList.toggle("warning",invalid);
 return invalid;
}
function updateFoodEnergyEstimate(profile){
 const nutrients=preparationNutrientsFromForm(),base=Number($("food-base").value)||100;
 const beverageInfo=$("food-is-beverage").checked?{volumeMlPerFoodUnit:numberOrNull($("food-beverage-volume").value),alcoholABV:numberOrNull($("food-beverage-abv").value)}:null;
 const alcoholGrams=beverageInfo?.volumeMlPerFoodUnit>0&&beverageInfo?.alcoholABV>0?base*beverageInfo.volumeMlPerFoodUnit*beverageInfo.alcoholABV/100*0.789:0;
 const output=$("food-energy-estimate");
 if(updateFoodNutrientMassValidity()){output.textContent=t("nutrientMassError");output.classList.add("warning");return;}
 const estimate=estimateEnergy({...nutrients,alcoholGrams}),declared=nutrients.energy;
 if(estimate===null){output.textContent=t("energyEstimateUnavailable");output.classList.add("warning");return;}
 const estimateText=fmt(estimate,1)+" kcal ("+fmt(estimate*4.184,0)+" kJ)";
 if(declared==null){output.textContent=t("energyEstimateFallback").replace("{value}",estimateText);output.classList.remove("warning");return;}
 const difference=declared-estimate,limit=Math.max(10,Math.abs(declared)*0.075);
 output.textContent=t(Math.abs(difference)<=limit?"energyEstimateConsistent":"energyEstimateReview").replace("{value}",estimateText).replace("{difference}",fmt(Math.abs(difference),1)+" kcal");
 output.classList.toggle("warning",Math.abs(difference)>limit);
}
function updateFoodNutritionStatus(profile){
 const values=profile?.nutrients??{},base=Number($("food-base").value)||100;
 const beverageInfo=$("food-is-beverage").checked?{volumeMlPerFoodUnit:numberOrNull($("food-beverage-volume").value),alcoholABV:numberOrNull($("food-beverage-abv").value)}:null;
 const alcoholGrams=beverageInfo?.volumeMlPerFoodUnit>0&&beverageInfo?.alcoholABV>0?base*beverageInfo.volumeMlPerFoodUnit*beverageInfo.alcoholABV/100*0.789:0;
 const massInvalid=nutrientMassExceedsBasis(values,base,$("food-unit").value);
 const estimated=!massInvalid&&estimateEnergy({...values,alcoholGrams})!==null;
 const hasEnergy=values.energy!==null&&values.energy!==undefined&&values.energy!=="";
 const known=["protein","fat","carbs"].filter(key=>values[key]!==null&&values[key]!==undefined&&values[key]!=="").length+(hasEnergy||estimated?1:0);
 const complete=known===4;
 $("food-nutrition-status").textContent=complete?t("nutritionDataComplete"):t("nutritionDataIncomplete")+" ("+known+"/4)";
 $("food-nutrition-status").classList.toggle("warning",!complete);updateFoodEnergyEstimate(profile);
}
function refreshPreparationSelector(){const select=$("food-preparation-select"),selected=activeFoodPreparationId,tiles=$("preparation-profile-tiles");select.replaceChildren();tiles.replaceChildren();for(const profile of foodPreparationDrafts){const option=document.createElement("option");option.value=profile.id;option.textContent=profile.isDefault?t("preparationDefaultName"):profile.name;select.append(option);const tile=document.createElement("button");tile.type="button";tile.className="preparation-tile";tile.textContent=profile.isDefault?t("preparationDefaultName"):profile.name||t("preparationNewName");tile.setAttribute("aria-pressed",String(profile.id===selected));tile.addEventListener("click",()=>{saveActivePreparationDraft();loadPreparationDraft(profile.id);$("preparation-add-panel").hidden=true;$("preparation-add").setAttribute("aria-expanded","false");});tiles.append(tile);}if(selected&&foodPreparationDrafts.some(p=>p.id===selected))select.value=selected;const active=foodPreparationDrafts.find(p=>p.id===selected);$("preparation-remove").disabled=!selected||active?.isDefault===true;$("preparation-name-wrap").hidden=!active||active.isDefault===true;$("preparation-restore-default").hidden=!active||active.isDefault===true;}
function renderPreparationPortions(profile){const root=$("preparation-portions");root.replaceChildren();for(const portion of profile.portions??[]){const row=document.createElement("div");row.className="preparation-portion-row";row.dataset.portionId=portion.id||uid();const nameLabel=document.createElement("label"),nameText=document.createElement("span"),name=document.createElement("input");nameText.textContent=t("portionVariantName");name.value=portion.name??portion.unit??"";name.required=true;name.maxLength=60;name.className="preparation-portion-name";name.setAttribute("aria-label",t("portionVariantName"));nameLabel.append(nameText,name);const amountLabel=document.createElement("label"),amountText=document.createElement("span"),amount=document.createElement("input");amountText.textContent=t("portionVariantEquivalent")+" ("+unitName(profile.reference?.unit??"g",$("food-custom-unit").value)+")";amount.type="number";amount.min="0.001";amount.step="any";amount.value=portion.edibleQuantity??"";amount.required=true;amount.className="preparation-portion-amount";amount.setAttribute("aria-label",amountText.textContent);amountLabel.append(amountText,amount);const remove=actionButton(t("remove"),()=>{row.remove();saveActivePreparationDraft();});remove.setAttribute("aria-label",t("removePortionVariant"));row.append(nameLabel,amountLabel,remove);root.append(row);}}
function initialiseFoodPreparations(food){foodPreparationDrafts=getPreparationProfiles(food).map(profile=>({...profile,name:profile.isDefault?t("preparationDefaultName"):profile.name,reference:{...profile.reference},nutrients:{...profile.nutrients},portions:(profile.portions??[]).map(p=>({...p})),yieldConversion:profile.yieldConversion?{...profile.yieldConversion}:null}));activeFoodPreparationId=foodPreparationDrafts.find(p=>p.isDefault)?.id??foodPreparationDrafts[0]?.id;refreshPreparationSelector();if(activeFoodPreparationId)loadPreparationDraft(activeFoodPreparationId);renderPreparationPresetOptions();}

function renderPreparationPresetOptions(){
 const select=$("preparation-preset-select"),root=$("preparation-preset-tiles");if(!select||!root)return;
 const presets=getPreparationPresets({name:$("food-name").value,category:$("food-category").value}),previous=select.value;select.replaceChildren();root.replaceChildren();
 for(const preset of presets){const option=document.createElement("option");option.value=preset.id;option.textContent=t(preset.nameKey);select.append(option);const tile=document.createElement("button");tile.type="button";tile.className="preparation-tile";tile.textContent=t(preset.nameKey);tile.addEventListener("click",()=>addPreparationPreset(preset.id));root.append(tile);}
 if(presets.some(preset=>preset.id===previous))select.value=previous;
 $("preparation-preset-help").textContent=presets.length?t("preparationPresetHelp"):t("preparationPresetNone");
}
function selectedPreparationPreset(){const presets=getPreparationPresets({name:$("food-name").value,category:$("food-category").value});return presets.find(preset=>preset.id===$("preparation-preset-select").value)||null;}
function syncPreparationPresetName(){
 const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId),preset=selectedPreparationPreset();
 if(!profile||profile.isDefault||!preset)return;
 profile.name=t(preset.nameKey);$("food-preparation-name").value=profile.name;
 refreshPreparationSelector();$("food-preparation-select").value=profile.id;
}
function applyPreparationPreset(){
 saveActivePreparationDraft();const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId),preset=selectedPreparationPreset();if(!profile||!preset)return;
 if(!profile.isDefault)profile.name=t(preset.nameKey);profile.preparation=structuredClone(preset.preparation);profile.presetId=preset.id;
 refreshPreparationSelector();loadPreparationDraft(profile.id);if(profile.isDefault)status(t("preparationPresetAppliedDefault"));
}
function createPreparationProfile(name,preparation={},presetId=null){
 saveActivePreparationDraft();const current=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(!current)return;
 const profile={id:uid(),name,isDefault:false,isLegacy:false,presetId,preparation:structuredClone(preparation),reference:{...current.reference},nutrients:{protein:null,fat:null,carbs:null,fiber:null,energy:null,carbConvention:current.nutrients?.carbConvention??"eu"},portions:[],yieldConversion:null};
 foodPreparationDrafts.push(profile);refreshPreparationSelector();loadPreparationDraft(profile.id);$("preparation-add-panel").hidden=true;$("preparation-add").setAttribute("aria-expanded","false");$("preparation-custom-description").value="";status(t("preparationProfileCreated").replace("{name}",name));
}
function addPreparationPreset(presetId){const preset=getPreparationPresets({name:$("food-name").value,category:$("food-category").value}).find(item=>item.id===presetId);if(preset)createPreparationProfile(t(preset.nameKey),preset.preparation,preset.id);}

function updateBeverageVolumeDefault(unit,enabled){const input=$("food-beverage-volume"),suggested=defaultBeverageVolumePerFoodUnit(unit);if(suggested===null){if(input.dataset.autoDefault==="true"){input.value="";delete input.dataset.autoDefault;}return;}if(enabled&&!input.value){input.value=String(suggested);input.dataset.autoDefault="true";}}
function editFood(id){const f=foods.find(x=>x.id===id);if(!f)return;delete $("food-beverage-volume").dataset.autoDefault;showFoodForm(true);$("food-id").value=f.id;$("food-name").value=f.name;$("food-category").value=f.category||"other";$("food-unit").value=f.unit;$("food-custom-unit").value=f.customUnit??"";$("custom-unit-wrap").hidden=f.unit!=="custom";$("food-energy-unit").value="kcal";$("food-note").value=f.note??"";const p=f.packageInfo??{};$("food-gross").value=p.grossWeight??"";$("food-net").value=p.netWeight??"";$("food-drained").value=p.drainedWeight??"";$("food-nutrition-basis").value=p.nutritionBasis??"net";$("food-package-name").value=p.packageName??"";$("food-portions").value=p.portionsPerPackage??"";$("food-portion-name").value=p.portionName??"";$("food-portion-weight").value=p.portionWeight??"";const beverage=f.beverageInfo??null;$("food-is-beverage").checked=Boolean(beverage);$("food-beverage-fields").hidden=!beverage;$("food-beverage-volume").value=beverage?.volumeMlPerFoodUnit??"";$("food-beverage-abv").value=beverage?.alcoholABV??"";initialiseFoodPreparations(f);$("food-cancel").hidden=false;updateFoodDuplicateWarning();$("food-name").focus();}
function duplicateFood(id){const f=foods.find(item=>item.id===id);if(!f)return;editFood(id);$("food-id").value="";$("food-name").value=f.name+" ("+t("copySuffix")+")";updateFoodDuplicateWarning();$("food-name").focus();}
function resetFood(){$("food-form").reset();delete $("food-beverage-volume").dataset.autoDefault;$("food-id").value="";$("food-category").value="other";$("food-base").value="100";$("food-energy-unit").value="kcal";$("food-carb-convention").value="eu";$("food-nutrition-basis").value="net";$("food-package-name").value="";$("food-portion-name").value="";$("custom-unit-wrap").hidden=true;foodPreparationDrafts=[{id:"default",name:t("preparationDefaultName"),isDefault:true,isLegacy:true,preparation:{},reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:null,fat:null,carbs:null,fiber:null,energy:null,carbConvention:"eu"},portions:[],yieldConversion:null}];activeFoodPreparationId="default";$("food-is-beverage").checked=false;$("food-beverage-fields").hidden=true;$("food-beverage-volume").value="";$("food-beverage-abv").value="";$("preparation-yield-enabled").checked=false;$("preparation-yield-enabled").disabled=false;$("preparation-yield-fields").hidden=true;$("preparation-yield-factor").value="";$("preparation-yield-method").value="";refreshPreparationSelector();loadPreparationDraft("default");renderPreparationPresetOptions();$("food-cancel").hidden=true;updateFoodDuplicateWarning();showFoodForm(false);}
function populateRecipePreparationOptions(select,food,selectedId=null,unitSelect=null){select.replaceChildren();if(!food){select.hidden=true;return;}const profiles=getPreparationProfiles(food);for(const profile of profiles){const option=document.createElement("option");option.value=profile.id;option.textContent=(profile.isDefault?t("preparationDefaultPrefix"):"")+profile.name;select.append(option);}const chosen=profiles.find(profile=>profile.id===selectedId)||profiles.find(profile=>profile.isDefault)||profiles[0];if(chosen){select.value=chosen.id;if(unitSelect)populatePreparationQuantityUnits(unitSelect,food,chosen.id,unitSelect.value);}select.hidden=profiles.length<2;}
function refreshRecipeIngredientOptions(){
 const query=$("recipe-food-search").value.trim().toLocaleLowerCase(locale),category=$("recipe-food-category").value;
 for(const row of $("recipe-ingredients").querySelectorAll(".recipe-ingredient-row")){
  const select=row.querySelector(".recipe-food-select"),unit=row.querySelector(".recipe-unit-select"),selectedFoodId=select.value,selectedUnit=unit.value,preparation=row.querySelector(".recipe-preparation-select"),selectedPreparation=preparation.value;
  const blank=document.createElement("option");blank.value="";blank.textContent=t("selectFood");select.replaceChildren(blank);
  for(const food of filteredFoods(query,category)){const option=document.createElement("option");option.value=food.id;option.textContent=food.name+" ("+unitName(food.unit,food.customUnit)+")";select.append(option);}
  if(selectedFoodId&&foods.some(food=>food.id===selectedFoodId)&&![...select.options].some(option=>option.value===selectedFoodId)){const selected=foods.find(food=>food.id===selectedFoodId),option=document.createElement("option");option.value=selected.id;option.textContent=selected.name+" ("+unitName(selected.unit,selected.customUnit)+")";option.hidden=true;select.append(option);}select.value=foods.some(food=>food.id===selectedFoodId)?selectedFoodId:"";
  const food=foods.find(item=>item.id===select.value);if(food){populateQuantityUnits(unit,food,selectedUnit);populateRecipePreparationOptions(preparation,food,selectedPreparation,unit);}else{unit.replaceChildren();populateRecipePreparationOptions(preparation,null);}
 }
}
function addRecipeIngredientRow(ingredient={}){
 const row=document.createElement("div");row.className="recipe-ingredient-row";
 const select=document.createElement("select");select.className="recipe-food-select";select.setAttribute("aria-label",t("food"));select.required=true;
 const blank=document.createElement("option");blank.value="";blank.textContent=t("selectFood");select.append(blank);
 for(const food of filteredFoods($("recipe-food-search").value,$("recipe-food-category").value)){const option=document.createElement("option");option.value=food.id;option.textContent=food.name+" ("+unitName(food.unit,food.customUnit)+")";select.append(option);}
 select.value=ingredient.foodId??"";
 const preparation=document.createElement("select");preparation.className="recipe-preparation-select";preparation.setAttribute("aria-label",t("preparationSelect"));
 const amount=document.createElement("input");amount.type="text";amount.inputMode="decimal";amount.pattern="(?:[0-9]+(?:[.,][0-9]{0,3})?|[.,][0-9]{1,3})";amount.maxLength=12;amount.value=ingredient.amount??"1";amount.required=true;amount.setAttribute("aria-label",t("amount"));amount.addEventListener("input",()=>constrainDecimalInput(amount));
 const unit=document.createElement("select");unit.className="recipe-unit-select";unit.setAttribute("aria-label",t("unit"));
 const setDefaultAmount=()=>{const food=foods.find(f=>f.id===select.value);amount.value=String(food?defaultFoodQuantity(food,unit.value):"1");};
 const syncPreparation=()=>{const food=foods.find(f=>f.id===select.value);populateRecipePreparationOptions(preparation,food,ingredient.preparationId??null,unit);};
 const syncUnits=()=>{const food=foods.find(f=>f.id===select.value);if(food)populateQuantityUnits(unit,food,ingredient.unit);else unit.replaceChildren();syncPreparation();};
 select.addEventListener("change",()=>{syncUnits();setDefaultAmount();});
 preparation.addEventListener("change",()=>{const food=foods.find(item=>item.id===select.value);if(food)populatePreparationQuantityUnits(unit,food,preparation.value,unit.value);setDefaultAmount();});
 unit.addEventListener("change",setDefaultAmount);
 syncUnits();syncPreparation();if(ingredient.amount==null)setDefaultAmount();
 const remove=actionButton(t("remove"),()=>{if(confirmDelete())row.remove();});remove.setAttribute("aria-label",t("removeIngredient"));
 row.append(select,preparation,amount,unit,remove);$("recipe-ingredients").append(row);
}
function recipeNutrients(recipe){return calculateRecipeNutrients(recipe,foods);}
function renderRecipes(){
 const root=$("recipe-list");root.replaceChildren();
 if(!recipes.length){root.textContent=t("recipeEmpty");return;}
 const query=$("recipe-list-search").value.trim().toLocaleLowerCase(locale),favouritesOnly=$("recipe-list-favourites").value==="favourites";
 const matching=recipes.filter(recipe=>{const searchable=[recipe.name,recipe.description,...recipe.ingredients.map(item=>item.componentType==="direct-beverage"?t("beverage_"+item.beverageKind):foods.find(food=>food.id===item.foodId)?.name||"")].join(" ").toLocaleLowerCase(locale);return(!query||searchable.includes(query))&&(!favouritesOnly||recipe.favorite===true);});
 if(!matching.length){root.textContent=t("noCombinationMatches");return;}
 const sort=$("recipe-sort").value;
 const ordered=[...matching].sort((a,b)=>sort==="name"?a.name.localeCompare(b.name,locale):Number(b.favorite===true)-Number(a.favorite===true)||a.name.localeCompare(b.name,locale));
 for(const recipe of ordered){
  const nutrients=recipeNutrients(recipe),row=document.createElement("article");row.className="entry library-item";
  const info=document.createElement("div"),title=document.createElement("strong");title.textContent=recipe.name;
  const details=document.createElement("details");details.className="library-item-details";const detailLabel=document.createElement("summary");detailLabel.textContent=t("viewDetails");
  const summary=document.createElement("p");summary.textContent=t("perServing")+": "+["protein","fat","carbs","fiber","energy"].map(k=>t(k)+" "+fmt(nutrients[k])+(k==="energy"?" kcal":" g")).join(" · ");
  const ingredients=document.createElement("p");ingredients.textContent=recipe.ingredients.map(i=>{if(i.componentType==="direct-beverage")return t("beverage_"+i.beverageKind)+" × "+fmt(i.amount,0)+" ml";const f=foods.find(x=>x.id===i.foodId);const profile=f?getPreparationProfiles(f).find(p=>p.id===i.preparationId):null;return(f?.name??t("unknown"))+(profile?" · "+profile.name:"")+" × "+fmt(i.amount,3)+" "+(i.unit??(f?unitName(f.unit,f.customUnit):""));}).join(" · ");
  const description=document.createElement("p");description.textContent=recipe.description||"";
  details.append(detailLabel,summary,ingredients,description);info.append(title,details);
  const buttons=document.createElement("div");buttons.className="entry-actions";
  const favourite=document.createElement("button");favourite.type="button";favourite.className="secondary favourite-toggle";favourite.textContent=recipe.favorite===true?"★":"☆";favourite.setAttribute("aria-label",t(recipe.favorite===true?"removeFavourite":"addFavourite"));favourite.setAttribute("aria-pressed",String(recipe.favorite===true));favourite.title=t(recipe.favorite===true?"removeFavourite":"addFavourite");
  favourite.addEventListener("click",async()=>{favourite.disabled=true;try{await storeRequest(db,"recipes","readwrite","put",{...recipe,favorite:recipe.favorite!==true,updatedAt:new Date().toISOString()});await refresh();}catch(error){favourite.disabled=false;alert(error.message);}});
  buttons.append(favourite,actionButton(t("logServing"),()=>logRecipe(recipe.id)),actionButton(t("edit"),()=>editRecipe(recipe.id)),actionButton(t("delete"),async()=>{if(!confirmDelete())return;await storeRequest(db,"recipes","readwrite","delete",recipe.id);const syntheticId="recipe-"+recipe.id;if(!entries.some(e=>e.foodId===syntheticId)&&!recipes.some(other=>other.id!==recipe.id&&other.ingredients.some(i=>i.foodId===syntheticId)))await storeRequest(db,"foods","readwrite","delete",syntheticId);await refresh();}));
  row.append(info,buttons);root.append(row);
 }
}
function showRecipeForm(open){$("recipe-form").hidden=!open;$("recipe-add-toggle").textContent=open?t("closeForm"):t("addRecipe");$("recipe-add-toggle").setAttribute("aria-expanded",String(open));if(open)$("recipe-form").scrollIntoView({behavior:"smooth",block:"start"});}
function addRecipeBeverageRow(ingredient={}){const row=document.createElement("div");row.className="recipe-beverage-row";const kind=document.createElement("select");kind.className="recipe-beverage-kind";kind.setAttribute("aria-label",t("plainBeverage"));for(const value of ["water","tea","coffee"]){const option=document.createElement("option");option.value=value;option.textContent=t("beverage_"+value);kind.append(option);}kind.value=ingredient.beverageKind??"tea";const amount=document.createElement("input");amount.type="text";amount.inputMode="decimal";amount.pattern="(?:[0-9]+(?:[.,][0-9]{0,3})?|[.,][0-9]{1,3})";amount.maxLength=12;amount.value=ingredient.amount??"250";amount.required=true;amount.setAttribute("aria-label",t("amountMl"));amount.addEventListener("input",()=>constrainDecimalInput(amount));const unit=document.createElement("span");unit.textContent="ml";const remove=actionButton(t("remove"),()=>{if(confirmDelete())row.remove();});remove.setAttribute("aria-label",t("removeBeverageComponent"));row.append(kind,amount,unit,remove);$("recipe-ingredients").append(row);}
function editRecipe(id){
 const recipe=recipes.find(r=>r.id===id);if(!recipe)return;showRecipeForm(true);
 $("recipe-id").value=recipe.id;$("recipe-name").value=recipe.name;$("recipe-servings").value=recipe.servings;$("recipe-beverage-volume").value=recipe.beverageVolumeMlPerServing??"";$("recipe-description").value=recipe.description??"";
 $("recipe-ingredients").replaceChildren();for(const ingredient of recipe.ingredients){if(ingredient.componentType==="direct-beverage")addRecipeBeverageRow(ingredient);else addRecipeIngredientRow(ingredient);}
 $("recipe-submit").textContent=t("update");$("recipe-cancel").hidden=false;$("recipe-name").focus();
}
function resetRecipe(){
 $("recipe-form").reset();$("recipe-id").value="";$("recipe-servings").value="1";$("recipe-beverage-volume").value="";$("recipe-ingredients").replaceChildren();addRecipeIngredientRow();$("recipe-submit").textContent=t("saveRecipe");$("recipe-cancel").hidden=true;showRecipeForm(false);
}
async function logRecipe(id){
 const recipe=recipes.find(r=>r.id===id);if(!recipe)return;
 const food=recipeDiaryFood(recipe),nutrients=recipeNutrients(recipe),foodId=food.id,now=new Date(),date=dateKey(now),local=localDateTime(now),time=local.slice(11,16),zone=localDateTimeMetadata(local);
 const entry=validateEntry({id:uid(),foodId,foodName:recipe.name,amount:1,unit:"serving",customUnit:"",baseQuantity:1,sourceSnapshot:{baseQuantity:1,...nutrients,calculationVersion:1,combinationSnapshot:{recipeId:recipe.id,recipeName:recipe.name,servings:recipe.servings,ingredients:snapshotRecipeIngredients(recipe)},beverageSnapshot:calculateRecipeBeverage(recipe,foods)},date,time,...zone,meal:"other",note:t("recipeDiaryNote"),nutrients,createdAt:now.toISOString(),updatedAt:now.toISOString()});
 await storeRequest(db,"entries","readwrite","put",entry);await refresh();
 showTab("diary");$("diary-date").value=date;renderEntries();status(t("recipeLogged"));
}

function renderFluids(){
 const date=$("diary-date").value||dateKey(),day=fluids.filter(x=>x.date===date).sort((a,b)=>b.time.localeCompare(a.time)),foodBeverages=entries.filter(entry=>entry.date===date&&entry.sourceSnapshot?.beverageSnapshot).map(entry=>entry.sourceSnapshot.beverageSnapshot),contributions=[...day.map(fluidConsumptionContribution),...foodBeverages],stats=summarizeBeverageContributions(contributions),summary=$("fluid-summary"),alcoholSummary=$("alcohol-summary"),alcoholSection=$("alcohol-summary-section");summary.replaceChildren();alcoholSummary.replaceChildren();
 const volumeText=value=>fmt(value/1000,2)+" L";
 if(stats.beverageCount>0){for(const [label,value] of [[t("totalFluidsShort"),stats.totalVolumeMl],[t("nonAlcoholicFluidsShort"),stats.nonAlcoholicVolumeMl],[t("plainWaterShort"),stats.plainWaterMl]]){if(value===null||value===undefined||!Number.isFinite(value))continue;const box=document.createElement("div");box.className="metric";const name=document.createElement("span");name.textContent=label;const strong=document.createElement("strong");strong.textContent=volumeText(value);box.append(name,strong);summary.append(box);}}
 if(stats.ethanolGrams>0){for(const [label,value,unit] of [[t("ethanol"),stats.ethanolGrams," g"],[t("alcoholEnergy"),stats.alcoholEnergyKcal," kcal"]]){const box=document.createElement("div");box.className="metric";const name=document.createElement("span");name.textContent=label;const strong=document.createElement("strong");strong.textContent=fmt(value,1)+unit;box.append(name,strong);alcoholSummary.append(box);}}
 alcoholSection.hidden=alcoholSummary.querySelector(".metric")===null;
 if(hydrationTargetMl){const progress=document.createElement("p");progress.className="hint";progress.textContent=t("fluidTargetProgress").replace("{current}",fmt((stats.nonAlcoholicVolumeMl??0)/1000,2)).replace("{target}",fmt(hydrationTargetMl/1000,2));summary.append(progress);}summary.hidden=summary.querySelector(".metric")===null&&!hydrationTargetMl;
 const root=$("fluid-list");root.replaceChildren();if(!day.length){root.textContent=t("fluidEmpty");return;}
 for(const item of day){const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=item.time+" · "+t("beverage_"+item.kind)+" · "+fmt(item.amountMl,0)+" ml";const note=document.createElement("p");note.textContent=item.note||"";info.append(title,note);const actions=document.createElement("div");actions.className="entry-actions";actions.append(actionButton(t("edit"),()=>editFluid(item.id)),actionButton(t("delete"),async()=>{if(!confirmDelete())return;await storeRequest(db,"fluids","readwrite","delete",item.id);await refresh();}));row.append(info,actions);root.append(row);}
}
let lastSavedFluidId=null,fluidUndoTimer=null,fluidUndoExpiresAt=0;
function setFluidKind(kind){selectedFluidKind=kind;$("fluid-kind").value=kind;document.querySelectorAll(".fluid-choice").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.fluidKind===kind)));}
function setFluidVolume(amount){$("fluid-amount").value=String(amount);document.querySelectorAll("[data-fluid-volume]").forEach(button=>button.setAttribute("aria-pressed",String(Number(button.dataset.fluidVolume)===Number(amount))));}
function clearFluidUndo(){if(fluidUndoTimer){clearInterval(fluidUndoTimer);fluidUndoTimer=null;}lastSavedFluidId=null;fluidUndoExpiresAt=0;$("fluid-undo").hidden=true;}
function updateFluidUndoCountdown(){if(!lastSavedFluidId)return;const remaining=Math.max(0,Math.ceil((fluidUndoExpiresAt-Date.now())/1000));$("fluid-undo-button").textContent=t("undo")+" ("+remaining+"s)";$("fluid-undo-button").setAttribute("aria-label",t("undo")+" — "+remaining+" seconds remaining");if(remaining===0){clearFluidUndo();}}
function startFluidUndo(id){clearFluidUndo();lastSavedFluidId=id;fluidUndoExpiresAt=Date.now()+8000;$("fluid-undo").hidden=false;$("fluid-undo-message").textContent=t("fluidSaved");updateFluidUndoCountdown();fluidUndoTimer=setInterval(updateFluidUndoCountdown,250);}
function editFluid(id){const item=fluids.find(x=>x.id===id);if(!item)return;editingFluid=item;setFluidKind(item.kind);$("fluid-amount").value=String(item.amountMl);document.querySelectorAll("[data-fluid-volume]").forEach(button=>button.setAttribute("aria-pressed","false"));$("fluid-note").value=item.note||"";$("fluid-time").value=item.time;$("fluid-cancel").hidden=false;}
function resetFluid(){editingFluid=null;$("fluid-amount").value="";document.querySelectorAll("[data-fluid-volume]").forEach(button=>button.setAttribute("aria-pressed","false"));$("fluid-note").value="";$("fluid-time").value=localDateTime().slice(11,16);$("fluid-cancel").hidden=true;}
async function saveFluidEntry(){try{const wasEditing=Boolean(editingFluid),amountMl=numberOrNull($("fluid-amount").value),date=editingFluid?.date??($("diary-date").value||dateKey()),time=$("fluid-time").value,dt=date+"T"+time,kind=selectedFluidKind;if(!amountMl||amountMl<1||amountMl>10000||!Number.isInteger(amountMl)||!time)throw new Error(t("fluidInvalid"));const zone=localDateTimeMetadata(dt),record=validateFluidRecord({id:editingFluid?.id??uid(),date,time,...zone,kind,amountMl,note:$("fluid-note").value.trim(),createdAt:editingFluid?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});await storeRequest(db,"fluids","readwrite","put",record);if(wasEditing)clearFluidUndo();else startFluidUndo(record.id);resetFluid();await refresh();}catch(error){alert(error.message);}}
document.querySelectorAll(".fluid-choice").forEach(button=>button.addEventListener("click",()=>setFluidKind(button.dataset.fluidKind)));
document.querySelectorAll("[data-fluid-volume]").forEach(button=>button.addEventListener("click",()=>setFluidVolume(button.dataset.fluidVolume)));
$("fluid-amount").addEventListener("input",()=>{document.querySelectorAll("[data-fluid-volume]").forEach(button=>button.setAttribute("aria-pressed","false"));});
$("fluid-submit").addEventListener("click",saveFluidEntry);
$("fluid-cancel").addEventListener("click",resetFluid);
$("fluid-undo-button").addEventListener("click",async()=>{if(!lastSavedFluidId)return;const id=lastSavedFluidId;clearFluidUndo();await storeRequest(db,"fluids","readwrite","delete",id);await refresh();status(t("fluidUndone"));});$("hydration-target-save").addEventListener("click",async()=>{const value=numberOrNull($("hydration-target").value);if(value!==null&&(value<100||value>10000)){alert(t("fluidTargetInvalid"));return;}await storeRequest(db,"settings","readwrite","put",{id:"hydration",dailyTargetMl:value});await refresh();status(t("fluidTargetSaved"));});

function renderEntries(){
 renderFluids();const date=$("diary-date").value||dateKey(),day=entries.filter(e=>e.date===date).sort((a,b)=>b.time.localeCompare(a.time)||(b.updatedAt??b.createdAt??"").localeCompare(a.updatedAt??a.createdAt??"")),root=$("entries");root.replaceChildren();$("day-totals").replaceChildren();
 for(const [key,shortKey] of [["protein","proteinShort"],["fat","fatShort"],["carbs","carbsShort"],["fiber","fiber"],["energy","energyShort"]]){const values=day.map(e=>e.nutrients?.[key]);const value=values.length&&values.every(v=>v!==null&&v!==undefined&&Number.isFinite(v))?values.reduce((sum,v)=>sum+v,0):null;if(value===null)continue;const box=document.createElement("div");box.className="metric diary-metric";box.dataset.metric=key;const label=document.createElement("span");label.textContent=t(shortKey);label.setAttribute("aria-label",t(key));const strong=document.createElement("strong");strong.textContent=fmt(value)+(key==="energy"?" kcal":" g");box.append(label,strong);$("day-totals").append(box);}
 if(!day.length){root.textContent=t("entryEmpty");return;}
 for(const e of day){const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");const preparationName=e.sourceSnapshot?.preparationSnapshot?.profileName;title.textContent=`${e.time} · ${t(e.meal)} · ${e.foodName}${preparationName?" · "+preparationName:""}${e.sourceSnapshot?.preparationSnapshot?.estimated?" · "+t("estimated"):""} · ${fmt(e.amount,3)} ${unitName(e.unit,e.customUnit)}`;const nutrients=document.createElement("p");nutrients.textContent=["protein","fat","carbs","fiber","energy"].map(k=>(k==="energy"&&e.nutrients.energyEstimated?t("estimatedEnergy"):t(k))+": "+fmt(e.nutrients[k])+(k==="energy"?" kcal":" g")).join(" · ");const note=document.createElement("p");note.textContent=e.note||"";info.append(title,nutrients,note);
 const buttons=document.createElement("div");buttons.className="entry-actions";buttons.append(actionButton(t("edit"),()=>editEntry(e.id)),actionButton(t("delete"),async()=>{if(!confirmDelete())return;await reverseConsumption(e.id);await storeRequest(db,"entries","readwrite","delete",e.id);await refresh();}));row.append(info,buttons);root.append(row);}
}
function updateSelectedFoodPreparationLabel(food){const label=$("entry-selected-food");if(!food){label.hidden=true;label.textContent="";return;}label.hidden=false;const profiles=getPreparationProfiles(food),profile=profiles.find(item=>item.id===$("entry-preparation").value);label.textContent=t("selectedFood")+": "+food.name+(profiles.length>1&&profile?" — "+profile.name:"");}
function populateEntryPreparationOptions(food,selectedId=null){const wrap=$("entry-preparation-wrap"),select=$("entry-preparation"),basisWrap=$("entry-quantity-basis-wrap");select.replaceChildren();if(!food){wrap.hidden=true;basisWrap.hidden=true;return;}const profiles=getPreparationProfiles(food),preferredId=selectedId||lastPreparationForFood(food),chosen=profiles.find(profile=>profile.id===preferredId)||profiles.find(profile=>profile.isDefault)||profiles[0];for(const profile of profiles){const option=document.createElement("option");option.value=profile.id;option.textContent=(profile.isDefault?t("preparationDefaultPrefix"):"")+profile.name;select.append(option);}if(chosen){select.value=chosen.id;populatePreparationQuantityUnits($("entry-unit"),food,chosen.id,$("entry-unit").value);basisWrap.hidden=!chosen.yieldConversion;if(!chosen.yieldConversion)$("entry-quantity-basis").value="edible";}wrap.hidden=food.sourceType==="recipe"||profiles.length<2;}
function editEntry(id){const e=entries.find(x=>x.id===id);if(!e)return;editingEntry=e;$("entry-id").value=e.id;$("entry-advanced").open=true;$("entry-food").value=e.foodId;const food=resolveDiaryFood(e.foodId);$("entry-food-results-wrap").hidden=true;const source={...(food??{}),...(e.sourceSnapshot??{})};populateQuantityUnits($("entry-unit"),source,e.unit??food?.unit);populateEntryPreparationOptions(food,e.sourceSnapshot?.preparationSnapshot?.profileId??null);updateSelectedFoodPreparationLabel(food);$("entry-quantity-basis").value=e.sourceSnapshot?.preparationSnapshot?.quantityBasis??"edible";$("entry-quantity-basis-wrap").hidden=!e.sourceSnapshot?.preparationSnapshot?.yieldConversion;$("entry-amount").value=e.amount;$("entry-meal").value=e.meal;$("entry-time").value=e.date+"T"+e.time;$("entry-note").value=e.note??"";$("deduct-inventory").checked=false;$("deduct-inventory").disabled=true;$("entry-submit").textContent=t("update");$("entry-cancel").hidden=false;}
function resetEntry(){editingEntry=null;$("entry-advanced").open=false;$("entry-form").reset();$("entry-id").value="";$("entry-food-search").value="";$("entry-food-results-wrap").hidden=true;$("entry-food-results-status").textContent="";$("entry-selected-food").hidden=true;$("entry-selected-food").textContent="";$("entry-amount").value="1";$("entry-meal").value="lunch";$("entry-time").value=$("diary-date").value+"T"+localDateTime().slice(11,16);const food=resolveDiaryFood($("entry-food").value);if(food){populateQuantityUnits($("entry-unit"),food);populateEntryPreparationOptions(food);setEntryDefaultAmount(food);}else populateEntryPreparationOptions(null);$("deduct-inventory").checked=false;$("deduct-inventory").disabled=false;$("entry-cancel").hidden=true;$("entry-submit").textContent=t("add");}
async function reverseConsumption(entryId){const linked=inventory.filter(x=>x.entryId===entryId);const net=linked.reduce((sum,x)=>sum+x.delta,0);if(Math.abs(net)>1e-9){const original=linked.find(x=>x.kind==="consumption"),now=new Date(),local=localDateTime(now),zone=localDateTimeMetadata(local);if(original)await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId:original.foodId,foodName:original.foodName,unit:original.unit,customUnit:original.customUnit,entryId,delta:-net,kind:"reversal",date:dateKey(now),time:local.slice(11),...zone,note:"Reversal of diary-linked stock deduction",createdAt:now.toISOString()});}}
function renderInventory(){
 const root=$("inventory-list");root.replaceChildren();if(!foods.length){root.textContent=t("inventoryEmpty");return;}
 for(const f of foods.filter(food=>food.sourceType!=="recipe")){const events=inventory.filter(x=>x.foodId===f.id),balance=inventoryBalance(inventory,f.id);const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),name=document.createElement("strong");name.textContent=f.name;const p=document.createElement("p");p.textContent=t("inventoryBalance")+": "+fmt(balance,3)+" "+unitName(f.unit,f.customUnit);const detail=document.createElement("p");detail.textContent=events.length+" "+t("transactions");info.append(name,p,detail);row.append(info);root.append(row);}
 const heading=document.createElement("h3");heading.textContent=t("transactionHistory");root.append(heading);
 for(const x of [...inventory].sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time))){const f=foods.find(y=>y.id===x.foodId);const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=(x.foodName??f?.name??"Deleted food")+" · "+x.date+" "+x.time;const detail=document.createElement("p");detail.textContent=t(x.kind==="consumption"?"consumption":x.kind==="reversal"?"reversal":x.kind)+" · "+(x.enteredAmount!=null?fmt(x.enteredAmount,3)+" "+(x.enteredUnit||""):fmt(x.delta,3)+" "+(x.unit?unitName(x.unit,x.customUnit):f?unitName(f.unit,f.customUnit):""));const note=document.createElement("p");note.textContent=x.note||"";info.append(title,detail,note);row.append(info);root.append(row);}
}
function cutoffDate(days){if(days==="all")return null;const d=new Date();d.setDate(d.getDate()-Number(days));return dateKey(d);}
function renderWeights(){
 const root=$("weight-list");root.replaceChildren();renderWeightChart();$("weight-summary").replaceChildren();
 const cutoff=cutoffDate(weightRange),all=[...weights].sort((a,b)=>a.timestamp.localeCompare(b.timestamp)),data=all.filter(w=>!cutoff||(w.date||dateKey(new Date(w.timestamp)))>=cutoff),stats=summarize(data.map(w=>displayWeight(w.value)));
 if(stats.count){for(const [key,value] of [["latest",displayWeight(data.at(-1).value)],["change",displayWeight(data.at(-1).value)-displayWeight(data[0].value)],["average",stats.average],["lowest",stats.min],["highest",stats.max]]){const box=document.createElement("div");box.className="metric";const label=document.createElement("span");label.textContent=t(key);const strong=document.createElement("strong");strong.textContent=(key==="change"&&value>0?"+":"")+fmt(value,2)+" "+weightUnit;box.append(label,strong);$("weight-summary").append(box);}const count=document.createElement("div");count.className="metric";count.textContent=t("measurements")+": "+stats.count;$("weight-summary").append(count);}
 if(!all.length){root.textContent=t("weightEmpty");return;}
 const visible=weightHistoryLimit==="all"?all.slice().reverse():all.slice(-Number(weightHistoryLimit)).reverse();
 for(const w of visible){const row=document.createElement("article");row.className="entry";const info=document.createElement("div"),title=document.createElement("strong");title.textContent=new Date(w.timestamp).toLocaleString(locale,w.timeZone?{timeZone:w.timeZone}:{})+" · "+fmt(displayWeight(w.value),2)+" "+weightUnit;const note=document.createElement("p");note.textContent=w.note||"";info.append(title,note);const buttons=document.createElement("div");buttons.className="entry-actions";buttons.append(actionButton(t("edit"),()=>editWeight(w.id)),actionButton(t("delete"),async()=>{if(confirmDelete()){await storeRequest(db,"weights","readwrite","delete",w.id);if(editingWeight?.id===w.id)resetWeight(true);await refresh();}}));row.append(info,buttons);root.append(row);}
}
function buildChartSeries(data,extendToToday=false){return chartMode==="daily"?data.map(point=>({...point,count:1})):chartMode==="rolling"?rollingAverageSeries(data,Number(chartPeriod),extendToToday?dateKey():null):fixedAverageSeries(data,({"7":"week","30":"month","90":"quarter","180":"halfYear","365":"year"})[chartPeriod]||"week");}
function renderScrollableChart(host,data,label,unit){
 host.replaceChildren();host.classList.remove("chart-wrap");host.classList.add("chart-container");host.style.minWidth="0";
 if(!data.length){host.textContent=t("noAnalyticsData");host.dataset.chartInitialized="false";return;}
 const toolbar=document.createElement("div");toolbar.className="chart-navigation";
 const older=document.createElement("button");older.type="button";older.className="secondary";older.textContent=t("older");
 const position=document.createElement("span");position.className="chart-date-range";position.setAttribute("aria-live","polite");
 const newer=document.createElement("button");newer.type="button";newer.className="secondary";newer.textContent=t("newer");
 const detail=document.createElement("p");detail.className="chart-selected-point hint";detail.setAttribute("role","status");detail.setAttribute("aria-live","polite");
 const viewport=document.createElement("div");viewport.className="chart-wrap chart-scroll";viewport.setAttribute("role","region");viewport.setAttribute("aria-label",t("chartHistory")+" "+label);viewport.tabIndex=0;viewport.style.width="100%";viewport.style.minWidth="0";viewport.style.overflowX="auto";
 host.append(toolbar,detail,viewport);toolbar.append(older,position,newer);
 const viewportWidth=viewport.clientWidth||host.clientWidth||320,visibleCount=chartDensity==="all"?Math.max(1,data.length):Math.max(1,Number(chartDensity)||12),pointSpacing=viewportWidth/visibleCount,timeline=data.map(point=>Number.isFinite(point.timeValue)?point.timeValue:Date.parse(point.date+"T00:00:00Z")),elapsedMs=Math.max(0,Math.max(...timeline)-Math.min(...timeline)),averageInterval=elapsedMs>0&&data.length>1?elapsedMs/(data.length-1):86400000,width=Math.max(viewportWidth,64+elapsedMs*pointSpacing/averageInterval),height=174;
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",`0 0 ${width} ${height}`);svg.setAttribute("width",String(width));svg.setAttribute("height",String(height));svg.setAttribute("role","img");svg.setAttribute("aria-label",label);svg.setAttribute("class","weight-chart");svg.style.width=width+"px";svg.style.minWidth=width+"px";svg.style.maxWidth="none";
 const chartTitle=document.createElementNS(ns,"title");chartTitle.textContent=label+" — "+data[0].date+" to "+data.at(-1).date;svg.append(chartTitle);
 const vals=data.map(x=>x.value),lo=Math.min(...vals),hi=Math.max(...vals),valueRange=hi-lo||Math.max(Math.abs(hi)*.02,1),left=42,right=width-12,top=18,bottom=122;
 const xPositions=timeScalePositions(data,left,right),pts=data.map((x,i)=>({x:xPositions[i],y:bottom-((x.value-lo)/valueRange)*(bottom-top)}));
 const dateLabel=date=>new Date(date+"T12:00:00").toLocaleDateString(locale,{month:"short",day:"numeric",year:"numeric"});
 const pointDots=[],pointHits=[];let selectedIndex=data.length-1;
 const updateSelection=(index,ensureVisible=false,focusPoint=false)=>{
  selectedIndex=Math.max(0,Math.min(data.length-1,index));
  pointDots.forEach((dot,i)=>{dot.setAttribute("r",i===selectedIndex?"5":"3");dot.setAttribute("opacity",i===selectedIndex?"1":".78");});
  pointHits.forEach((hit,i)=>hit.setAttribute("aria-pressed",String(i===selectedIndex)));
  const point=data[selectedIndex],when=point.timeLabel||dateLabel(point.date),period=point.periodKey?point.periodKey+" · ":"";
  detail.textContent=period+when+" · "+fmt(point.value,2)+" "+unit+(chartMode==="daily"?"":" · "+point.count+" "+t("averageCount"));
  position.textContent=t("chartPoint")+" "+(selectedIndex+1)+" / "+data.length;
  older.disabled=selectedIndex===0;newer.disabled=selectedIndex===data.length-1;
  if(ensureVisible){const x=pts[selectedIndex].x,leftEdge=viewport.scrollLeft,rightEdge=leftEdge+viewport.clientWidth;if(x<leftEdge+18)viewport.scrollLeft=Math.max(0,x-24);else if(x>rightEdge-18)viewport.scrollLeft=Math.min(Math.max(0,viewport.scrollWidth-viewport.clientWidth),x-viewport.clientWidth+24);}
  if(focusPoint)pointHits[selectedIndex]?.focus();
 };
 const axis=document.createElementNS(ns,"path");axis.setAttribute("d",`M${left} ${top} V${bottom} H${right}`);axis.setAttribute("fill","none");axis.setAttribute("stroke","currentColor");axis.setAttribute("opacity",".3");svg.append(axis);
 if(pts.length>1){const line=document.createElementNS(ns,"polyline");line.setAttribute("points",pts.map(point=>point.x+","+point.y).join(" "));line.setAttribute("fill","none");line.setAttribute("stroke","currentColor");line.setAttribute("stroke-width","1.8");line.setAttribute("stroke-linejoin","round");svg.append(line);}
 pts.forEach((point,index)=>{const hit=document.createElementNS(ns,"circle");hit.setAttribute("cx",point.x);hit.setAttribute("cy",point.y);hit.setAttribute("r","11");hit.setAttribute("fill","transparent");hit.setAttribute("stroke","none");hit.setAttribute("tabindex","0");hit.setAttribute("role","button");hit.setAttribute("aria-label",data[index].date+": "+fmt(data[index].value,2)+" "+unit);hit.setAttribute("aria-pressed","false");hit.addEventListener("click",()=>updateSelection(index));hit.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();updateSelection(index);}else if(event.key==="ArrowLeft"&&index>0){event.preventDefault();updateSelection(index-1,true,true);}else if(event.key==="ArrowRight"&&index<data.length-1){event.preventDefault();updateSelection(index+1,true,true);}});const dot=document.createElementNS(ns,"circle");dot.setAttribute("cx",point.x);dot.setAttribute("cy",point.y);dot.setAttribute("r","3");dot.setAttribute("fill","currentColor");pointDots.push(dot);pointHits.push(hit);svg.append(dot,hit);});
 const maxLabel=document.createElementNS(ns,"text");maxLabel.setAttribute("x","3");maxLabel.setAttribute("y",String(top+4));maxLabel.setAttribute("font-size","10");maxLabel.textContent=fmt(hi,1);svg.append(maxLabel);
 const minLabel=document.createElementNS(ns,"text");minLabel.setAttribute("x","3");minLabel.setAttribute("y",String(bottom+3));minLabel.setAttribute("font-size","10");minLabel.textContent=fmt(lo,1);svg.append(minLabel);
 const labelEvery=Math.max(1,Math.ceil(data.length/(chartDensity==="all"?8:visibleCount/3)));
 data.forEach((point,index)=>{if(index%labelEvery!==0&&index!==data.length-1)return;const tick=document.createElementNS(ns,"text");tick.setAttribute("x",String(pts[index].x));tick.setAttribute("y","160");tick.setAttribute("font-size","10");tick.setAttribute("text-anchor",index===0?"start":index===data.length-1?"end":"middle");tick.textContent=new Date(point.date+"T12:00:00").toLocaleDateString(locale,{month:"short",day:"numeric"});svg.append(tick);});
 viewport.append(svg);older.addEventListener("click",()=>updateSelection(selectedIndex-1,true));newer.addEventListener("click",()=>updateSelection(selectedIndex+1,true));updateSelection(selectedIndex,true);host.dataset.chartInitialized="true";viewport.dataset.chartInitialized="true";
}
function renderWeightChart(){
 const host=$("weight-chart");if(!host)return;const cutoff=cutoffDate(weightRange),raw=[...weights].sort((a,b)=>(a.timestamp||"").localeCompare(b.timestamp||"")).filter(w=>!cutoff||(w.date||dateKey(new Date(w.timestamp)))>=cutoff).map(w=>({date:w.date||dateKey(new Date(w.timestamp)),value:displayWeight(w.value),timeValue:w.timestamp?Date.parse(w.timestamp):undefined,timeLabel:w.timestamp?new Date(w.timestamp).toLocaleString(locale,w.timeZone?{timeZone:w.timeZone}:{}):w.time||null})),data=buildChartSeries(raw,true);
 renderScrollableChart(host,data,t("weightTrend"),weightUnit);
}
function renderAnalytics(){
 const root=$("analytics-charts");if(!root)return;root.replaceChildren();const cutoff=cutoffDate(analyticsRange),daily=aggregateDaily(entries).filter(d=>!cutoff||d.date>=cutoff),energyUnit=energyGraphUnit,energyFactor=energyUnit==="kJ"?4.184:1,specs=[["protein",t("protein"),"g"],["fat",t("fat"),"g"],["carbs",t("carbs"),"g"],["fiber",t("fiber"),"g"],["energy",t("energy"),energyUnit]];
 $("analytics-summary").replaceChildren();const table=document.createElement("table");table.className="nutrition-overview";const thead=document.createElement("thead"),head=document.createElement("tr");for(const label of [t("metric"),t("total"),t("dailyAverage"),t("daysRecorded")]){const th=document.createElement("th");th.textContent=label;head.append(th);}thead.append(head);table.append(thead);const tbody=document.createElement("tbody");
 for(const [key,label,unit] of specs){if(!analyticsVisibility[key])continue;const values=daily.filter(d=>d[key]!==null).map(d=>d[key]*(key==="energy"?energyFactor:1)),stats=summarize(values),row=document.createElement("tr");for(const value of [label,stats.count?fmt(values.reduce((x,y)=>x+y,0),1)+" "+unit:t("noAnalyticsData"),stats.count?fmt(stats.average,1)+" "+unit:t("noAnalyticsData"),stats.count]){const cell=document.createElement("td");cell.textContent=value;row.append(cell);}tbody.append(row);}table.append(tbody);$("analytics-summary").append(table);
 for(const [key,label,unit] of specs){if(!analyticsVisibility[key])continue;const values=daily.filter(d=>d[key]!==null).map(d=>d[key]*(key==="energy"?energyFactor:1)),stats=summarize(values),card=document.createElement("article");card.className="analytics-card";const heading=document.createElement("h3");heading.textContent=label;card.dataset.metric=key;const summary=document.createElement("p");summary.className="hint";summary.textContent=stats.count?[t("average")+": "+fmt(stats.average,1)+" "+unit,t("median")+": "+fmt(stats.median,1)+" "+unit,t("lowest")+": "+fmt(stats.min,1)+" "+unit,t("highest")+": "+fmt(stats.max,1)+" "+unit,t("daysRecorded")+": "+stats.count].join(" · "):t("noAnalyticsData");const chart=document.createElement("div");chart.className="chart-container";card.append(heading,summary,chart);root.append(card);const raw=daily.filter(d=>d[key]!==null).map(d=>({date:d.date,value:d[key]*(key==="energy"?energyFactor:1)}));renderScrollableChart(chart,buildChartSeries(raw,false),label,unit);}
 const count=document.createElement("div");count.className="metric";count.textContent=t("daysWithDiary")+": "+daily.length;$("analytics-summary").append(count);
  const averageSection=document.createElement("section");averageSection.className="period-average-section";
  const averageHeading=document.createElement("h3");averageHeading.textContent=t("periodAverages");
  const averageHelp=document.createElement("p");averageHelp.className="hint";averageHelp.textContent=t("periodAveragesHelp");
  const averageTable=document.createElement("table");averageTable.className="nutrition-overview period-average-table";
  const averageHead=document.createElement("thead"),averageHeadRow=document.createElement("tr");
  for(const headingText of [t("periodLabel"),...specs.filter(([key])=>analyticsVisibility[key]).map(([key])=>t(key))]){const th=document.createElement("th");th.textContent=headingText;averageHeadRow.append(th);}
  averageHead.append(averageHeadRow);averageTable.append(averageHead);
  const averageBody=document.createElement("tbody");
  for(const [period,labelKey] of [["week","weeklyAverage"],["month","monthlyAverage"],["quarter","quarterlyAverage"],["halfYear","halfYearAverage"],["year","yearlyAverage"]]){
   const result=summarizePeriodAverages(daily,period),row=document.createElement("tr"),name=document.createElement("th");name.scope="row";name.textContent=t(labelKey);row.append(name);
   for(const [key,,unit] of specs){if(!analyticsVisibility[key])continue;const stats=result.metrics[key],cell=document.createElement("td");cell.textContent=stats.count?fmt(stats.average,1)+" "+unit+" ("+stats.count+")":t("noAnalyticsData");row.append(cell);}
   averageBody.append(row);
  }
  averageTable.append(averageBody);averageSection.append(averageHeading,averageHelp,averageTable);$("analytics-summary").append(averageSection);
}
function editWeight(id){const w=weights.find(x=>x.id===id);if(!w)return;$("weight-form").hidden=false;$("weight-add").hidden=true;editingWeight=w;$("weight-id").value=w.id;const recordedLocal=w.utcOffsetMinutes!=null?new Date(new Date(w.timestamp).getTime()+w.utcOffsetMinutes*60000).toISOString().slice(0,16):localDateTime(new Date(w.timestamp));$("weight-time").value=recordedLocal;$("weight-value").value=displayWeight(w.value);$("weight-unit").value=weightUnit;$("weight-note").value=w.note??"";$("weight-submit").textContent=t("update");$("weight-cancel").hidden=false;$("weight-form").scrollIntoView({behavior:"smooth",block:"start"});$("weight-value").focus({preventScroll:true});}
function resetWeight(closeForm=false){$("weight-form").reset();$("weight-id").value="";editingWeight=null;$("weight-form").hidden=closeForm;$("weight-add").hidden=!closeForm;$("weight-unit").value=weightUnit;$("weight-time").value=localDateTime();$("weight-submit").textContent=t("saveWeight");$("weight-cancel").hidden=true;}
function showTab(id){const group=id==="diary"?"diary":["foods","recipes","inventory"].includes(id)?"library":["weight","analytics"].includes(id)?"progress":"more";document.querySelectorAll(".panel").forEach(p=>p.hidden=p.id!==id);document.querySelectorAll(".main-tab").forEach(b=>b.classList.toggle("active",b.dataset.group===group));document.querySelectorAll(".subtab").forEach(b=>b.classList.toggle("active",b.dataset.tab===id));$("library-subnav").hidden=group!=="library";$("progress-subnav").hidden=group!=="progress";$("more-subnav").hidden=group!=="more";if(id==="weight")renderWeightChart();if(id==="analytics")renderAnalytics();if(id==="diary")triggerUpdateCheck();}
startupStage="startup: navigation listeners";
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>showTab(b.dataset.tab||({library:"foods",progress:"weight",more:"data"}[b.dataset.group]))));
startupStage="startup: locale and version listeners";
$("locale").addEventListener("change",async e=>{languagePreference=e.target.value;localStorage.setItem("nutrition-locale",languagePreference);locale=detectLocale();applyLocale();loadReminder();loadBackupReminder();await refresh();});
$("app-version-copy").addEventListener("click",copyVersion);$("app-version-copy-settings").addEventListener("click",copyVersion);$("app-share").addEventListener("click",shareApplication);
window.addEventListener("languagechange",async()=>{if(languagePreference!=="system")return;locale=detectLocale();applyLocale();loadReminder();loadBackupReminder();await refresh();});
let lastKnownTimeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",lastKnownLocalDate=dateKey();
function refreshLocalClockContext(){
 const nextZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",today=dateKey(),followedToday=$("diary-date").value===lastKnownLocalDate,zoneChanged=nextZone!==lastKnownTimeZone,dateChanged=today!==lastKnownLocalDate;
 if(followedToday&&dateChanged)setDiaryDate(today);
 if(!editingEntry&&followedToday)$("entry-time").value=$("diary-date").value+"T"+localDateTime().slice(11,16);
 lastKnownTimeZone=nextZone;lastKnownLocalDate=today;updateTimeZoneInfo();
 if(zoneChanged||dateChanged)scheduleReminder();
 renderBackupReminderNotice();scheduleBackupReminder();scheduleWeeklyBackupReminder();
}
window.addEventListener("focus",refreshLocalClockContext);
window.addEventListener("pageshow",refreshLocalClockContext);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshLocalClockContext();});
function setDiaryDate(date){const current=$("entry-time").value||localDateTime();$("diary-date").value=date;$("entry-time").value=date+"T"+current.slice(11,16);renderEntries();$("diary-today").disabled=date===dateKey();}
function shiftDiaryDate(days){const selected=$("diary-date").value||dateKey(),day=new Date(selected+"T12:00:00");day.setDate(day.getDate()+days);setDiaryDate([day.getFullYear(),String(day.getMonth()+1).padStart(2,"0"),String(day.getDate()).padStart(2,"0")].join("-"));}
startupStage="startup: diary date controls";
$("diary-date").value=dateKey();$("diary-today").disabled=true;
$("diary-date").addEventListener("change",()=>setDiaryDate($("diary-date").value));
$("diary-prev-day").addEventListener("click",()=>shiftDiaryDate(-1));
$("diary-next-day").addEventListener("click",()=>shiftDiaryDate(1));
$("diary-today").addEventListener("click",()=>setDiaryDate(dateKey()));
startupStage="startup: food and diary controls";
$("food-unit").addEventListener("change",()=>{const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId),nextUnit=$("food-unit").value;if(foodPreparationDrafts.length>1||foodPreparationDrafts.some(item=>(item.portions??[]).length)){if(profile&&nextUnit!==profile.reference.unit){$("food-unit").value=profile.reference.unit;alert(t("unitChangeBlockedProfiles"));return;}}$("food-base").value=["g","ml"].includes(nextUnit)?"100":"1";$("custom-unit-wrap").hidden=nextUnit!=="custom";if(profile)profile.reference={...profile.reference,quantity:Number($("food-base").value),unit:nextUnit,weightBasis:nextUnit==="ml"?"volume":"edible"};updateBeverageVolumeDefault(nextUnit,$("food-is-beverage").checked);$("preparation-yield-enabled").disabled=nextUnit!=="g";const savedYield=nextUnit==="g"?profile?.yieldConversion:null;$("preparation-yield-enabled").checked=Boolean(savedYield);$("preparation-yield-fields").hidden=!savedYield;$("preparation-yield-factor").value=savedYield?.factor??"";$("preparation-yield-method").value=savedYield?.method??"";updateFoodEnergyEstimate(profile);});
$("food-is-beverage").addEventListener("change",()=>{$("food-beverage-fields").hidden=!$("food-is-beverage").checked;updateBeverageVolumeDefault($("food-unit").value,$("food-is-beverage").checked);});
$("food-beverage-volume").addEventListener("input",()=>{delete $("food-beverage-volume").dataset.autoDefault;});
$("food-preparation-select").addEventListener("change",event=>{saveActivePreparationDraft();loadPreparationDraft(event.target.value);});
 $("preparation-preset-select").addEventListener("change",syncPreparationPresetName);$("preparation-custom-description").placeholder=t("preparationCustomPlaceholder");$("preparation-custom-description").addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();$("preparation-custom-create").click();}});
 $("preparation-preset-apply").addEventListener("click",applyPreparationPreset);
 $("preparation-preset-add").addEventListener("click",addPreparationPreset);
 $("food-name").addEventListener("input",renderPreparationPresetOptions);
 $("food-category").addEventListener("change",renderPreparationPresetOptions);
$("food-preparation-name").addEventListener("input",()=>{const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(profile&&!profile.isDefault){profile.name=$("food-preparation-name").value;refreshPreparationSelector();$("food-preparation-select").value=activeFoodPreparationId;}});
for(const id of ["food-protein","food-fat","food-carbs","food-energy"])$(id).addEventListener("input",()=>{const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(profile)updateFoodNutritionStatus({...profile,nutrients:preparationNutrientsFromForm()});});
$("preparation-restore-default").addEventListener("click",()=>{saveActivePreparationDraft();let chosen=foodPreparationDrafts.find(profile=>profile.isDefault);if(!chosen)chosen=foodPreparationDrafts.find(profile=>profile.id===activeFoodPreparationId)||foodPreparationDrafts[0];if(!chosen)return;for(const profile of foodPreparationDrafts){profile.isDefault=profile.id===chosen.id;if(profile.isDefault)profile.name=t("preparationDefaultName");}refreshPreparationSelector();loadPreparationDraft(chosen.id);status(t("preparationDefaultRestored"));});
$("preparation-add").addEventListener("click",()=>{const panel=$("preparation-add-panel"),open=panel.hidden;panel.hidden=!open;$("preparation-add").setAttribute("aria-expanded",String(open));if(open)$("preparation-custom-description").focus();});
$("preparation-custom-create").addEventListener("click",()=>{const name=$("preparation-custom-description").value.trim();if(!name){$("preparation-custom-description").focus();return;}createPreparationProfile(name);});
$("preparation-yield-enabled").addEventListener("change",()=>{$("preparation-yield-fields").hidden=!$("preparation-yield-enabled").checked;});
$("preparation-portion-add").addEventListener("click",()=>{saveActivePreparationDraft();const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(!profile)return;profile.portions??=[];profile.portions.push({id:uid(),name:"",unit:"",quantity:1,edibleQuantity:null,edibleUnit:profile.reference.unit});renderPreparationPortions(profile);$("preparation-portions").querySelector(".preparation-portion-row:last-child .preparation-portion-name")?.focus();});
$("preparation-remove").addEventListener("click",()=>{saveActivePreparationDraft();const profile=foodPreparationDrafts.find(item=>item.id===activeFoodPreparationId);if(!profile||profile.isDefault)return;const foodId=$("food-id").value,inUse=recipes.some(recipe=>recipe.ingredients.some(ingredient=>ingredient.foodId===foodId&&ingredient.preparationId===profile.id))||entries.some(entry=>entry.foodId===foodId&&entry.sourceSnapshot?.preparationSnapshot?.profileId===profile.id);if(inUse){alert(t("preparationInUse"));return;}if(!confirm(t("preparationRemoveConfirm")))return;foodPreparationDrafts=foodPreparationDrafts.filter(item=>item.id!==activeFoodPreparationId);const next=foodPreparationDrafts.find(item=>item.isDefault)||foodPreparationDrafts[0];refreshPreparationSelector();if(next)loadPreparationDraft(next.id);});

$("entry-food").addEventListener("change",()=>{const f=resolveDiaryFood($("entry-food").value);if(f){$("entry-food-search").value="";$("entry-food-results-wrap").hidden=true;$("entry-food-results-status").textContent="";populateQuantityUnits($("entry-unit"),f);populateEntryPreparationOptions(f);updateSelectedFoodPreparationLabel(f);setEntryDefaultAmount(f);$("entry-quantity-basis").value="edible";const isRecipe=f.sourceType==="recipe";$("deduct-inventory").checked=false;$("deduct-inventory").disabled=isRecipe;}else{updateSelectedFoodPreparationLabel(null);populateEntryPreparationOptions(null);}});
$("entry-unit").addEventListener("change",()=>{const food=resolveDiaryFood($("entry-food").value);if(food)setEntryDefaultAmount(food);});
$("inventory-food").addEventListener("change",()=>{const f=foods.find(x=>x.id===$("inventory-food").value);if(f)populateQuantityUnits($("inventory-unit"),f);});
startupStage="startup: food form listeners";
$("food-name").addEventListener("input",updateFoodDuplicateWarning);
$("food-duplicate-open").addEventListener("click",()=>{const id=$("food-duplicate-warning").dataset.foodId;if(!id)return;if($("food-id").value&&!confirm(t("foodDuplicateDiscardConfirm")))return;editFood(id);});
$("food-duplicate-rename").addEventListener("click",()=>{$("food-name").focus();$("food-name").select();});
$("food-form").addEventListener("submit",async e=>{e.preventDefault();try{if(findFoodNameDuplicate($("food-name").value,$("food-id").value)){updateFoodDuplicateWarning();$("food-name").focus();return;}const energyInput=numberOrNull($("food-energy").value),enteredEnergyUnit=$("food-energy-unit").value,energyKcal=energyInput===null?null:(enteredEnergyUnit==="kJ"?energyInput/4.184:energyInput);saveActivePreparationDraft();const activeProfile=foodPreparationDrafts.find(profile=>profile.id===activeFoodPreparationId);if(activeProfile?.isDefault)activeProfile.nutrients.energy=energyKcal;const id=$("food-id").value||uid(),old=foods.find(x=>x.id===id);const rawPackage={grossWeight:numberOrNull($("food-gross").value),netWeight:numberOrNull($("food-net").value),drainedWeight:numberOrNull($("food-drained").value),nutritionBasis:$("food-nutrition-basis").value,packageName:$("food-package-name").value.trim(),portionsPerPackage:$("food-portions").value?Number($("food-portions").value):null,portionName:$("food-portion-name").value.trim(),portionWeight:numberOrNull($("food-portion-weight").value)};const hasPackage=rawPackage.grossWeight!==null||rawPackage.netWeight!==null||rawPackage.drainedWeight!==null||rawPackage.portionsPerPackage!==null||rawPackage.portionWeight!==null;const packageInfo=hasPackage?rawPackage:null;const beverageInfo=$("food-is-beverage").checked?{volumeMlPerFoodUnit:numberOrNull($("food-beverage-volume").value),alcoholABV:numberOrNull($("food-beverage-abv").value)}:null;if(!foodPreparationDrafts.length){foodPreparationDrafts=[{id:"default",name:t("preparationDefaultName"),isDefault:true,isLegacy:true,preparation:{},reference:{quantity:Number($("food-base").value),unit:$("food-unit").value==="custom"?"custom":$("food-unit").value,weightBasis:$("food-unit").value==="ml"?"volume":"edible"},nutrients:preparationNutrientsFromForm(),portions:[],yieldConversion:null}];activeFoodPreparationId="default";}const defaultProfile=foodPreparationDrafts.find(profile=>profile.isDefault);if(!defaultProfile)throw new Error(t("preparationDefaultRequired"));const rootNutrients=defaultProfile.nutrients,food=validateFood({id,name:$("food-name").value.trim(),category:$("food-category").value,unit:$("food-unit").value,customUnit:$("food-custom-unit").value.trim(),baseQuantity:defaultProfile.reference.quantity,protein:rootNutrients.protein,fat:rootNutrients.fat,carbs:rootNutrients.carbs,fiber:rootNutrients.fiber,carbConvention:rootNutrients.carbConvention,energy:rootNutrients.energy,energyUnit:enteredEnergyUnit,preparations:foodPreparationDrafts,beverageInfo,packageInfo,note:$("food-note").value.trim(),favorite:old?.favorite===true,createdAt:old?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});validatePreparationProfiles(food);if(old&&(inventory.some(x=>x.foodId===id)||recipes.some(r=>r.ingredients.some(i=>i.foodId===id)))&&(old.unit!==food.unit||old.customUnit!==food.customUnit))throw new Error(t("unitLocked"));await storeRequest(db,"foods","readwrite","put",food);resetFood();await refresh();status(t("saved"));}catch(err){alert(err.message==="NUTRIENT_MASS_EXCEEDS_BASIS"?t("nutrientMassError"):err.message);}});
$("food-cancel").addEventListener("click",resetFood);
for(const id of ["food-protein","food-fat","food-carbs","food-fiber","food-carb-convention","food-energy","food-base","food-beverage-volume","food-beverage-abv"])$(id).addEventListener("input",()=>updateFoodEnergyEstimate(foodPreparationDrafts.find(profile=>profile.id===activeFoodPreparationId)));
for(const id of ["food-carb-convention","food-is-beverage","food-energy-unit"])$(id).addEventListener("change",()=>updateFoodEnergyEstimate(foodPreparationDrafts.find(profile=>profile.id===activeFoodPreparationId)));
$("food-consolidation-section").addEventListener("toggle",()=>{if($("food-consolidation-section").open)renderFoodConsolidationControls();});for(const id of ["food-consolidation-source","food-consolidation-target"])$(id).addEventListener("change",renderFoodConsolidationControls);$("food-consolidation-submit").addEventListener("click",runFoodConsolidation);
  for(const id of ["food-list-search","food-list-category","food-list-favourites"])$(id).addEventListener(id==="food-list-search"?"input":"change",renderFoods);$("food-sort").addEventListener("change",renderFoods);for(const id of ["recipe-list-search","recipe-list-favourites","recipe-sort"])$(id).addEventListener(id==="recipe-list-search"?"input":"change",renderRecipes);
 $("food-add-toggle").addEventListener("click",()=>{if($("food-form").hidden){resetFood();showFoodForm(true);$("food-name").focus({preventScroll:true});}else resetFood();});

$("recipe-add-ingredient").addEventListener("click",()=>addRecipeIngredientRow());
$("recipe-add-beverage").addEventListener("click",()=>addRecipeBeverageRow());
$("recipe-add-toggle").addEventListener("click",()=>{if($("recipe-form").hidden){resetRecipe();showRecipeForm(true);$("recipe-name").focus({preventScroll:true});}else resetRecipe();});
$("inventory-add-toggle").addEventListener("click",()=>{$("inventory-form").hidden=!$("inventory-form").hidden;$("inventory-add-toggle").textContent=$("inventory-form").hidden?t("addInventoryTransaction"):t("closeForm");$("inventory-add-toggle").setAttribute("aria-expanded",String(!$("inventory-form").hidden));if(!$("inventory-form").hidden)$("inventory-form").scrollIntoView({behavior:"smooth",block:"start"});});
$("recipe-cancel").addEventListener("click",resetRecipe);
startupStage="startup: recipe form listener";
$("recipe-form").addEventListener("submit",async e=>{
 e.preventDefault();
 try{
  const rows=[...$("recipe-ingredients").querySelectorAll(".recipe-ingredient-row")],beverageRows=[...$("recipe-ingredients").querySelectorAll(".recipe-beverage-row")];
  const ingredients=[...rows.map(row=>({foodId:row.querySelector(".recipe-food-select").value,preparationId:row.querySelector(".recipe-preparation-select").value||null,amount:decimalNumber(row.querySelector("input").value),unit:row.querySelector(".recipe-unit-select").value})),...beverageRows.map(row=>({componentType:"direct-beverage",beverageKind:row.querySelector(".recipe-beverage-kind").value,amount:decimalNumber(row.querySelector("input").value),unit:"ml"}))];
  const id=$("recipe-id").value||uid(),old=recipes.find(r=>r.id===id);
  const recipe=validateRecipe({id,name:$("recipe-name").value.trim(),description:$("recipe-description").value.trim(),servings:Number($("recipe-servings").value),beverageVolumeMlPerServing:numberOrNull($("recipe-beverage-volume").value),ingredients,favorite:old?.favorite===true,createdAt:old?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});
  for(const item of ingredients)if(item.componentType!=="direct-beverage"&&!foods.some(food=>food.id===item.foodId))throw new Error(t("recipeInvalidIngredient"));
  await storeRequest(db,"recipes","readwrite","put",recipe);resetRecipe();await refresh();status(t("saved"));
 }catch(error){alert(error.message);}
});
startupStage="startup: diary and inventory listeners";
$("entry-form").addEventListener("submit",async e=>{e.preventDefault();try{
 const food=resolveDiaryFood($("entry-food").value);if(!food)throw new Error(t("selectFood"));
 const amount=decimalNumber($("entry-amount").value),enteredUnit=$("entry-unit").value,dt=$("entry-time").value,profileId=$("entry-preparation").value||null,quantityBasis=$("entry-quantity-basis").value||"edible";
 if(!Number.isFinite(amount)||amount<=0||!dt)throw new Error(t("invalidEntry"));
 const zone=localDateTimeMetadata(dt),date=dt.slice(0,10),time=dt.slice(11,16),sameFood=editingEntry&&editingEntry.foodId===food.id,prior=editingEntry?.sourceSnapshot??{},priorPreparation=prior.preparationSnapshot;
 let canonicalAmount,nutrients,sourceSnapshot,conversion=null,estimated=false,resolvedUnit=food.unit;
 const samePreparation=sameFood&&(!priorPreparation||priorPreparation.profileId===profileId);
 if(samePreparation&&priorPreparation){
  const historicProfile={id:priorPreparation.profileId,name:priorPreparation.profileName,isDefault:true,isLegacy:priorPreparation.isLegacy===true,reference:priorPreparation.reference,nutrients:priorPreparation.profileNutrients,portions:priorPreparation.portions??[],yieldConversion:priorPreparation.yieldConversion??null};
  const scaled=scalePreparationNutrients({...food,...prior,preparations:[historicProfile]},amount,enteredUnit,historicProfile.id,{quantityBasis});
  canonicalAmount=scaled.quantity;nutrients=scaled.nutrients;conversion=scaled.conversion??null;estimated=scaled.estimated===true;resolvedUnit=scaled.unit;
  const scaledSnapshot={...priorPreparation,enteredQuantity:amount,enteredUnit,quantityBasis,resolvedQuantity:canonicalAmount,resolvedUnit,estimated,conversion,nutrients},beverageInfo=prior.beverageInfo??null,beverageSnapshot=beverageInfo?calculateBeverageContribution(canonicalAmount,beverageInfo):null;
  sourceSnapshot={...prior,beverageInfo,beverageSnapshot,preparationSnapshot:scaledSnapshot};
 }else if(sameFood&&!priorPreparation){
  const source={...(prior??{}),packageInfo:prior.packageInfo??food.packageInfo};
  canonicalAmount=foodQuantityInBasis({...food,...source},amount,enteredUnit);nutrients=scaleNutrients(source,canonicalAmount);const beverageInfo=source.beverageInfo??null,beverageSnapshot=beverageInfo?calculateBeverageContribution(canonicalAmount,beverageInfo):source.beverageSnapshot??null;sourceSnapshot={...source,beverageInfo,beverageSnapshot};
 }else{
  const consumption=snapshotPreparationConsumption(food,amount,enteredUnit,profileId,{quantityBasis});
  canonicalAmount=consumption.resolvedQuantity;nutrients=consumption.nutrients;conversion=consumption.conversion??null;estimated=consumption.estimated===true;resolvedUnit=consumption.resolvedUnit;
  const beverageInfo=food.beverageInfo??null,beverageSnapshot=beverageInfo?calculateBeverageContribution(canonicalAmount,beverageInfo):null;
  sourceSnapshot={baseQuantity:consumption.reference.quantity,protein:consumption.profileNutrients.protein,fat:consumption.profileNutrients.fat,carbs:consumption.profileNutrients.carbs,fiber:consumption.profileNutrients.fiber,carbConvention:consumption.profileNutrients.carbConvention,energy:consumption.profileNutrients.energy,packageInfo:food.packageInfo??null,beverageInfo,beverageSnapshot,preparationSnapshot:consumption};
 }
 const source=sourceSnapshot,entry=validateEntry({id:editingEntry?.id??uid(),foodId:food.id,foodName:food.name,amount,unit:enteredUnit,canonicalAmount,customUnit:food.customUnit,baseQuantity:source.baseQuantity??food.baseQuantity,sourceSnapshot:source,date,time,...zone,meal:$("entry-meal").value,note:$("entry-note").value.trim(),nutrients,createdAt:editingEntry?.createdAt??new Date().toISOString(),updatedAt:new Date().toISOString()});
 const hadDeduction=editingEntry&&inventory.filter(x=>x.entryId===editingEntry.id).reduce((sum,x)=>sum+x.delta,0)<-1e-9;
 if(editingEntry)await reverseConsumption(editingEntry.id);await storeRequest(db,"entries","readwrite","put",entry);
 if(food.sourceType!=="recipe"){rememberPreparationForFood(food,profileId);recentFoods=[food.id,...recentFoods.filter(id=>id!==food.id)].slice(0,12);localStorage.setItem("nutrition-recent-foods",JSON.stringify(recentFoods));}
 if(food.sourceType!=="recipe"&&((!editingEntry&&$("deduct-inventory").checked)||hadDeduction)){const inventoryQuantity=quantityBasis==="gross"?amount:canonicalAmount;await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId:food.id,foodName:food.name,unit:food.unit,customUnit:food.customUnit,entryId:entry.id,delta:-inventoryQuantity,enteredAmount:amount,enteredUnit,kind:"consumption",date,time,note:"Diary-linked consumption",createdAt:new Date().toISOString()});}
 resetEntry();await refresh();status(t("saved"));
 }catch(err){alert(err.message);}});
$("entry-quantity-basis").addEventListener("change",()=>{const food=resolveDiaryFood($("entry-food").value);if($("entry-quantity-basis").value==="gross"&&food){const options=[...$("entry-unit").options];if(options.some(option=>option.value==="g"))$("entry-unit").value="g";else{$("entry-quantity-basis").value="edible";alert(t("grossWeightEstimateRequiresGrams"));}}});
$("entry-unit").addEventListener("change",()=>{if($("entry-quantity-basis").value==="gross"&&$("entry-unit").value!=="g"){$("entry-unit").value="g";alert(t("grossWeightEstimateRequiresGrams"));}},true);
$("entry-preparation").addEventListener("change",()=>{const food=resolveDiaryFood($("entry-food").value);if(food){const profile=getPreparationProfiles(food).find(item=>item.id===$("entry-preparation").value);rememberPreparationForFood(food,profile?.id);updateSelectedFoodPreparationLabel(food);$("entry-quantity-basis").value="edible";populatePreparationQuantityUnits($("entry-unit"),food,$("entry-preparation").value,$("entry-unit").value);setEntryDefaultAmount(food);$("entry-quantity-basis-wrap").hidden=!profile?.yieldConversion;}});
$("entry-amount").addEventListener("input",()=>constrainDecimalInput($("entry-amount")));
$("entry-cancel").addEventListener("click",resetEntry);
$("inventory-time").value=localDateTime();
$("inventory-form").addEventListener("submit",async e=>{e.preventDefault();const foodId=$("inventory-food").value,kind=$("inventory-kind").value,qty=Number($("inventory-delta").value),enteredUnit=$("inventory-unit").value,dt=$("inventory-time").value;if(!foodId||!Number.isFinite(qty)||qty===0||!dt||((kind==="purchase"||kind==="waste")&&qty<0)){alert(t("invalidInventory"));return;}let zone;try{zone=localDateTimeMetadata(dt);}catch(error){alert(error.message);return;}const selectedFood=foods.find(f=>f.id===foodId);const canonical=foodQuantityInBasis(selectedFood,Math.abs(qty),enteredUnit);const delta=kind==="waste"?-canonical:Math.sign(qty)*canonical;await storeRequest(db,"inventory","readwrite","put",{id:uid(),foodId,foodName:selectedFood.name,unit:selectedFood.unit,customUnit:selectedFood.customUnit,enteredAmount:Math.abs(qty),enteredUnit,delta,kind,date:dt.slice(0,10),time:dt.slice(11,16),...zone,note:$("inventory-note").value.trim(),createdAt:new Date().toISOString()});$("inventory-note").value="";$("inventory-delta").value="";$("inventory-form").hidden=true;$("inventory-add-toggle").textContent=t("addInventoryTransaction");$("inventory-add-toggle").setAttribute("aria-expanded","false");await refresh();status(t("saved"));});
$("weight-time").value=localDateTime();
$("weight-cancel").addEventListener("click",()=>resetWeight(true));
$("weight-add").addEventListener("click",()=>{resetWeight(false);$("weight-form").hidden=false;$("weight-add").hidden=true;$("weight-form").scrollIntoView({behavior:"smooth",block:"start"});$("weight-value").focus({preventScroll:true});});
$("weight-range").addEventListener("change",e=>{weightRange=e.target.value;$("weight-chart").dataset.chartInitialized="false";$("weight-chart").querySelector(".chart-scroll")?.setAttribute("data-chart-initialized","false");localStorage.setItem("nutrition-weight-range",weightRange);renderWeights();});
$("weight-history-limit").addEventListener("change",e=>{weightHistoryLimit=e.target.value;localStorage.setItem("nutrition-weight-history-limit",weightHistoryLimit);renderWeights();});
startupStage="startup: food filters and analytics listeners";
for(const id of ["entry-food-category","inventory-food-category","recipe-food-category","food-list-category"])populateFoodCategoryFilter($(id));
for(const id of ["entry-food-search","inventory-food-search"])$(id).addEventListener("input",renderFoodOptions);
for(const id of ["entry-food-category","inventory-food-category"])$(id).addEventListener("change",renderFoodOptions);
$("recipe-food-search").addEventListener("input",refreshRecipeIngredientOptions);$("recipe-food-category").addEventListener("change",refreshRecipeIngredientOptions);
for(const key of ["protein","fat","carbs","fiber","energy"]){const control=$("analytics-visible-"+key);control.checked=analyticsVisibility[key];control.addEventListener("change",()=>{analyticsVisibility[key]=control.checked;localStorage.setItem("nutrition-analytics-visibility",JSON.stringify(analyticsVisibility));renderAnalytics();});}
$("analytics-range").addEventListener("change",e=>{analyticsRange=e.target.value;localStorage.setItem("nutrition-analytics-range",analyticsRange);renderAnalytics();});
$("analytics-energy-unit").value=energyGraphUnit;$("analytics-energy-unit").addEventListener("change",e=>{energyGraphUnit=e.target.value;localStorage.setItem("nutrition-energy-graph-unit",energyGraphUnit);renderAnalytics();});
$("chart-density").value=chartDensity;$("analytics-chart-density").value=chartDensity;for(const id of ["weight-chart-mode","analytics-chart-mode"])$(id).value=chartMode;for(const id of ["weight-chart-period","analytics-chart-period"])$(id).value=chartPeriod;
 for(const id of ["weight-chart-mode","analytics-chart-mode"])$(id).addEventListener("change",e=>{chartMode=e.target.value;localStorage.setItem("nutrition-chart-mode",chartMode);for(const other of ["weight-chart-mode","analytics-chart-mode"])$(other).value=chartMode;applyChartControlLabels();renderWeights();renderAnalytics();});
 for(const id of ["weight-chart-period","analytics-chart-period"])$(id).addEventListener("change",e=>{chartPeriod=e.target.value;localStorage.setItem("nutrition-chart-period",chartPeriod);for(const other of ["weight-chart-period","analytics-chart-period"])$(other).value=chartPeriod;renderWeights();renderAnalytics();});
 for(const id of ["chart-density","analytics-chart-density"])$(id).addEventListener("change",e=>{chartDensity=e.target.value;localStorage.setItem("nutrition-chart-density",chartDensity);$("chart-density").value=chartDensity;$("analytics-chart-density").value=chartDensity;renderWeights();renderAnalytics();});
startupStage="startup: weight form listener";
$("weight-form").addEventListener("submit",async e=>{e.preventDefault();const entered=Number($("weight-value").value),dt=$("weight-time").value;if(!Number.isFinite(entered)||entered<=0||!dt){alert(t("invalidWeight"));return;}let zone;try{zone=localDateTimeMetadata(dt);}catch(error){alert(error.message);return;}const value=weightToKg(entered,weightUnit),id=$("weight-id").value||uid();await storeRequest(db,"weights","readwrite","put",{id,...zone,date:dt.slice(0,10),value,note:$("weight-note").value.trim(),createdAt:editingWeight?.createdAt??new Date().toISOString()});resetWeight(true);await refresh();status(t("saved"));});
function recordBackupExport(){localStorage.setItem("nutrition-backup-exported-at",new Date().toISOString());localStorage.setItem("nutrition-backup-exported-date",dateKey());status(t("backupExported"));$("backup-reminder-status").textContent=t("backupExported");renderBackupReminderNotice();scheduleBackupReminder();scheduleWeeklyBackupReminder();}
async function exportJsonBackup({recordExport=true}={}){
 const backup=await makeBackup(db),timestamp=new Date().toISOString().replace(/[:.]/g,"-"),uniqueId=uid().replaceAll("-","").slice(0,8);
 download(`nutrition-tracker-backup-${timestamp}-${uniqueId}.json`,backup,"application/json");
 if(recordExport)recordBackupExport();return true;
}
startupStage="startup: backup and diagnostic listeners";
$("storage-diagnostic-run").addEventListener("click",()=>inspectCurrentStorage());
$("storage-diagnostic-view").addEventListener("click",event=>{event.preventDefault();const output=$("storage-diagnostic-output"),view=$("storage-diagnostic-view");output.hidden=!output.hidden;view.textContent=output.hidden?t("storageDiagnosticView"):t("storageDiagnosticHide");if(!output.hidden)output.scrollIntoView({block:"nearest"});});
$("storage-diagnostic-copy").addEventListener("click",()=>copyStorageDiagnostic());
$("export-backup").addEventListener("click",()=>exportJsonBackup().catch(error=>status(t("badBackup")+error.message)));
$("backup-due-export").addEventListener("click",()=>exportJsonBackup().catch(error=>status(t("badBackup")+error.message)));
$("import-backup").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{if(!confirmRestore())return;await restoreBackup(db,await file.text());await refresh();status(t("restored"));}catch(err){status(t("badBackup")+err.message);}finally{e.target.value="";}});
const csvCell=value=>{let s=String(value??"");if(typeof value==="string"&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return/[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};
const exportCSV=(filename,columns,rows)=>{const csv=[columns,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");download(filename,"\uFEFF"+csv,"text/csv;charset=utf-8");status(t("csvDone"));};
$("export-csv").addEventListener("click",()=>exportCSV("nutrition-diary.csv",["date","time","timestamp","time_zone","utc_offset_minutes","meal","food","amount","unit","protein_g","fat_g","carbohydrate_label_convention","declared_carbohydrate_g","available_carbohydrate_g","fibre_g","energy_kcal","note","preparation_profile_id","preparation_profile_name","quantity_basis","estimated","preparation_snapshot_json","combination_snapshot_json","beverage_volume_ml","ethanol_g","alcohol_energy_kcal","beverage_snapshot_json"],entries.map(e=>{const snapshot=e.sourceSnapshot??{},factor=(e.canonicalAmount??e.amount)/(snapshot.baseQuantity??e.baseQuantity??100),declared=snapshot.carbs==null?"":snapshot.carbs*factor,preparation=snapshot.preparationSnapshot,combination=snapshot.combinationSnapshot,beverage=snapshot.beverageSnapshot;return[e.date,e.time,e.timestamp??"",e.timeZone??"",e.utcOffsetMinutes??"",e.meal,e.foodName,e.amount,e.unit,e.nutrients.protein,e.nutrients.fat,snapshot.carbConvention??"eu",declared,e.nutrients.carbs,e.nutrients.fiber??"",e.nutrients.energy,e.note,preparation?.profileId??"",preparation?.profileName??"",preparation?.quantityBasis??"edible",preparation?.estimated===true,preparation?JSON.stringify(preparation):"",combination?JSON.stringify(combination):"",beverage?.volumeMl??"",beverage?.ethanolGrams??"",beverage?.alcoholEnergyKcal??"",beverage?JSON.stringify(beverage):""];})));
$("export-weight-csv").addEventListener("click",()=>exportCSV("nutrition-weight.csv",["timestamp","time_zone","utc_offset_minutes","weight_kg","display_weight","display_unit","note"],weights.map(w=>[w.timestamp,w.timeZone??"",w.utcOffsetMinutes??"",w.value,displayWeight(w.value),weightUnit,w.note])));
$("export-fluid-csv").addEventListener("click",()=>exportCSV("nutrition-fluids.csv",["date","time","timestamp","time_zone","utc_offset_minutes","kind","amount_ml","note"],fluids.map(x=>[x.date,x.time,x.timestamp??"",x.timeZone??"",x.utcOffsetMinutes??"",x.kind,x.amountMl,x.note??""])));
$("export-foods-csv").addEventListener("click",()=>exportCSV("nutrition-foods.csv",["id","name","category","unit","custom_unit","base_quantity","protein_g","fat_g","declared_carbohydrate_g","carbohydrate_label_convention","available_carbohydrate_g","fibre_g","declared_energy_kcal","energy_unit","note","package_info_json","preparations_json","beverage_info_json"],foods.map(f=>{const nutrients=scaleNutrients(f,f.baseQuantity);return[f.id,f.name,f.category??"other",f.unit,f.customUnit??"",f.baseQuantity,f.protein??"",f.fat??"",f.carbs??"",f.carbConvention??"eu",nutrients.carbs??"",f.fiber??"",f.energy??"",f.energyUnit??"kcal",f.note??"",f.packageInfo?JSON.stringify(f.packageInfo):"",f.preparations?JSON.stringify(f.preparations):"",f.beverageInfo?JSON.stringify(f.beverageInfo):""]})));
$("export-combinations-csv").addEventListener("click",()=>exportCSV("nutrition-combinations.csv",["combination_id","combination_name","description","servings","ingredient_food_id","ingredient_food_name","ingredient_amount","ingredient_unit","ingredient_preparation_id","ingredient_preparation_name","finished_beverage_volume_ml_per_serving","ethanol_g_per_serving","protein_per_serving_g","fat_per_serving_g","available_carbohydrate_per_serving_g","fibre_per_serving_g","energy_per_serving_kcal"],recipes.flatMap(recipe=>recipe.ingredients.map(ingredient=>{const food=foods.find(f=>f.id===ingredient.foodId),profile=food?getPreparationProfiles(food).find(item=>item.id===ingredient.preparationId):null,nutrients=recipeNutrients(recipe),componentName=ingredient.componentType==="direct-beverage"?t("beverage_"+ingredient.beverageKind):food?.name??"",componentId=ingredient.componentType==="direct-beverage"?"":ingredient.foodId??"",componentUnit=ingredient.componentType==="direct-beverage"?"ml":ingredient.unit??food?.unit??"";return[recipe.id,recipe.name,recipe.description??"",recipe.servings,componentId,componentName,ingredient.amount,componentUnit,ingredient.preparationId??"",profile?.name??"",recipe.beverageVolumeMlPerServing??"",calculateRecipeBeverage(recipe,foods).ethanolGrams??"",nutrients.protein??"",nutrients.fat??"",nutrients.carbs??"",nutrients.fiber??"",nutrients.energy??""]}))));
$("export-inventory-csv").addEventListener("click",()=>exportCSV("nutrition-inventory.csv",["date","time","timestamp","time_zone","utc_offset_minutes","food","transaction","quantity_delta","unit","note"],inventory.map(x=>{const f=foods.find(y=>y.id===x.foodId);return[x.date,x.time,x.timestamp??"",x.timeZone??"",x.utcOffsetMinutes??"",x.foodName??f?.name??"",x.kind,x.delta,x.unit?unitName(x.unit,x.customUnit):f?unitName(f.unit,f.customUnit):"",x.note];})));
function loadReminder(){
 let config;try{config=JSON.parse(localStorage.getItem("nutrition-reminder")||"null");}catch{}
 if(!config||typeof config!=="object")config={enabled:false,kind:"diary",time:"13:00"};
 $("reminder-enabled").checked=config.enabled===true;
 $("reminder-kind").value=config.kind==="weight"?"weight":"diary";
 const timeParts=String(config.time||"").split(":").map(Number),validTime=timeParts.length===2&&Number.isInteger(timeParts[0])&&Number.isInteger(timeParts[1])&&timeParts[0]>=0&&timeParts[0]<=23&&timeParts[1]>=0&&timeParts[1]<=59;
 $("reminder-time").value=validTime?config.time:"13:00";
 $("reminder-status").textContent=typeof Notification==="undefined"?t("reminderUnsupported"):Notification.permission==="granted"?t("reminderReady"):t("reminderPermissionNeeded");
}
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

function backupReminderConfig(){let c;try{c=JSON.parse(localStorage.getItem("nutrition-backup-reminder")||"null");}catch{}return c&&typeof c==="object"?{enabled:c.enabled!==false,time:c.time||"20:00"}:{enabled:true,time:"20:00"};}
function weeklyBackupReminderConfig(){let c;try{c=JSON.parse(localStorage.getItem("nutrition-weekly-backup-reminder")||"null");}catch{}return c&&typeof c==="object"?{enabled:c.enabled!==false,weekday:Number.isInteger(c.weekday)?c.weekday:6,time:c.time||"10:00"}:{enabled:true,weekday:6,time:"10:00"};}
function lastBackupTimestamp(){const x=localStorage.getItem("nutrition-backup-exported-at");if(x&&Number.isFinite(Date.parse(x)))return Date.parse(x);const old=localStorage.getItem("nutrition-backup-exported-date");if(!old)return null;if(old===dateKey())return Date.now();const p=Date.parse(old+"T23:59:59");return Number.isFinite(p)?p:null;}
function hasBackupData(){return entries.length+weights.length+foods.length+recipes.length+inventory.length+fluids.length>0;}
function backupDataFirstTimestamp(){
 if(!hasBackupData()){localStorage.removeItem("nutrition-backup-first-data-at");return null;}
 const stored=localStorage.getItem("nutrition-backup-first-data-at");if(stored&&Number.isFinite(Date.parse(stored)))return stored;
 const records=[...entries,...weights,...foods,...recipes,...inventory,...fluids],timestamps=[];
 for(const item of records){
  const candidates=[item.createdAt,item.timestamp,item.updatedAt,item.date&&item.time?item.date+"T"+item.time:item.date];
  for(const candidate of candidates){if(candidate==null||candidate==="")continue;const value=typeof candidate==="number"?candidate:Date.parse(candidate);if(Number.isFinite(value)){timestamps.push(value);break;}}
 }
 const first=new Date(timestamps.length?Math.min(...timestamps):Date.now()).toISOString();localStorage.setItem("nutrition-backup-first-data-at",first);return first;
}
function formatBackupDate(timestamp){return new Intl.DateTimeFormat(locale,{dateStyle:"medium"}).format(new Date(timestamp));}
function renderBackupReminderNotice(){
 const hasData=hasBackupData(),last=lastBackupTimestamp(),first=backupDataFirstTimestamp();
 const policy=resolveBackupReminderPolicy({hasData,firstDataAt:first,lastBackupAt:last,nowMs:Date.now()});
 $("backup-due-notice").hidden=!policy.due;
 if(policy.due){$("backup-due-message").textContent=last?t("backupNoticeOldBackup").replace("{date}",formatBackupDate(last)):t("backupNoticeNoBackup");}
 $("backup-last-external").textContent=t("backupLastExternalLabel")+": "+(last?formatBackupDate(last):t("backupNoticeNever"));
 $("backup-next-reminder").textContent=t("backupNextReminderLabel")+": "+(!hasData?t("backupNoticeNoData"):policy.due?t("backupNoticeDueNow"):formatBackupDate(policy.nextAtMs));
}
function showBackupNotification(title,body,tag){
  const options={body,tag,renotify:true,actions:[{action:"export-backup",title:t("reminderBackupAction")},{action:"dismiss-backup",title:t("reminderDismissAction")}],data:{action:"export-backup"}};
  const fallback=()=>{const notification=new Notification(title,{body,tag});notification.onclick=()=>{notification.close();exportJsonBackup().catch(error=>status(t("badBackup")+error.message));};};
  if("serviceWorker"in navigator){navigator.serviceWorker.getRegistration().then(reg=>{if(reg?.showNotification)return reg.showNotification(title,options);fallback();}).catch(fallback);}
  else fallback();
}
function showBackupReminder(){if(!hasBackupData()||typeof Notification==="undefined"||Notification.permission!=="granted"||localStorage.getItem("nutrition-backup-exported-date")===dateKey())return;localStorage.setItem("nutrition-backup-reminder-shown-date",dateKey());showBackupNotification(t("reminderTitle"),t("backupReminderBody"),"nutrition-backup-reminder");}
function showWeeklyBackupReminder(dueDate){if(!hasBackupData()||typeof Notification==="undefined"||Notification.permission!=="granted"||backupIsFresh(lastBackupTimestamp(),Date.now()))return;if(localStorage.getItem("nutrition-weekly-backup-reminder-shown-date")===dueDate)return;localStorage.setItem("nutrition-weekly-backup-reminder-shown-date",dueDate);showBackupNotification(t("reminderTitle"),t("weeklyBackupReminderBody"),"nutrition-weekly-backup-reminder");}
function scheduleBackupReminder(){if(backupReminderTimer)clearTimeout(backupReminderTimer);const c=backupReminderConfig();if(!hasBackupData()||!c.enabled||typeof Notification==="undefined"||Notification.permission!=="granted")return;const [h,m]=c.time.split(":").map(Number),now=new Date(),today=dateKey(),due=mostRecentDailyOccurrence(now,c.time),dueDate=[due.getFullYear(),String(due.getMonth()+1).padStart(2,"0"),String(due.getDate()).padStart(2,"0")].join("-"),exportedDate=localStorage.getItem("nutrition-backup-exported-date"),shownDate=localStorage.getItem("nutrition-backup-reminder-shown-date");if(exportedDate!==today&&exportedDate!==dueDate&&shownDate!==today&&shownDate!==dueDate)showBackupReminder();const next=new Date(now);next.setHours(h,m,0,0);if(next<=now)next.setDate(next.getDate()+1);backupReminderTimer=setTimeout(()=>{if(localStorage.getItem("nutrition-backup-exported-date")!==dateKey()&&localStorage.getItem("nutrition-backup-reminder-shown-date")!==dateKey())showBackupReminder();scheduleBackupReminder();},Math.max(1000,next.getTime()-now.getTime()));}
function scheduleWeeklyBackupReminder(){if(weeklyBackupReminderTimer)clearTimeout(weeklyBackupReminderTimer);const c=weeklyBackupReminderConfig();if(!hasBackupData()||!c.enabled||typeof Notification==="undefined"||Notification.permission!=="granted")return;const now=new Date(),due=mostRecentScheduledOccurrence(now,c.weekday,c.time),key=[due.getFullYear(),String(due.getMonth()+1).padStart(2,"0"),String(due.getDate()).padStart(2,"0")].join("-");if(due<=now&&!backupIsFresh(lastBackupTimestamp(),now.getTime())&&localStorage.getItem("nutrition-weekly-backup-reminder-shown-date")!==key){weeklyBackupReminderTimer=setTimeout(()=>{showWeeklyBackupReminder(key);scheduleWeeklyBackupReminder();},1000);return;}const next=nextScheduledOccurrence(now,c.weekday,c.time);weeklyBackupReminderTimer=setTimeout(()=>{const d=mostRecentScheduledOccurrence(new Date(),c.weekday,c.time),k=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");showWeeklyBackupReminder(k);scheduleWeeklyBackupReminder();},Math.max(1000,next.getTime()-now.getTime()));}
function loadBackupReminder(){const c=backupReminderConfig(),w=weeklyBackupReminderConfig();$("backup-reminder-enabled").checked=c.enabled;$("backup-reminder-time").value=c.time;$("weekly-backup-reminder-enabled").checked=w.enabled;$("weekly-backup-reminder-weekday").value=String(w.weekday);$("weekly-backup-reminder-time").value=w.time;const names={"en-US":["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],"en-GB":["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"],es:["domingo","lunes","martes","miércoles","jueves","viernes","sábado"],fr:["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"]}[locale];[...$("weekly-backup-reminder-weekday").options].forEach((o,i)=>o.textContent=names[i]);const p=typeof Notification==="undefined"?t("reminderUnsupported"):Notification.permission==="granted"?t("reminderReady"):t("reminderPermissionNeeded");$("backup-reminder-status").textContent=p;$("weekly-backup-reminder-status").textContent=p;renderBackupReminderNotice();}
$("backup-reminder-save").addEventListener("click",async()=>{const c={enabled:$("backup-reminder-enabled").checked,time:$("backup-reminder-time").value||"20:00"},w={enabled:$("weekly-backup-reminder-enabled").checked,weekday:Number($("weekly-backup-reminder-weekday").value),time:$("weekly-backup-reminder-time").value||"10:00"};if(c.enabled||w.enabled){if(typeof Notification==="undefined"){$("backup-reminder-status").textContent=t("reminderUnsupported");$("weekly-backup-reminder-status").textContent=t("reminderUnsupported");return;}if(Notification.permission!=="granted"){const p=await Notification.requestPermission();if(p!=="granted"){$("backup-reminder-status").textContent=t("reminderPermissionDenied");$("weekly-backup-reminder-status").textContent=t("reminderPermissionDenied");return;}}}localStorage.setItem("nutrition-backup-reminder",JSON.stringify(c));localStorage.setItem("nutrition-weekly-backup-reminder",JSON.stringify(w));scheduleBackupReminder();scheduleWeeklyBackupReminder();$("backup-reminder-status").textContent=c.enabled?t("backupReminderSaved"):t("backupReminderDisabled");$("weekly-backup-reminder-status").textContent=w.enabled?t("weeklyBackupReminderSaved"):t("weeklyBackupReminderDisabled");});
$("backup-reminder-snooze").addEventListener("click",()=>{const c=backupReminderConfig();if(!c.enabled||typeof Notification==="undefined"||Notification.permission!=="granted"){$("backup-reminder-status").textContent=t("reminderPermissionNeeded");return;}if(backupReminderTimer)clearTimeout(backupReminderTimer);if(backupReminderSnoozeTimer)clearTimeout(backupReminderSnoozeTimer);localStorage.removeItem("nutrition-backup-reminder-shown-date");backupReminderSnoozeTimer=setTimeout(()=>{if(localStorage.getItem("nutrition-backup-exported-date")!==dateKey())showBackupReminder();scheduleBackupReminder();},30*60*1000);$("backup-reminder-status").textContent=t("backupReminderSnoozed");});
$("weekly-backup-reminder-snooze").addEventListener("click",()=>{const c=weeklyBackupReminderConfig();if(!c.enabled||typeof Notification==="undefined"||Notification.permission!=="granted"){$("weekly-backup-reminder-status").textContent=t("reminderPermissionNeeded");return;}if(weeklyBackupReminderTimer)clearTimeout(weeklyBackupReminderTimer);if(weeklyBackupReminderSnoozeTimer)clearTimeout(weeklyBackupReminderSnoozeTimer);localStorage.removeItem("nutrition-weekly-backup-reminder-shown-date");weeklyBackupReminderSnoozeTimer=setTimeout(()=>{const d=mostRecentScheduledOccurrence(new Date(),c.weekday,c.time),k=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");showWeeklyBackupReminder(k);scheduleWeeklyBackupReminder();},30*60*1000);$("weekly-backup-reminder-status").textContent=t("weeklyBackupReminderSnoozed");});

$("reminder-save").addEventListener("click",async()=>{
 const config={enabled:$("reminder-enabled").checked,kind:$("reminder-kind").value,time:$("reminder-time").value||"13:00"};
 if(config.enabled){
  if(typeof Notification==="undefined"){$("reminder-status").textContent=t("reminderUnsupported");return;}
  if(Notification.permission!=="granted"){const permission=await Notification.requestPermission();if(permission!=="granted"){$("reminder-status").textContent=t("reminderPermissionDenied");return;}}
 }
 localStorage.setItem("nutrition-reminder",JSON.stringify(config));scheduleReminder();$("reminder-status").textContent=config.enabled?t("reminderSaved"):t("reminderDisabled");
});
$("backup-reminder-save").addEventListener("click",async()=>{
 const config={enabled:$("backup-reminder-enabled").checked,time:$("backup-reminder-time").value||"20:00"};
 if(config.enabled){
  if(typeof Notification==="undefined"){$("backup-reminder-status").textContent=t("reminderUnsupported");return;}
  if(Notification.permission!=="granted"){const permission=await Notification.requestPermission();if(permission!=="granted"){$("backup-reminder-status").textContent=t("reminderPermissionDenied");return;}}
 }
 localStorage.setItem("nutrition-backup-reminder",JSON.stringify(config));scheduleBackupReminder();$("backup-reminder-status").textContent=config.enabled?t("backupReminderSaved"):t("backupReminderDisabled");
});
$("backup-reminder-snooze").addEventListener("click",()=>{
 let config;try{config=JSON.parse(localStorage.getItem("nutrition-backup-reminder")||"{}");}catch{config={enabled:false};}
 if(!config.enabled||typeof Notification==="undefined"||Notification.permission!=="granted"){$("backup-reminder-status").textContent=t("reminderPermissionNeeded");return;}
 if(backupReminderTimer)clearTimeout(backupReminderTimer);if(backupReminderSnoozeTimer)clearTimeout(backupReminderSnoozeTimer);
 backupReminderSnoozeTimer=setTimeout(()=>{if(localStorage.getItem("nutrition-backup-exported-date")!==dateKey())showBackupReminder();scheduleBackupReminder();},30*60*1000);$("backup-reminder-status").textContent=t("backupReminderSnoozed");
});
$("reminder-snooze").addEventListener("click",()=>{
 if(!$("reminder-enabled").checked||typeof Notification==="undefined"||Notification.permission!=="granted"){$("reminder-status").textContent=t("reminderPermissionNeeded");return;}
 if(reminderTimer)clearTimeout(reminderTimer);if(reminderSnoozeTimer)clearTimeout(reminderSnoozeTimer);
 reminderSnoozeTimer=setTimeout(()=>{showReminder();scheduleReminder();},30*60*1000);$("reminder-status").textContent=t("reminderSnoozed");
});
$("theme").addEventListener("change",applyTheme);$("weight-unit").addEventListener("change",e=>{const previous=weightUnit,entered=Number($("weight-value").value);if($("weight-value").value&&Number.isFinite(entered)&&entered>0){const kg=weightToKg(entered,previous);weightUnit=e.target.value;$("weight-value").value=weightFromKg(kg,weightUnit);}else weightUnit=e.target.value;localStorage.setItem("nutrition-weight-unit",weightUnit);$("weight-value-label").textContent=weightUnit==="lb"?t("weightLb"):t("weightKg");renderWeights();});
startupStage="startup: restoring preferences";
weightRange=localStorage.getItem("nutrition-weight-range")||"90";weightHistoryLimit=localStorage.getItem("nutrition-weight-history-limit")||"20";analyticsRange=localStorage.getItem("nutrition-analytics-range")||"30";chartDensity=localStorage.getItem("nutrition-chart-density")||"12";chartMode=localStorage.getItem("nutrition-chart-mode")||"daily";chartPeriod=localStorage.getItem("nutrition-chart-period")||"7";$("weight-range").value=weightRange;$("weight-history-limit").value=weightHistoryLimit;$("analytics-range").value=analyticsRange;$("analytics-energy-unit").value=energyGraphUnit;$("chart-density").value=chartDensity;$("analytics-chart-density").value=chartDensity;
startupStage="startup: resetting forms";resetWeight(true);
startupStage="startup: applying locale";applyLocale();
startupStage="startup: applying theme";applyTheme();
startupStage="startup: loading reminders";loadReminder();loadBackupReminder();
startupStage="startup: initial data refresh";await refresh();
startupStage="startup: finalizing";resetRecipe();$("entry-time").value=localDateTime();updateTimeZoneInfo();scheduleReminder();scheduleBackupReminder();scheduleWeeklyBackupReminder();startupStage="ready";
let updateCompletionMessage="",updateCompletionTimer=null;
function announceUpdateCompletion(message){updateCompletionMessage=message;$("update-status-header").textContent=message;$("update-status").textContent=message;if(updateCompletionTimer)clearTimeout(updateCompletionTimer);updateCompletionTimer=setTimeout(()=>{if(updateCompletionMessage!==message)return;updateCompletionMessage="";if($("update-status-header").textContent===message)$("update-status-header").textContent="";if($("update-status").textContent===message)$("update-status").textContent=t("updateCurrent");},10000);}
const pendingUpdateFrom=localStorage.getItem("nutrition-update-install-from-version");
if(pendingUpdateFrom){
 localStorage.removeItem("nutrition-update-install-from-version");
 const completed=pendingUpdateFrom!==APP_VERSION,message=completed?t("updateInstalled").replace("{version}",APP_VERSION):t("updateNotCompleted");
 if(completed)announceUpdateCompletion(message);else{updateCompletionMessage=message;$("update-status-header").textContent=message;$("update-status").textContent=message;}
 const returnTab=localStorage.getItem("nutrition-update-return-tab");localStorage.removeItem("nutrition-update-return-tab");
 if(completed&&["diary","foods","recipes","inventory","weight","analytics","data","settings"].includes(returnTab))showTab(returnTab);
}
async function consumeServiceWorkerUpdateNotice(){
 try{
  const cache=await caches.open("nutrition-tracker-shell-v86"),key="./__nutrition_tracker_update__",marker=await cache.match(key);
  if(marker){await cache.delete(key);if(!pendingUpdateFrom)announceUpdateCompletion(t("updateInstalled").replace("{version}",APP_VERSION));}
 }catch{}
}
if("caches"in window)consumeServiceWorkerUpdateNotice();
if("serviceWorker"in navigator){
 let appRegistration=null,updateReloading=false,updateCheckInProgress=false,lastUpdateCheckAt=0,waitingVersionRequestFor=null;
 const updateStatus=$("update-status"),checkUpdatesButton=$("check-updates"),applyUpdateButton=$("apply-update"),headerUpdateButton=$("update-notice-header"),backupDialog=$("update-backup-dialog");
 function renderWaitingUpdateVersion(version){
  waitingUpdateVersion=version;
  const label=t("updateAvailableVersion").replace("{version}",version);
  updateStatus.textContent=label;headerUpdateButton.textContent=label;headerUpdateButton.setAttribute("aria-label",label);
 }
 function requestWaitingUpdateVersion(waiting){
  if(waitingVersionRequestFor===waiting)return;
  waitingVersionRequestFor=waiting;
  const channel=new MessageChannel();let received=false;
  channel.port1.onmessage=event=>{received=true;channel.port1.close();const version=event.data?.version;if(version&&appRegistration?.waiting===waiting)renderWaitingUpdateVersion(version);};
  waiting.postMessage({type:"GET_VERSION"},[channel.port2]);
  window.setTimeout(async()=>{
   if(received||waitingVersionRequestFor!==waiting||appRegistration?.waiting!==waiting)return;
   try{const response=await fetch(waiting.scriptURL,{cache:"no-store"});const source=await response.text();const version=source.match(/const APP_VERSION="(v\d+\.\d+\.\d+)"/)?.[1];if(response.ok&&version&&appRegistration?.waiting===waiting)renderWaitingUpdateVersion(version);}catch{}
  },1800);
 }
 function showWaitingUpdate(){
  if(!appRegistration)return;
  const waiting=!!appRegistration.waiting&&!!navigator.serviceWorker.controller;
  applyUpdateButton.hidden=!waiting;headerUpdateButton.hidden=!waiting;
  if(waiting){
   const label=t("updateAvailableVersion").replace("{version}",waitingUpdateVersion||t("versionChecking"));
   updateStatus.textContent=label;headerUpdateButton.textContent=label;headerUpdateButton.setAttribute("aria-label",label);
   requestWaitingUpdateVersion(appRegistration.waiting);
  }else{
   updateStatus.textContent=updateCompletionMessage||t("updateCurrent");$("update-status-header").textContent="";
   waitingUpdateVersion="";waitingVersionRequestFor=null;
  }
 }
 async function checkForAppUpdates(showProgress=false,force=false){
  if(updateCheckInProgress)return;
  if(!force&&Date.now()-lastUpdateCheckAt<60000)return;
  lastUpdateCheckAt=Date.now();updateCheckInProgress=true;if(showProgress){checkUpdatesButton.disabled=true;updateStatus.textContent=t("updateChecking");}
  try{
   if(!appRegistration){
    appRegistration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});
    appRegistration.addEventListener("updatefound",()=>{
     const installing=appRegistration.installing;if(!installing)return;
     if(showProgress)updateStatus.textContent=t("updateDownloading");
     installing.addEventListener("statechange",()=>{if(installing.state==="installed")showWaitingUpdate();});
    });
   }
   await appRegistration.update();
   if(appRegistration.waiting&&navigator.serviceWorker.controller)showWaitingUpdate();
   else if(appRegistration.installing){if(showProgress)updateStatus.textContent=t("updateDownloading");}
   else showWaitingUpdate();
  }catch{if(showProgress)updateStatus.textContent=t("updateCheckFailed");}
  finally{updateCheckInProgress=false;if(showProgress)checkUpdatesButton.disabled=false;}
 }
 function installWaitingUpdate(){
  const waiting=appRegistration?.waiting;if(!waiting){showWaitingUpdate();return;}
  localStorage.setItem("nutrition-update-install-from-version",APP_VERSION);
  localStorage.setItem("nutrition-update-return-tab",document.querySelector(".panel:not([hidden])")?.id||"diary");
  applyUpdateButton.disabled=true;headerUpdateButton.disabled=true;checkUpdatesButton.disabled=true;
  updateStatus.textContent=t("updateApplying");$("update-status-header").textContent=t("updateApplying");
  waiting.postMessage({type:"SKIP_WAITING"});
 }
 function requestUpdateInstall(){
  if(!appRegistration?.waiting){checkForAppUpdates(true,true);return;}
  if(!backupIsFresh(lastBackupTimestamp(),Date.now())){
   const last=lastBackupTimestamp();
   $("update-backup-last-date").textContent=last==null?t("updateBackupNever"):t("updateBackupOld").replace("{date}",new Date(last).toLocaleString(locale));
   $("update-backup-export").hidden=false;$("update-install-without-backup").hidden=false;$("update-install-after-backup").hidden=true;$("update-backup-export-status").textContent="";
   if(typeof backupDialog.showModal==="function")backupDialog.showModal();
   else if(confirm(t("updateBackupWarning")+" "+t("updateBackupSkipConfirm")))installWaitingUpdate();
   return;
  }
  installWaitingUpdate();
 }
 checkUpdatesButton.addEventListener("click",()=>checkForAppUpdates(true,true));
 applyUpdateButton.addEventListener("click",requestUpdateInstall);
 headerUpdateButton.addEventListener("click",requestUpdateInstall);
 $("update-backup-export").addEventListener("click",async()=>{
  const button=$("update-backup-export");button.disabled=true;
  try{await exportJsonBackup({recordExport:false});button.hidden=true;$("update-install-without-backup").hidden=true;$("update-install-after-backup").hidden=false;$("update-backup-export-status").textContent=t("updateBackupStarted");}
  catch(error){$("update-backup-export-status").textContent=t("badBackup")+error.message;}
  finally{button.disabled=false;}
 });
 $("update-install-after-backup").addEventListener("click",()=>{recordBackupExport();backupDialog.close();installWaitingUpdate();});
 $("update-install-without-backup").addEventListener("click",()=>{if(confirm(t("updateBackupSkipConfirm"))){backupDialog.close();installWaitingUpdate();}});
 $("update-backup-cancel").addEventListener("click",()=>backupDialog.close());
 navigator.serviceWorker.addEventListener("controllerchange",()=>{if(updateReloading)return;updateReloading=true;updateStatus.textContent=t("updateReloading");window.location.reload();});
 triggerUpdateCheck=()=>checkForAppUpdates(false);
 window.addEventListener("focus",()=>checkForAppUpdates(false));
 window.addEventListener("pageshow",()=>checkForAppUpdates(false));
 window.addEventListener("online",()=>checkForAppUpdates(false));
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkForAppUpdates(false);});
 window.setInterval(()=>{if(!document.hidden)checkForAppUpdates(false,true);},6*60*60*1000);
 checkForAppUpdates(false,true);
}

if("serviceWorker"in navigator){
 navigator.serviceWorker.addEventListener("message",event=>{if(event.data?.type==="EXPORT_JSON_BACKUP")exportJsonBackup().catch(error=>status(t("badBackup")+error.message));});
 const launchUrl=new URL(window.location.href);
 if(launchUrl.searchParams.get("action")==="export-backup"){
  launchUrl.searchParams.delete("action");history.replaceState(null,"",launchUrl);
  exportJsonBackup().catch(error=>status(t("badBackup")+error.message));
 }
}
