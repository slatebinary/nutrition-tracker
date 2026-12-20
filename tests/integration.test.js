import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {messages} from "../src/i18n.js";
import {defaultFoodQuantity,localDateTimeSnapshot,dateKey,nutrientMassExceedsBasis,validateFood} from "../src/core.js";
import {aggregateDaily,summarizePeriodAverages,rollingAverageSeries,fixedAverageSeries,timeScalePositions} from "../src/analytics.js";
import {backupIsFresh,mostRecentDailyOccurrence,mostRecentScheduledOccurrence,nextScheduledOccurrence,resolveBackupReminderPolicy} from "../src/backup-reminders.js";
import {defaultBeverageVolumePerFoodUnit} from "../src/consumption.js";
import {getPreparationPresets,scalePreparationNutrients,validatePreparationProfiles} from "../src/preparations.js";

test("every statically referenced application element exists in the HTML shell",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const ids=[...app.matchAll(/\$\("([a-z0-9-]+)"\)/g)].map(m=>m[1]);
 const present=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 const missing=[...new Set(ids)].filter(id=>!present.has(id));
 assert.deepEqual(missing,[]);
});
test("locale rendering safely skips optional elements missing from the HTML shell",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const start=app.indexOf("const map={",app.indexOf("function applyLocale"));
 const end=app.indexOf("};",start);
 assert.ok(start>=0&&end>start,"applyLocale translation map exists");
 const ids=[...app.slice(start,end).matchAll(/"([^"]+)":/g)].map(m=>m[1]);
 const present=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 assert.deepEqual([...new Set(ids)].filter(id=>!present.has(id)),[]);
 assert.ok(app.includes("const el=$(id);if(!el)continue;"));
});
test("all four locales expose the same translation keys",()=>{
 const locales=Object.keys(messages),baseline=Object.keys(messages[locales[0]]).sort();
 for(const locale of locales.slice(1))assert.deepEqual(Object.keys(messages[locale]).sort(),baseline,locale);
 assert.deepEqual(locales.sort(),["en-GB","en-US","es","fr"]);
});
test("PWA manifest is valid and has a standalone start scope",async()=>{
 const manifest=JSON.parse(await readFile(new URL("../manifest.webmanifest",import.meta.url),"utf8"));
 assert.equal(manifest.display,"standalone");assert.ok(manifest.start_url);assert.ok(manifest.scope);assert.ok(manifest.icons.length);
});
test("all service-worker precache assets exist",async()=>{
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 const match=sw.match(/const ASSETS=(\[[^;]+\]);/);
 assert.ok(match,"precache asset list is present");
 const assets=JSON.parse(match[1]);
 for(const asset of assets){const path=asset.replace(/^\.\//,"")||"index.html";await readFile(new URL("../"+path,import.meta.url));}
});

test("application version is synchronized across package, HTML and runtime",async()=>{
 const pkg=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.equal(pkg.version,"0.13.4");assert.match(app,/APP_VERSION="v0.13.4"/);assert.match(html,/v0.13.4/);const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");assert.match(sw,/APP_VERSION="v0.13.4"/);
});
test("duplicate food names warn and offer the existing food or a distinct name",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/function normalizeFoodName\(name\)/);
 assert.ok(app.includes(String.raw`.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase()`));
 assert.match(app,/function findFoodNameDuplicate\(name,excludeId=""\)/);
 assert.match(app,/if\(findFoodNameDuplicate\(\$\("food-name"\)\.value,\$\("food-id"\)\.value\)\)/);
 assert.match(app,/\$\("food-name"\)\.addEventListener\("input",updateFoodDuplicateWarning\)/);
 assert.match(i18n,/foodNameDuplicateWarningMessages/);
 for(const id of ["food-duplicate-warning","food-duplicate-title","food-duplicate-body","food-duplicate-existing-name","food-duplicate-open","food-duplicate-rename"])assert.match(html,new RegExp('id="'+id+'"'));
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].foodDuplicateTitle,locale);assert.ok(messages[locale].foodDuplicateBody,locale);assert.ok(messages[locale].foodDuplicateExisting,locale);assert.ok(messages[locale].foodDuplicateRename,locale);assert.ok(messages[locale].foodDuplicateDiscardConfirm,locale);}
});
test("System appearance follows the device preference and updates when it changes",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/const systemThemeMedia=window\.matchMedia\?\.\("\(prefers-color-scheme: dark\)"\)\?\?null/);
 assert.match(app,/const resolved=preference==="system"\?\(systemThemeMedia\?\(systemThemeMedia\.matches\?"dark":"light"\):"system"\):preference/);
 assert.match(app,/systemThemeMedia\.addEventListener\("change",updateSystemTheme\)/);
 assert.match(app,/if\(\$\("theme"\)\.value==="system"\)applyTheme\(\)/);
 assert.match(app,/themeColor\.setAttribute\("content",resolved==="dark"\?"#0b1217":"#18232d"\)/);
});
test("header places Share app after the version and before one update notice",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const version=html.indexOf('id="app-version-header"'),share=html.indexOf('id="app-share"'),update=html.indexOf('id="update-notice-header"');
 assert.ok(version>=0&&version<share&&share<update);
 assert.doesNotMatch(app,/update-status-header"\)\.textContent=(?:updateLabel|label)/);
});
test("analytics module is included in the offline service-worker shell",async()=>{
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(sw,/nutrition-tracker-shell-v87/);
 assert.match(sw,/\.\/src\/analytics\.js/);
 assert.match(sw,/\.\/src\/recipes\.js/);
 await readFile(new URL("../src/analytics.js",import.meta.url));
});
test("settings and analytics panels have independent navigation targets",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 for(const id of ["settings","analytics","weight-cancel","weight-id","weight-range","weight-history-limit","analytics-range"])assert.match(html,new RegExp('id="'+id+'"'));
});

test("recipes and reminders remain local-only; barcode lookup is absent",async()=>{
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(sw,/nutrition-tracker-shell-v87/);
 assert.match(sw,/\.\/src\/recipes\.js/);
 await readFile(new URL("../src/recipes.js",import.meta.url));
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.doesNotMatch(app,/world\.openfoodfacts\.org/);
 assert.doesNotMatch(app,/barcode-lookup/);
 assert.doesNotMatch(html,/barcode-lookup|food-barcode/);
 assert.match(app,/scheduleReminder/);
 assert.match(app,/showNotification/);
});
test("daily reminder settings are loaded before the initial data refresh",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.ok(app.includes("function loadReminder()"));
 assert.ok(app.includes('localStorage.getItem("nutrition-reminder")'));
 for(const id of ["reminder-enabled","reminder-kind","reminder-time","reminder-status"])assert.match(html,new RegExp('id="'+id+'"'));
 const loadIndex=app.indexOf('startupStage="startup: loading reminders";loadReminder()');
 const refreshIndex=app.indexOf('startupStage="startup: initial data refresh";await refresh()');
 assert.ok(loadIndex>=0&&refreshIndex>loadIndex,"reminder settings load before the initial database refresh");
});
test("daily JSON backup reminder is independent, localized and exportable from notification actions",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(html,/id="backup-reminder-enabled"/);assert.match(html,/id="backup-reminder-time"[^>]*value="20:00"/);
 assert.match(app,/nutrition-backup-reminder/);assert.match(app,/nutrition-backup-exported-date/);assert.match(app,/function scheduleBackupReminder/);assert.match(app,/EXPORT_JSON_BACKUP/);
 assert.match(sw,/export-backup/);
 assert.match(sw,/const isBackup=notification\.tag==="nutrition-backup-reminder"/);
 assert.match(sw,/if\(!isBackup\)/);
 assert.match(sw,/const dismiss=isBackup&&event\.action==="dismiss-backup"/);
 assert.match(sw,/if\(dismiss\)\{/);assert.match(sw,/DISMISS_BACKUP_NOTICE/);assert.match(sw,/openWindow\("\.\/\?action=dismiss-backup"\)/);
 assert.match(sw,/client\.focus\(\)\.then\(focused=>\{focused\.postMessage\(\{type:"EXPORT_JSON_BACKUP"\}\)/);
 assert.match(sw,/openWindow\("\.\/\?action=export-backup"\)/);
 assert.match(app,/actions:\[\{action:"export-backup",title:t\("reminderBackupAction"\)\},\{action:"dismiss-backup",title:t\("reminderDismissAction"\)\}\]/);
 assert.match(app,/notification\.onclick=\(\)=>\{notification\.close\(\);exportJsonBackup\(\)/);
 assert.match(html,/id="backup-due-dismiss"/);assert.match(app,/nutrition-backup-notice-dismissed-date/);assert.match(app,/backup-due-dismiss/);assert.match(sw,/DISMISS_BACKUP_NOTICE/);assert.match(sw,/action==="dismiss-backup"/);for(const locale of Object.keys(messages)){assert.ok(messages[locale].backupReminderBody,locale);assert.ok(messages[locale].reminderBackupAction,locale);assert.ok(messages[locale].reminderDismissAction,locale);}
});
test("database v4 adds fluid and settings stores and keeps v2/v3 backup restore compatibility",async()=>{
 const core=await readFile(new URL("../src/core.js",import.meta.url),"utf8");
 assert.match(core,/DB_VERSION = 4/);
 assert.match(core,/create\("recipes"/);
 assert.match(core,/p\.schemaVersion===2/);
});

test("weight edit action brings the update form into view and trend charts show date endpoints",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/function editWeight\(id\)[\s\S]*?scrollIntoView/);
 assert.match(app,/function resetWeight\(closeForm=false\)/);
 assert.match(app,/resetWeight\(true\)/);
 assert.match(app,/weight-add/);
 assert.match(app,/focus\(\{preventScroll:true\}\)/);
 assert.match(app,/\$\("weight-unit"\)\.value=weightUnit/);
 assert.match(app,/toLocaleDateString\(locale,\{month:"short",day:"numeric"\}\)/);
 assert.match(app,/chartTitle\.textContent/);
});
test("recipe editor explains ingredient measurement units",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/id="recipe-units-hint"/);
 assert.doesNotMatch(html,/barcode-lookup|food-barcode/);
});

test("weight and nutrition charts use compact graphics with explicit older/newer navigation",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(app,/const older=document\.createElement\("button"\)/);assert.match(app,/const newer=document\.createElement\("button"\)/);
 assert.match(app,/older\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex-1,true\)\)/);assert.match(app,/newer\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex\+1,true\)\)/);assert.doesNotMatch(app,/const move=direction/);
 assert.match(app,/svg\.setAttribute\("height",String\(height\)\)/);assert.match(app,/height=174/);
 assert.match(app,/font-size","10"/);assert.match(css,/\.weight-chart\{[^}]*height:174px/);
});
test("weight and nutrition charts scroll horizontally through full history",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(app,/svg\.style\.width=width\+"px"/);assert.match(app,/chartDensity==="all"/);assert.match(app,/renderScrollableChart\(host,data,t\("weightTrend"\)/);assert.match(app,/renderScrollableChart\(chart,buildChartSeries\(raw,false\),label,unit\)/);assert.match(html,/id="chart-density"/);assert.match(html,/id="analytics-chart-density"/);assert.match(css,/\.chart-wrap\{[^}]*overflow-x:auto/);assert.doesNotMatch(app,/function renderPagedChart\(/);
});
test("navigation groups related sections and avoids an eight-item primary tab bar",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(html,/<nav class="tabs"/);assert.match(html,/id="library-subnav"/);assert.match(html,/id="progress-subnav"/);assert.match(html,/id="more-subnav"/);
 assert.match(css,/\.tabs\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.doesNotMatch(css,/\.tabs\{display:flex;gap:[^}]*overflow-x:auto/);
});


test("diary defaults to one unit and Lunch; declared energy supports kcal and kJ",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="entry-amount"[^>]*value="1"/);
 assert.match(html,/option value="lunch" selected/);
 assert.match(html,/id="food-energy-unit"/);
 assert.match(html,/id="analytics-energy-unit"/);
 assert.match(app,/enteredEnergyUnit==="kJ"\?energyInput\/4\.184:energyInput/);
 assert.match(app,/energyUnit==="kJ"\?4\.184:1/);
 assert.match(app,/localStorage\.setItem\("nutrition-energy-graph-unit",energyGraphUnit\)/);
});


test("System language preference falls back to English US for unsupported locales",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(html,/option value="system" selected>System/);
 assert.match(html,/id="app-version-label"/);
 assert.match(html,/id="app-version-header">v0.13.4/);
 assert.match(app,/\$\("app-version-header"\)\.textContent=APP_VERSION/);
 assert.match(app,/languagePreference=localStorage\.getItem\("nutrition-locale"\)\|\|"system"/);
 assert.match(app,/window\.addEventListener\("languagechange"/);
 assert.match(i18n,/if\(l==="en-us"\)return"en-US";return"en-US"/);
 assert.match(i18n,/s!=="system"&&messages\[s\]/);
 for(const locale of Object.keys(messages)){
  assert.ok(messages[locale].system);
  assert.ok(messages[locale].applicationInfo);
  assert.ok(messages[locale].appVersion);
 }
});

test("diary and recipe amounts accept decimal separators with up to three fractional digits",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="entry-amount" type="text" inputmode="decimal" pattern="[^"]*0,3/);
 assert.match(app,/function constrainDecimalInput\([\s\S]*?\.slice\(0,3\)/);
 assert.match(app,/const decimalNumber=value=>Number\(String\(value\)\.replace\(",", "\."\)\)/);
 assert.match(app,/fmt\(e\.amount,3\)/);
 assert.match(app,/fmt\(i\.amount,3\)/);
 assert.match(app,/amount\.type="text"/);
});

test("package metadata, quantity selectors and version-copy controls are present",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const core=await readFile(new URL("../src/core.js",import.meta.url),"utf8");
 for(const id of ["food-gross","food-net","food-drained","food-nutrition-basis","food-package-name","food-portions","food-portion-name","food-portion-weight","entry-unit","inventory-unit","app-version-copy","app-version-copy-settings"])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(app,/navigator\.clipboard\?\.writeText/);
 assert.match(app,/foodQuantityInBasis/);
 assert.match(app,/sort\(\(a,b\)=>b\.time\.localeCompare\(a\.time\)/);
 assert.match(app,/b\.date\+b\.time\)\.localeCompare\(a\.date\+a\.time/);
 assert.match(core,/Gross weight cannot be less than net weight/);
 assert.match(core,/Drained weight cannot exceed net weight/);
});


test("food editor is collapsed by default and saved foods have a separate subsection",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/<button type="button" id="food-add-toggle" aria-expanded="false">Add new food<\/button>/);
 assert.match(html,/<form id="food-form" class="form-grid" hidden>/);
 assert.match(html,/id="saved-foods-heading"/);assert.match(html,/id="food-list"/);
 assert.match(html,/id="food-package-name" maxlength="32" placeholder="For example, can"/);
 assert.match(html,/id="food-portion-name" maxlength="32" placeholder="For example, fish"/);
 assert.doesNotMatch(html,/id="food-package-name"[^>]*value=/);
 assert.doesNotMatch(html,/id="food-portion-name"[^>]*value=/);
 assert.match(app,/function showFoodForm\(open\)/);
 assert.match(app,/function editFood\(id\)[\s\S]*?showFoodForm\(true\)/);
 assert.match(app,/function resetFood\(\)[\s\S]*?showFoodForm\(false\)/);
 assert.match(app,/food-add-toggle"\)\.addEventListener\("click"/);
 for(const locale of Object.keys(messages)){
  assert.ok(messages[locale].addNewFood);
  assert.ok(messages[locale].closeFoodForm);
  assert.ok(messages[locale].savedFoods);
 }
});



test("saved food library shows default-profile nutrition beside each food name",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/const profiles=getPreparationProfiles\(f\),defaultProfile=profiles\.find\(profile=>profile\.isDefault\)\|\|profiles\[0\]/);
 assert.match(app,/nutritionSummary\.className="food-nutrition-summary"/);
 assert.match(app,/nutritionSummary\.textContent=profiles\.map\(profile=>/);
 assert.match(app,/profileLabel\+" — "\+\(parts\.length\?parts\.join\(" · "\):t\("nutritionNotEntered"\)\)/);
 assert.match(app,/info\.append\(name,categoryLabel,nutritionSummary,details\)/);
 assert.match(app,/checkEnergy\(\{\.\.\.profileNutrients,baseQuantity:reference\.quantity\}\)/);
 for(const locale of Object.keys(messages))assert.ok(messages[locale].nutritionNotEntered,locale);
 assert.match(i18n,/nutritionNotEntered:/);
});

test("saved food and combination libraries support search, filters, favourites and compact details",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 for(const id of ["food-list-search","food-list-category","food-list-favourites","food-sort","saved-combinations-heading","recipe-list-search","recipe-list-favourites","recipe-sort"])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(app,/function renderFoods\([\s\S]*?noFoodMatches/);
 assert.match(app,/function renderRecipes\([\s\S]*?noCombinationMatches/);
 assert.match(app,/favorite:old\?\.favorite===true/);
 assert.match(app,/legacyFavouriteFoodIds/);
 assert.match(app,/food\.favorite===true/);
 assert.match(app,/recipe\.favorite===true/);
 assert.match(app,/nutrition-favourite-foods/);
 assert.match(sw,/type==="GET_VERSION"/);
 assert.match(app,/type:"GET_VERSION"/);
 for(const locale of Object.keys(messages)){
  for(const key of ["savedCombinations","searchSavedFoods","searchSavedCombinations","favouritesOnly","sortFavouritesFirst","sortRecentlyUsed","viewDetails","noFoodMatches","noCombinationMatches","updateAvailableVersion"])assert.ok(messages[locale][key],locale+":"+key);
 }
});
test("food categories are saved, legacy foods default to Other, and library supports alphabetical views",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="food-category"/);
 assert.match(html,/id="food-sort"/);
 assert.match(app,/category:\$\("food-category"\)\.value/);
 assert.match(app,/food-category"\)\.value=f\.category\|\|"other"/);
 assert.match(app,/const category=f\.category\|\|"other"/);
 assert.match(app,/categoryName\(a\)\.localeCompare\(categoryName\(b\)/);
 assert.match(app,/byName\(a,b\)/);
 assert.match(app,/food-sort"\)\.addEventListener\("change",renderFoods\)/);
 for(const locale of Object.keys(messages)){
  for(const key of ["foodCategory","sortFoods","sortName","sortCategory","category_vegetables","category_fruits","category_meat","category_fish-seafood","category_dairy","category_eggs","category_fats-oils","category_nuts-seeds","category_grains-legumes","category_prepared","category_beverages","category_other"])assert.ok(messages[locale][key],locale+":"+key);
 }
});


test("food category selector always builds the complete 12-category list for editing and all locales",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 const categories=["vegetables","fruits","meat","fish-seafood","dairy","eggs","fats-oils","nuts-seeds","grains-legumes","prepared","beverages","other"];
 assert.ok(app.includes("function renderFoodCategoryOptions()"));
 assert.ok(app.includes("select.replaceChildren(...FOOD_CATEGORIES.map"));
 assert.ok(app.includes("renderFoodCategoryOptions();"));
 assert.ok(app.includes('$("food-category").value=f.category||"other"'));
 assert.match(html,/id="food-category"/);
 for(const locale of Object.keys(messages))for(const category of categories)assert.ok(messages[locale]["category_"+category],locale+":"+category);
 assert.match(i18n,/category_fish-seafood/);
});


test("package and portion unit examples are localized placeholders, not input values",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(html,/id="food-package-name" maxlength="32" placeholder="For example, can"/);
 assert.match(html,/id="food-portion-name" maxlength="32" placeholder="For example, fish"/);
 assert.doesNotMatch(html,/id="food-package-name"[^>]*value=/);
 assert.doesNotMatch(html,/id="food-portion-name"[^>]*value=/);
 assert.ok(app.includes('$("food-package-name").placeholder=t("packageNameExample")'));
 assert.ok(app.includes('$("food-portion-name").placeholder=t("portionNameExample")'));
 for(const key of ["packageNameExample","portionNameExample"])assert.equal((i18n.match(new RegExp(key+':',"g"))||[]).length,4,key);
});


test("package and portion example placeholders are hidden on focus",async()=>{
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(css,/#food-package-name:focus::placeholder,#food-portion-name:focus::placeholder\{color:transparent;\}/);
});


test("PWA explicitly checks for service-worker updates and reloads after controller replacement",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/register\("\.\/sw\.js",\{updateViaCache:"none"\}\)/);
 assert.match(app,/await appRegistration\.update\(\)/);
 assert.match(app,/navigator\.serviceWorker\.addEventListener\("controllerchange"/);
 assert.match(app,/window\.location\.reload\(\)/);
});


test("recipe food selector has a usable width and ingredient defaults follow the selected quantity unit",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(app,/recipe-food-select/);
 assert.match(app,/amount\.value=ingredient\.amount\?\?"1"/);
 assert.match(app,/defaultFoodQuantity\(food,unit\.value\)/);
 assert.match(app,/select\.addEventListener\("change",\(\)=>\{syncUnits\(\);setDefaultAmount\(\);\}\)/);
 assert.match(app,/unit\.addEventListener\("change",setDefaultAmount\)/);
 assert.match(css,/\.recipe-ingredient-row \.recipe-food-select\{display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;\}/);
 assert.match(css,/\.recipe-ingredient-row \.recipe-food-select\{grid-column:1\/-1;\}/);
});


test("adding a food refreshes existing recipe ingredient dropdowns without losing selections",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/renderFoodOptions\(\);refreshRecipeIngredientOptions\(\);renderFoods\(\)/);
 assert.match(app,/function refreshRecipeIngredientOptions\(\)/);
 assert.match(app,/row\.querySelector\("\.recipe-food-select"\),unit=row\.querySelector\("\.recipe-unit-select"\),selectedFoodId=select\.value,selectedUnit=unit\.value/);
 assert.match(app,/foods\.some\(food=>food\.id===selectedFoodId\)\?selectedFoodId:""/);
 assert.match(app,/populateQuantityUnits\(unit,food,selectedUnit\)/);
 assert.match(app,/unit\.className="recipe-unit-select"/);
});


test("saved foods can be duplicated into independent editable food records",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/actionButton\(t\("duplicateFood"\),\(\)=>duplicateFood\(f\.id\)\)/);
 assert.ok(app.includes('function duplicateFood(id){const f=foods.find(item=>item.id===id);if(!f)return;editFood(id);$("food-id").value="";$("food-name").value=f.name+" ("+t("copySuffix")+")";updateFoodDuplicateWarning();$("food-name").focus();}'));
 assert.match(app,/const id=\$\("food-id"\)\.value\|\|uid\(\)/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].duplicateFood,locale);assert.ok(messages[locale].copySuffix,locale);}
 assert.match(i18n,/foodDuplicateMessages/);
});


test("default diary and recipe quantities follow the food reference unit and basis quantity",()=>{
 const grams={unit:"g",baseQuantity:100},millilitres={unit:"ml",baseQuantity:250},pieces={unit:"piece",baseQuantity:3},serving={unit:"serving",baseQuantity:2};
 assert.equal(defaultFoodQuantity(grams,"g"),100);assert.equal(defaultFoodQuantity(grams,"piece"),1);assert.equal(defaultFoodQuantity(millilitres,"ml"),250);assert.equal(defaultFoodQuantity(millilitres,"g"),100);assert.equal(defaultFoodQuantity(pieces,"piece"),3);assert.equal(defaultFoodQuantity(pieces,"g"),100);assert.equal(defaultFoodQuantity(serving,"serving"),2);assert.equal(defaultFoodQuantity(serving,"package"),1);
});

test("diary food selector includes saved recipes as direct serving options",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/function recipeDiaryFood\(recipe\)/);assert.match(app,/function resolveDiaryFood\(id\)/);assert.match(app,/fillFoodSelect\("entry-food",true/);assert.match(app,/group\.label=t\("recipes"\)/);assert.match(app,/o\.value="recipe:"\+recipe\.id/);assert.match(app,/const food=resolveDiaryFood\(\$\("entry-food"\)\.value\)/);assert.match(app,/foodId:food\.id,foodName:food\.name/);assert.match(app,/sourceSnapshot:source/);assert.match(app,/food\.sourceType!=="recipe"/);
});
test("recipe logging and editing use serving snapshots without requiring a food-library mirror",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/const food=recipeDiaryFood\(recipe\),nutrients=recipeNutrients\(recipe\),foodId=food\.id/);assert.match(app,/const food=resolveDiaryFood\(e\.foodId\)/);assert.match(app,/legacyRecipe=recipes\.find\(recipe=>recipe\.id===recipeId\)/);assert.doesNotMatch(app,/makeRecipeFood\(recipe\)/);
});

test("diary amount defaults update on food and unit selection without affecting saved entries",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/function setEntryDefaultAmount\(food,unit=\$\("entry-unit"\)\.value\)/);assert.match(app,/entry-food"\)\.addEventListener\("change",\(\)=>\{const f=resolveDiaryFood\(\$\("entry-food"\)\.value\);if\(f\)\{[\s\S]*?populateQuantityUnits\(\$\("entry-unit"\),f\);[\s\S]*?setEntryDefaultAmount\(f\);/);assert.match(app,/entry-unit"\)\.addEventListener\("change"/);assert.match(app,/function editEntry\(id\)[\s\S]*?\$\("entry-amount"\)\.value=e\.amount/);
});

test("all destructive actions require two confirmations in every supported language",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/function confirmDelete\(\)\{return confirm\(t\("confirm"\)\)&&confirm\(t\("confirmAgain"\)\);\}/);
 assert.match(app,/function confirmRestore\(\)\{return confirm\(t\("restoreWarning"\)\)&&confirm\(t\("confirmRestoreAgain"\)\);\}/);
 for(const source of ['if(!confirmDelete())return;await storeRequest(db,"recipes"','if(!confirmDelete())return;await reverseConsumption(e.id);','if(confirmDelete()){await storeRequest(db,"weights"','if(confirmDelete())row.remove();','if(!confirmRestore())return;await restoreBackup'])assert.ok(app.includes(source),source);
 assert.match(app,/if\(!confirmDelete\(\)\)return;await storeRequest\(db,"foods"/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].confirmAgain,locale);assert.ok(messages[locale].confirmRestoreAgain,locale);}
 assert.match(i18n,/destructiveConfirmationMessages/);
});

test("food pickers support name search and category filters in diary, inventory and recipes",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");for(const id of ["entry-food-search","entry-food-category","inventory-food-search","inventory-food-category","recipe-food-search","recipe-food-category"])assert.match(html,new RegExp('id="'+id+'"'));assert.match(app,/function filteredFoods\(query="",category="all"\)/);assert.match(app,/nutrition-favourite-foods/);assert.match(app,/nutrition-recent-foods/);});
test("analytics provides unified totals and daily averages with independent visibility preferences",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");for(const key of ["protein","fat","carbs","energy"])assert.match(html,new RegExp('id="analytics-visible-'+key+'"'));assert.match(app,/nutrition-analytics-visibility/);assert.match(app,/nutrition-overview/);assert.match(app,/dailyAverage/);});

test("Diary search filters recipe choices and keeps food and recipe groups separate",async()=>{const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");assert.match(app,/matchingRecipes=recipes\.filter\(recipe=>!q\|\|recipe\.name\.toLocaleLowerCase\(locale\)\.includes\(q\)\)/);assert.match(app,/group\.label=t\("recipes"\)/);assert.match(app,/group\.label=t\("food"\)/);});
test("secondary entry forms are collapsed until requested",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8");assert.match(html,/id="recipe-form" class="form-grid" hidden/);assert.match(html,/id="inventory-form" class="form-grid" hidden/);assert.match(html,/id="weight-form" class="form-grid" hidden/);assert.match(html,/id="entry-advanced"[^>]*>/);});

test("Diary provides previous day, next day and a Today shortcut",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="diary-prev-day"/);assert.match(html,/id="diary-next-day"/);assert.match(html,/id="diary-today"/);
 assert.match(app,/function shiftDiaryDate\(days\)/);assert.match(app,/shiftDiaryDate\(-1\)/);assert.match(app,/shiftDiaryDate\(1\)/);assert.match(app,/setDiaryDate\(dateKey\(\)\)/);
});

test("chart data points are selectable by touch, mouse and keyboard",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(app,/setAttribute\("role","button"\)/);
 assert.match(app,/hit\.addEventListener\("click"/);
 assert.match(app,/hit\.addEventListener\("keydown"/);
 assert.match(app,/updateSelection\(index\)/);
 assert.match(app,/chart-selected-point/);
 assert.match(css,/\.chart-selected-point/);
});
test("diary places the selected date between day arrows and uses a compact four-metric summary",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(html,/id="diary-prev-day"[^]*class="diary-date-control"[^]*id="diary-date"[^]*id="diary-next-day"/);
 assert.match(app,/className="metric diary-metric"/);
 assert.match(app,/proteinShort/);
 assert.match(css,/#day-totals\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test("period analytics averages aggregate calendar totals without treating missing values as zero",()=>{
 const daily=aggregateDaily([
  {date:"2026-01-05",nutrients:{protein:10,fat:4,carbs:2,energy:100}},
  {date:"2026-01-06",nutrients:{protein:20,fat:6,carbs:3,energy:200}},
  {date:"2026-01-12",nutrients:{protein:30,fat:null,carbs:5,energy:300}},
  {date:"2026-02-02",nutrients:{protein:40,fat:8,carbs:7,energy:400}}
 ]);
 const weekly=summarizePeriodAverages(daily,"week");
 assert.equal(weekly.periods,3);
 assert.equal(weekly.metrics.protein.count,3);
 assert.ok(Math.abs(weekly.metrics.protein.average-100/3)<1e-10);
 assert.equal(weekly.metrics.fat.count,2);
 assert.equal(weekly.metrics.fat.average,9);
 assert.equal(summarizePeriodAverages(daily,"month").metrics.protein.count,2);
 assert.equal(summarizePeriodAverages(daily,"quarter").metrics.protein.count,1);
 assert.equal(summarizePeriodAverages(daily,"halfYear").metrics.protein.count,1);
 assert.equal(summarizePeriodAverages(daily,"year").metrics.protein.count,1);
 assert.throws(()=>summarizePeriodAverages(daily,"day"),RangeError);
});
test("Diary Add food picker is visible, Today is attached to date control, and macros have stable metric colours",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(html,/<section class="diary-search-tools wide" id="diary-search-tools"/);
 assert.match(html,/id="food-search-summary"/);
 assert.match(html,/diary-date-control[^]*id="diary-today"/);
 assert.match(app,/box\.dataset\.metric=key/);
 for(const metric of ["protein","fat","carbs","energy"])assert.match(css,new RegExp('data-metric="'+metric+'"'));
});
test("Analytics exposes weekly, monthly, quarterly, half-year and yearly averages and retains daily statistics",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const analytics=await readFile(new URL("../src/analytics.js",import.meta.url),"utf8");
 for(const period of ["week","month","quarter","halfYear","year"])assert.ok(app.includes('"'+period+'"'));
 assert.match(app,/summarizePeriodAverages\(daily,period\)/);
 assert.match(app,/dailyAverage/);
 assert.match(analytics,/export function summarizePeriodAverages/);
 assert.match(app,/root\.append\(card\);const raw=daily\.filter/);assert.match(app,/renderScrollableChart\(chart,buildChartSeries\(raw,false\)/);
 assert.match(app,/const older=document\.createElement\("button"\)/);
 assert.match(app,/const newer=document\.createElement\("button"\)/);
 assert.match(html,/id="analytics-summary"/);
});

test("Diary keeps food selection, quick choices and amount controls together in the visible Add food area",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const picker=html.slice(html.indexOf('id="diary-search-tools"'),html.indexOf('id="entry-advanced"'));
 for(const id of ["entry-food-search","entry-food-category","entry-food","entry-amount","entry-unit","entry-submit","entry-cancel","diary-recent-foods","diary-favourite-foods"])assert.ok(picker.includes('id="'+id+'"'),id);
 assert.match(html,/id="food-search-summary">Add food/);
 assert.match(app,/function resetEntry\(\)[\s\S]*?entry-selected-food/);
 assert.match(app,/function editEntry\(id\)[\s\S]*?entry-selected-food/);
});

test("local date-time conversion records IANA zone and UTC offset and rejects nonexistent DST wall times",()=>{
 const previous=process.env.TZ;
 try{
  process.env.TZ="Europe/Sofia";
  const ordinary=localDateTimeSnapshot("2026-02-10T12:30");
  assert.equal(ordinary.timeZone,"Europe/Sofia");assert.equal(ordinary.utcOffsetMinutes,120);assert.equal(ordinary.timestamp,"2026-02-10T10:30:00.000Z");
  const summer=localDateTimeSnapshot("2026-07-10T12:30");assert.equal(summer.utcOffsetMinutes,180);
  assert.throws(()=>localDateTimeSnapshot("2026-03-29T03:30"),RangeError);
  const repeated=localDateTimeSnapshot("2026-10-25T03:30");assert.equal(repeated.utcOffsetMinutes,180);assert.equal(repeated.timestamp,"2026-10-25T00:30:00.000Z");
  assert.equal(dateKey(new Date("2026-03-29T02:30:00Z")),"2026-03-29");
 }finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});
test("new diary, inventory, weight and recipe records capture local time-zone metadata",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8"),html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(app,/localDateTimeMetadata\(dt\)/);assert.match(app,/sourceSnapshot:source,date,time,\.\.\.zone/);
 assert.match(app,/kind,date:dt\.slice\(0,10\),time:dt\.slice\(11,16\),\.\.\.zone/);
 assert.match(app,/await storeRequest\(db,"weights","readwrite","put",\{id,\.\.\.zone,date:dt\.slice\(0,10\)/);
 assert.match(app,/sourceSnapshot:\{baseQuantity:1,\.\.\.nutrients,calculationVersion:1,combinationSnapshot:/);
 assert.match(app,/function updateTimeZoneInfo\(\)/);assert.match(app,/resolvedOptions\(\)\.timeZone/);assert.match(html,/id="timezone-info"/);
});
test("chart navigation buttons have larger mobile-friendly touch targets",async()=>{const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");assert.match(css,/\.chart-navigation button\{[^}]*min-height:44px/);});

test("weight records display and edit in the time zone captured when they were recorded",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/recordedLocal=w\.utcOffsetMinutes!=null\?new Date\(new Date\(w\.timestamp\)\.getTime\(\)\+w\.utcOffsetMinutes\*60000\)/);
 assert.match(app,/toLocaleString\(locale,w\.timeZone\?\{timeZone:w\.timeZone\}:\{\}\)/);
 assert.match(app,/w\.date\|\|dateKey\(new Date\(w\.timestamp\)\)/);
});

test("CSV exports preserve recorded timestamps, IANA zones and UTC offsets",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/nutrition-diary\.csv",\["date","time","timestamp","time_zone","utc_offset_minutes"/);
 assert.match(app,/nutrition-weight\.csv",\["timestamp","time_zone","utc_offset_minutes"/);
 assert.match(app,/nutrition-inventory\.csv",\["date","time","timestamp","time_zone","utc_offset_minutes"/);
});

test("rolling chart averages use trailing calendar windows and actual observations only",()=>{
 const data=[{date:"2026-01-01",value:10},{date:"2026-01-03",value:20},{date:"2026-01-08",value:30},{date:"2026-01-09",value:40}];
 const result=rollingAverageSeries(data,7);assert.deepEqual(result.map(x=>x.count),[1,2,2,3]);assert.deepEqual(result.map(x=>x.value),[10,15,25,30]);
 const extended=rollingAverageSeries(data,7,"2026-01-10");assert.equal(extended.at(-1).date,"2026-01-10");assert.equal(extended.at(-1).count,2);
});
test("fixed chart averages group observations by calendar week, month, quarter, half-year and year",()=>{
 const data=[{date:"2026-01-01",value:10},{date:"2026-01-03",value:20},{date:"2026-02-01",value:30},{date:"2026-04-01",value:50},{date:"2026-07-01",value:70}];
 const weekly=fixedAverageSeries(data,"week");assert.equal(weekly[0].value,15);assert.equal(weekly[0].count,2);
 const monthly=fixedAverageSeries(data,"month");assert.equal(monthly[0].value,15);assert.equal(monthly.length,4);
 assert.equal(fixedAverageSeries(data,"quarter").length,3);assert.equal(fixedAverageSeries(data,"halfYear").length,2);assert.equal(fixedAverageSeries(data,"year").length,1);assert.throws(()=>fixedAverageSeries(data,"day"),RangeError);
});
test("Weight and Analytics share Daily, Rolling and Fixed graph controls and period selection",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 for(const id of ["weight-chart-mode","weight-chart-period","analytics-chart-mode","analytics-chart-period"])assert.ok(html.includes('id="'+id+'"'));
 assert.match(app,/function buildChartSeries\(data,extendToToday=false\)/);assert.match(app,/rollingAverageSeries\(data,Number\(chartPeriod\),extendToToday\?dateKey\(\):null\)/);assert.match(app,/fixedAverageSeries\(data,/);
 assert.match(app,/nutrition-chart-mode/);assert.match(app,/nutrition-chart-period/);
});
test("chart uses one horizontal touch viewport while Older/Newer select adjacent points",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8"),html=await readFile(new URL("../index.html",import.meta.url),"utf8"),css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(app,/viewport\.className="chart-wrap chart-scroll"/);
 assert.match(app,/older\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex-1,true\)\)/);
 assert.match(app,/newer\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex\+1,true\)\)/);
 assert.match(app,/position\.textContent=t\("chartPoint"\)/);
 assert.match(app,/viewport\.scrollLeft=Math\.max\(0,x-24\)/);
 assert.doesNotMatch(app,/const move=direction=>|viewport\.scrollBy\(/);
 assert.match(html,/id="weight-chart" class="chart-container"/);
 assert.match(css,/\.chart-wrap\.chart-scroll\{[^}]*overflow-x:auto/);
});

test("Diary date navigation has accessible 44px minimum touch targets and themed full-viewport backgrounds",async()=>{
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(css,/\.diary-day-navigation>button\{[^}]*min-width:44px;min-height:44px/);assert.match(css,/html\[data-theme="dark"\]\{background:#11191e\}/);
 assert.match(css,/body\{min-height:100vh;min-height:100dvh;background:inherit\}/);assert.match(css,/html\[data-theme="system"\]\{background:#11191e\}/);
});


test("header share action shares only the public application address and has a clipboard fallback",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(html,/id="app-share"/);assert.match(html,/id="share-status"[^>]*aria-live="polite"/);
 assert.match(app,/APP_URL="https:\/\/slatebinary\.github\.io\/nutrition-tracker\//);
 assert.match(app,/navigator\.share\(\{title:"Nutrition Tracker",text:t\("shareAppText"\),url:APP_URL\}\)/);
 assert.match(app,/writeText\(APP_URL\)/);
 assert.match(app,/error\?\.name==="AbortError"/);
 assert.match(app,/\$\("app-share"\)\.addEventListener\("click",shareApplication\)/);
 assert.match(css,/\.share-app-button/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].shareApp);assert.ok(messages[locale].shareAppText);assert.ok(messages[locale].shareCopied);assert.ok(messages[locale].shareFailed);}
});


test("Older and Newer navigate exactly one chart point and display its date/time and value",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/older\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex-1,true\)\)/);
 assert.match(app,/newer\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex\+1,true\)\)/);
 assert.match(app,/detail\.textContent=period\+when\+" · "\+fmt\(point\.value,2\)\+" "\+unit/);
 assert.match(app,/older\.disabled=selectedIndex===0;newer\.disabled=selectedIndex===data\.length-1/);
 assert.match(app,/updateSelection\(index-1,true,true\)/);
 assert.match(app,/updateSelection\(index\+1,true,true\)/);
 assert.match(app,/timeLabel:w\.timestamp\?new Date\(w\.timestamp\)\.toLocaleString\(locale,w\.timeZone\?\{timeZone:w\.timeZone\}:\{\}\)/);
 assert.doesNotMatch(app,/const move=direction=>|older\.addEventListener\("click",\(\)=>move\(-1\)\)/);
});


test("daily nutrient totals are unknown when any diary food lacks that nutrient",()=>{
 const daily=aggregateDaily([
  {date:"2026-12-10",nutrients:{protein:12,fat:null,carbs:null,energy:null}},
  {date:"2026-12-10",nutrients:{protein:8,fat:5,carbs:3,energy:80}},
  {date:"2026-12-11",nutrients:{protein:10,fat:0,carbs:0,energy:40}}
 ]);
 assert.equal(daily[0].protein,20);
 assert.equal(daily[0].fat,null);
 assert.equal(daily[0].carbs,null);
 assert.equal(daily[0].energy,null);
 assert.equal(daily[1].fat,0);
 assert.equal(daily[1].carbs,0);
 assert.equal(daily[1].energy,40);
});

test("chart X positions preserve actual calendar gaps rather than spacing recorded points equally",()=>{
 const data=[{date:"2026-12-01",value:10},{date:"2026-12-02",value:20},{date:"2026-12-05",value:30}];
 const [first,second,third]=timeScalePositions(data,0,400);
 assert.ok(Math.abs((second-first)-100)<1e-8);
 assert.ok(Math.abs((third-second)-300)<1e-8);
 assert.equal((third-second)/(second-first),3);
 const timed=[{date:"2026-12-01",timeValue:Date.parse("2026-12-01T08:00:00Z")},{date:"2026-12-01",timeValue:Date.parse("2026-12-01T12:00:00Z")},{date:"2026-12-02",timeValue:Date.parse("2026-12-02T00:00:00Z")}];
 const positions=timeScalePositions(timed,0,400);
 assert.ok(positions[0]<positions[1]&&positions[1]<positions[2]);
});

test("charts size their timeline by elapsed dates and pass exact Weight timestamps",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/averageInterval=elapsedMs>0&&data\.length>1\?elapsedMs\/\(data\.length-1\):86400000/);
 assert.match(app,/timeScalePositions\(data,left,right\)/);
 assert.match(app,/timeValue:w\.timestamp\?Date\.parse\(w\.timestamp\):undefined/);
});

test("backup reminder policy waits seven days after the later of first data and last external backup",()=>{
 const now=Date.parse("2026-12-14T10:00:00Z"),week=7*24*60*60*1000;
 assert.deepEqual(resolveBackupReminderPolicy({hasData:false,firstDataAt:null,lastBackupAt:null,nowMs:now}),{due:false,baseMs:null,nextAtMs:null,token:null});
 const first="2026-12-07T10:00:00Z";
 assert.equal(resolveBackupReminderPolicy({hasData:true,firstDataAt:first,lastBackupAt:null,nowMs:now}).due,true);
 assert.equal(resolveBackupReminderPolicy({hasData:true,firstDataAt:first,lastBackupAt:null,nowMs:now-1}).due,false);
 const last="2026-12-10T10:00:00Z";
 const state=resolveBackupReminderPolicy({hasData:true,firstDataAt:first,lastBackupAt:last,nowMs:now});
 assert.equal(state.baseMs,Date.parse(last));assert.equal(state.due,false);assert.equal(state.nextAtMs,Date.parse(last)+week);
 assert.equal(resolveBackupReminderPolicy({hasData:true,firstDataAt:first,lastBackupAt:last,nowMs:Date.parse(last)+week}).due,true);
});
test("backup freshness uses an exact seven-day window and treats missing exports as stale",()=>{
 const now=new Date("2026-12-10T12:00:00").getTime(),week=7*24*60*60*1000;
 assert.equal(backupIsFresh(null,now),false);
 assert.equal(backupIsFresh(now-week+1,now),true);
 assert.equal(backupIsFresh(now-week,now),false);
 assert.equal(backupIsFresh(now+1000,now),false);
});
test("weekly backup schedule finds the latest and next configured local weekday",()=>{
 const now=new Date(2026,11,10,12,0,0);
 const last=mostRecentScheduledOccurrence(now,6,"10:00");
 const next=nextScheduledOccurrence(now,6,"10:00");
 assert.equal(last.getDay(),6);assert.equal(last.getHours(),10);
 assert.equal(next.getDay(),6);assert.equal(next.getHours(),10);
 assert.ok(last<now);assert.ok(next>now);
});
test("weekly backup reminder has independent settings, snooze and localized labels",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(app,/nutrition-weekly-backup-reminder/);
 assert.match(app,/nutrition-backup-exported-at/);
 assert.match(app,/function scheduleWeeklyBackupReminder/);
 assert.match(html,/id="weekly-backup-reminder-weekday"/);
 assert.match(html,/id="weekly-backup-reminder-snooze"/);
 assert.match(sw,/nutrition-tracker-shell-v87/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].weeklyBackupReminderBody,locale);assert.ok(messages[locale].weekday6,locale);}
});

test("overdue weekly backup reminders do not reference an undefined startup timestamp",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const match=app.match(/function scheduleWeeklyBackupReminder\(\)\{([\s\S]*?)\nfunction loadBackupReminder/);
 assert.ok(match,"weekly reminder scheduler is present");
 assert.doesNotMatch(match[1],/\binitialized\b/);
 assert.match(match[1],/due<=now&&!backupIsFresh\(lastBackupTimestamp\(\),now\.getTime\(\)\)/);
 assert.match(match[1],/nutrition-weekly-backup-reminder-shown-date/);
});

test("in-app storage diagnostic is read-only and reports this launch context",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(app,/async function inspectCurrentStorage\(\)/);
 assert.match(app,/db\.transaction\(storeNames,"readonly"\)/);
 assert.match(app,/objectStore\(name\)\.count\(\)/);
 assert.match(app,/navigator\.standalone/);
 assert.match(html,/id="storage-diagnostic-run"/);
 assert.match(html,/id="storage-diagnostic-output"[^>]*hidden/);assert.match(html,/id="storage-diagnostic-view"/);
 assert.match(sw,/nutrition-tracker-shell-v87/);
});


test("both storage diagnostics provide copy controls and the in-app report compares database, memory and rendered state",async()=>{
 const page=await readFile(new URL("../diagnostics.html",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(page,/id="copy-results"/);assert.match(page,/navigator\.clipboard\?\.writeText/);
 assert.match(html,/id="storage-diagnostic-copy"/);assert.match(html,/id="storage-diagnostic-copy-status"/);assert.match(html,/id="storage-diagnostic-copy"[^>]*>Copy diagnostic results<\/button>/);
 assert.match(app,/async function copyStorageDiagnostic\(\)/);
 assert.match(app,/window\.addEventListener\("error"/);
 assert.match(app,/window\.addEventListener\("unhandledrejection"/);
 assert.match(app,/Direct application readAll\(\) test:/);
 assert.match(app,/Startup stage:/);
 assert.match(app,/Last captured startup error:/);
 assert.match(app,/startupStage="refresh: reading IndexedDB"/);
 for(const field of ["foods.length","entries.length","inventory.length","recipes.length","weights.length"])assert.ok(app.includes(field));
 for(const id of ["food-list","recipe-list"])assert.ok(app.includes("$("+JSON.stringify(id)+").querySelectorAll(\".entry\").length"));assert.ok(app.includes('$("weight-list").children.length'));
 assert.match(sw,/nutrition-tracker-shell-v87/);
});


test("JSON backup exports use timestamped unique filenames without changing backup data",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
  assert.match(app,/timestamp=new Date\(\)\.toISOString\(\)\.replace\(\/\[:\.\]\/g,"-"\)/);
 assert.match(app,/uniqueId=uid\(\)\.replaceAll\("-",""\)\.slice\(0,8\)/);
 assert.match(app,/download\(\`nutrition-tracker-backup-\$\{timestamp\}-\$\{uniqueId\}\.json\`,backup,"application\/json"\)/);
 assert.match(app,/makeBackup\(db\)/);
});

test("chart Older and Newer controls cannot select their text labels",async()=>{
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(css,/\.chart-navigation button\{[^}]*-webkit-user-select:none;user-select:none;-webkit-touch-callout:none/);
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/older\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex-1,true\)\)/);
 assert.match(app,/newer\.addEventListener\("click",\(\)=>updateSelection\(selectedIndex\+1,true\)\)/);
});


test("in-app update controls are present and service worker supports explicit activation",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(html,/id="check-updates"/);assert.match(html,/id="apply-update" hidden/);
 assert.match(app,/appRegistration\.update\(\)/);assert.match(app,/waiting\.postMessage\(\{type:"SKIP_WAITING"\}\)/);
  assert.ok(sw.includes("if(self.registration.active)")&&sw.includes("else await self.skipWaiting()")&&sw.includes("./__nutrition_tracker_update__"));
 for(const locale of ["en-US","en-GB","es","fr"])assert.match(i18n,new RegExp('"'+locale+'"'));
});


test("user-facing library terminology distinguishes foods from saved combinations",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.ok(html.includes('id="tab-foods"><svg class="nav-icon"'));assert.ok(html.includes('id="tab-recipes"><svg class="nav-icon"'));
 assert.ok(html.includes("Combinations</button>"));assert.ok(html.includes('id="ingredients-heading">Ingredients'));
 assert.ok(i18n.includes('recipes:"Combinations"'));assert.ok(i18n.includes('recipeName:"Combination name"'));
});

test("navigation icons remain decorative and retain visible text labels",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.ok(html.includes('class="nav-icon"')&&html.includes('aria-hidden="true"'));
 assert.ok(css.includes(".nav-icon{"));assert.ok(app.includes("el.replaceChildren(icon,document.createTextNode(t(key)))"));
});


test("updates wait for explicit approval and expose the update action in both locations",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 assert.match(html,/id="update-notice-header"/);assert.match(html,/id="apply-update"/);assert.match(html,/id="update-backup-dialog"/);
 assert.match(app,/headerUpdateButton\.addEventListener\("click",requestUpdateInstall\)/);assert.match(app,/applyUpdateButton\.addEventListener\("click",requestUpdateInstall\)/);
  assert.ok(sw.includes('if(event.data?.type==="SKIP_WAITING")self.skipWaiting()'));
  assert.ok(sw.includes("if(self.registration.active)")&&sw.includes("else await self.skipWaiting()")&&sw.includes("./__nutrition_tracker_update__"));
});

test("update installation offers a stale-backup gate and verifies export before marking it complete",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(app,/backupIsFresh\(lastBackupTimestamp\(\),Date\.now\(\)\)/);assert.match(app,/exportJsonBackup\(\{recordExport:false\}\)/);assert.match(app,/recordBackupExport\(\);backupDialog\.close\(\);installWaitingUpdate\(\)/);
 assert.match(app,/nutrition-update-install-from-version/);assert.match(app,/nutrition-update-return-tab/);assert.match(app,/showTab\(returnTab\)/);assert.match(app,/updateInstalled/);assert.match(html,/id="update-install-without-backup"/);assert.match(html,/id="update-install-after-backup"/);
});

test("library and combinations navigation icons are distinct open-book and stacked-trapezoid shapes",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  assert.ok(html.includes('id="nav-library"><svg class="nav-icon"')&&html.includes("M12 6C9 3.8 6 3.2 3 4v15"));
  assert.ok(html.includes('id="tab-recipes"><svg class="nav-icon"')&&html.includes("M7 3h10l3 5H4l3-5Z"));
});


test("diagnostic report is hidden until opened and copy remains a separate control",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/<a href="#storage-diagnostic-output" id="storage-diagnostic-view" hidden>/);
 assert.match(html,/<pre id="storage-diagnostic-output" class="hint" aria-live="polite" hidden>/);
 assert.match(app,/storage-diagnostic-view.*addEventListener\("click"/);
 assert.match(app,/storageDiagnosticView/);assert.match(app,/storageDiagnosticHide/);
});
test("update discovery runs automatically on startup, return to foreground, Diary navigation and periodic foreground checks",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/checkForAppUpdates\(false,true\)/);
 assert.match(app,/window\.addEventListener\("focus",\(\)=>checkForAppUpdates\(false\)\)/);
 assert.match(app,/window\.addEventListener\("pageshow",\(\)=>checkForAppUpdates\(false\)\)/);
 assert.match(app,/document\.addEventListener\("visibilitychange",\(\)=>\{if\(!document\.hidden\)checkForAppUpdates\(false\);\}\)/);
 assert.match(app,/window\.setInterval\(\(\)=>\{if\(!document\.hidden\)checkForAppUpdates\(false,true\);\},6\*60\*60\*1000\)/);
 assert.match(app,/if\(id==="diary"\)triggerUpdateCheck\(\)/);
});
test("successful update notice is temporary and uses the active shell cache marker",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/setTimeout\(\(\)=>\{if\(updateCompletionMessage!==message\)return;updateCompletionMessage="";/);
 assert.match(app,/caches\.open\("nutrition-tracker-shell-v87"\)/);
});

test("Saved foods and Saved combinations are independent native collapsible sections",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const foodStart=html.indexOf('<details class="saved-library-section"><summary class="saved-library-summary"><span id="saved-foods-heading"');
 const foodEnd=html.indexOf("</details>",foodStart);
 const combinationStart=html.indexOf('<details class="saved-library-section"><summary class="saved-library-summary"><span id="saved-combinations-heading"');
 const combinationEnd=html.indexOf("</details>",combinationStart);
 const food=foodStart>=0&&foodEnd>=0?html.slice(foodStart,foodEnd+10):"";
 const combinations=combinationStart>=0&&combinationEnd>=0?html.slice(combinationStart,combinationEnd+10):"";
 assert.ok(food,"Saved foods has its own disclosure section");
 assert.ok(combinations,"Saved combinations has its own disclosure section");
 assert.doesNotMatch(food,/<details[^>]*open/);
 assert.doesNotMatch(combinations,/<details[^>]*open/);
 for(const id of ["food-list-search","food-list-category","food-list-favourites","food-sort","food-list"])assert.ok(food.includes('id="'+id+'"'),id);
 for(const id of ["recipe-list-search","recipe-list-favourites","recipe-sort","recipe-list"])assert.ok(combinations.includes('id="'+id+'"'),id);
 assert.match(html,/class="saved-library-summary"/);
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(css,/\.saved-library-summary\{[^}]*min-height:44px;[^}]*cursor:pointer/);
});

test("daily backup reminder resolves the most recent due occurrence across midnight",()=>{
 const afterMidnight=new Date(2026,11,12,1,23,0);
 const missed=mostRecentDailyOccurrence(afterMidnight,"20:00");
 assert.equal(missed.getFullYear(),2026);assert.equal(missed.getMonth(),11);assert.equal(missed.getDate(),11);
 assert.equal(missed.getHours(),20);assert.equal(missed.getMinutes(),0);
 const beforeToday=new Date(2026,11,12,19,59,0);
 const stillMissed=mostRecentDailyOccurrence(beforeToday,"20:00");
 assert.equal(stillMissed.getDate(),11);assert.equal(stillMissed.getHours(),20);
 const dueNow=new Date(2026,11,12,20,0,0);
 const todayDue=mostRecentDailyOccurrence(dueNow,"20:00");
 assert.equal(todayDue.getDate(),12);assert.equal(todayDue.getHours(),20);
});
test("daily backup reminder catches an unshown missed occurrence and suppresses duplicates",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const match=app.match(/function scheduleBackupReminder\(\)\{([\s\S]*?)\nfunction scheduleWeeklyBackupReminder/);
 assert.ok(match,"daily reminder scheduler is present");
 assert.match(match[1],/mostRecentDailyOccurrence\(now,c\.time\)/);
 assert.match(match[1],/exportedDate!==today&&exportedDate!==dueDate/);
 assert.match(match[1],/shownDate!==today&&shownDate!==dueDate/);
 assert.match(match[1],/nutrition-backup-reminder-shown-date/);
 assert.match(match[1],/nutrition-backup-exported-date/);
});

test("all supported locales define fibre and carbohydrate convention guidance",()=>{for(const locale of Object.keys(messages)){assert.ok(messages[locale].fiber,locale);assert.ok(messages[locale].fiberHelp,locale);assert.ok(messages[locale].carbConventionHelp,locale);assert.ok(messages[locale].carbConvention_eu,locale);assert.ok(messages[locale].carbConvention_us,locale);assert.ok(messages[locale].declaredCarbs,locale);}});

test("v0.9.0 food form exposes fibre and an explicit per-food carbohydrate convention",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");assert.match(html,/id="food-fiber"/);assert.match(html,/id="food-carb-convention"/);assert.match(app,/carbConvention:\$\("food-carb-convention"\)\.value/);assert.match(app,/sourceSnapshot:source/);});
test("v0.9.0 diary fluid records, target, and all independent CSV exports are wired",async()=>{const html=await readFile(new URL("../index.html",import.meta.url),"utf8"),app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");for(const id of ["fluid-form","fluid-kind","fluid-amount","fluid-time","hydration-target","export-fluid-csv","export-foods-csv","export-combinations-csv"])assert.ok(html.includes(`id="${id}"`),id);assert.match(app,/function renderFluids\(\)/);assert.match(app,/nutrition-combinations\.csv/);assert.match(app,/nutrition-fluids\.csv/);});
test("diary totals mark a nutrient incomplete if any entry is unknown",async()=>{const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");assert.match(app,/values\.every\(v=>v!==null&&v!==undefined&&Number\.isFinite\(v\)\)/);});


test("beverage volume defaults only for millilitre-based Foods",async()=>{
 assert.equal(defaultBeverageVolumePerFoodUnit("ml"),1);
 for(const unit of ["g","piece","serving","custom"])assert.equal(defaultBeverageVolumePerFoodUnit(unit),null);
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 for(const locale of Object.keys(messages))assert.ok(messages[locale].foodBeverageVolumeHelp,locale);
 assert.match(html,/id="food-beverage-volume-help"/);
 assert.match(app,/function updateBeverageVolumeDefault\(unit,enabled\)/);
 assert.match(app,/dataset\.autoDefault="true"/);
 assert.match(app,/food-beverage-volume"\)\.addEventListener\("input"/);
});

test("v0.13.4 release metadata and offline shell cache are consistent",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 const pkg=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
 assert.equal(pkg.version,"0.13.4");
 assert.match(app,/APP_VERSION="v0\.13\.4"/);
 assert.match(html,/id="app-version-header">v0\.13\.4/);
 assert.match(sw,/APP_VERSION="v0\.13\.4"/);
 assert.match(sw,/nutrition-tracker-shell-v87/);
});


test("v0.10.3 Diary uses a single beverage-entry panel with equal-width type selectors",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.match(html,/id="fluid-choice-water" aria-pressed="true"/);
 assert.match(html,/id="fluid-choice-tea" aria-pressed="false"/);
 assert.match(html,/id="fluid-choice-coffee" aria-pressed="false"/);
 assert.match(html,/id="fluid-choice-group" role="group"/);
 assert.match(html,/id="fluid-amount" type="number"/);
 assert.match(html,/id="fluid-time" type="time"/);
 assert.match(html,/id="fluid-submit"/);
 assert.doesNotMatch(html,/fluid-step-(?:select|volume|confirm)/);
 assert.match(css,/\.fluid-choice-buttons\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/\.fluid-choice\[aria-pressed="true"\]/);
 assert.match(app,/function setFluidKind\(kind\)/);
 assert.match(app,/addEventListener\("click",\(\)=>setFluidKind\(button\.dataset\.fluidKind\)\)/);
 assert.match(app,/async function saveFluidEntry/);
 assert.match(app,/fluid-undo-button/);
 assert.match(app,/\["protein","proteinShort"\].*\["energy","energyShort"\]/s);
 assert.doesNotMatch(html,/data-fluid-kind="milk"/);assert.doesNotMatch(html,/data-fluid-kind="other"/);
});


test("v0.10.3 new beverages use the selected Diary date while edits preserve the record date",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/date=editingFluid\?\.date\?\?\(\$\("diary-date"\)\.value\|\|dateKey\(\)\)/);
 assert.match(app,/time=\$\("fluid-time"\)\.value,dt=date\+"T"\+time/);
 assert.match(app,/function setDiaryDate\(date\)/);
 assert.match(app,/function editFluid\(id\)[\s\S]*?\$\("fluid-time"\)\.value=item\.time/);
 assert.match(app,/document\.querySelectorAll\("\.fluid-choice"\)/);
 assert.match(app,/button\.dataset\.fluidVolume/);
});


test("v0.10.3 beverage summary uses one row and hides unavailable volume metrics",async()=>{
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(css,/\.beverage-totals\{display:flex;flex-wrap:nowrap/);
 assert.match(css,/\.beverage-totals \.metric\{flex:1 1 0/);
 assert.match(app,/if\(stats\.beverageCount>0\)/);
 assert.match(app,/if\(value===null\|\|value===undefined\|\|!Number\.isFinite\(value\)\)continue/);
 assert.match(app,/summary\.hidden=summary\.querySelector\("\.metric"\)===null&&!hydrationTargetMl/);
});


test("v0.10.11 keeps alcohol metrics outside the hydration tiles",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 for(const locale of Object.keys(messages))assert.ok(messages[locale].alcoholSummaryHeading,locale);
 assert.match(html,/id="fluid-summary"[^>]*><\/div><section id="alcohol-summary-section"/);
 assert.match(html,/id="alcohol-summary-heading"/);
 assert.match(app,/alcoholSummary=\$\("alcohol-summary"\),alcoholSection=\$\("alcohol-summary-section"\)/);
 assert.match(app,/alcoholSummary\.append\(box\)/);
 assert.match(app,/alcoholSection\.hidden=alcoholSummary\.querySelector\("\.metric"\)===null/);
 assert.match(css,/\.alcohol-summary\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});
test("v0.10.11 places preparation profiles near the top of the Food form",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const base=html.indexOf('id="food-base"'),profiles=html.indexOf('class="preparation-section wide"'),protein=html.indexOf('id="food-protein"');
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 assert.ok(base>=0&&profiles>base&&protein>profiles,"preparation profiles should appear immediately after the base quantity and before nutrient inputs");
 assert.match(css,/\.preparation-section\{min-width:0;margin:/);
 assert.match(html,/id="preparation-add"/);
});

test("v0.13.4 release metadata and selected beverage controls remain consistent",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 const sw=await readFile(new URL("../sw.js",import.meta.url),"utf8");
 const pkg=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
 assert.equal(pkg.version,"0.13.4");
 assert.ok(app.includes('APP_VERSION="v0.13.4"'));
 assert.ok(html.includes('id="app-version-header">v0.13.4'));
 assert.ok(sw.includes('APP_VERSION="v0.13.4"'));
 assert.ok(sw.includes("nutrition-tracker-shell-v87"));
 assert.ok(html.includes('data-fluid-volume="250" aria-pressed="false"'));
 assert.ok(app.includes("function setFluidVolume(amount){"));
 assert.ok(app.includes('button.setAttribute("aria-pressed",String(Number(button.dataset.fluidVolume)===Number(amount)))'));
 assert.ok(css.includes('.fluid-volume-shortcuts button[aria-pressed="true"]'));
 assert.ok(css.includes('.fluid-choice[aria-pressed="true"]'));
 assert.ok(app.includes("function startFluidUndo(id){"));
 assert.ok(app.includes("fluidUndoExpiresAt=Date.now()+8000"));
 assert.ok(app.includes("Math.ceil((fluidUndoExpiresAt-Date.now())/1000)"));
 assert.ok(app.includes("setInterval(updateFluidUndoCountdown,250)"));
 assert.ok(app.includes("clearInterval(fluidUndoTimer)"));
});


test("v0.10.11 food saving calculates energy before assigning it and supports Beverages category in all locales",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 const {calculateBeverageContribution}=await import("../src/consumption.js");
 const declaration=app.indexOf("energyKcal=energyInput===null?null:");
 const assignment=app.indexOf("activeProfile.nutrients.energy=energyKcal");
 assert.ok(declaration>=0&&assignment>declaration,"energyKcal must be initialized before use");
 assert.ok(app.includes('"prepared","beverages","other"'));
 assert.match(html,/option value="beverages">Beverages/);
 for(const locale of Object.keys(messages))assert.ok(messages[locale].category_beverages,locale);
 const contribution=calculateBeverageContribution(100,{volumeMlPerFoodUnit:1,alcoholABV:40});
 assert.equal(contribution.volumeMl,100);
 assert.equal(contribution.alcoholABV,40);
 assert.equal(contribution.nonAlcoholicVolumeMl,0);
 assert.ok(Math.abs(contribution.ethanolGrams-31.56)<1e-9);
 assert.ok(Math.abs(contribution.alcoholEnergyKcal-220.92)<1e-9);
});




test("preparation presets match localized food names only in their intended categories",()=>{
 const ids=food=>getPreparationPresets(food).map(item=>item.id);
 assert.deepEqual(ids({name:"Apple, raw, with skin",category:"fruits"}),["apple-whole-unpeeled","apple-cored-unpeeled","apple-whole-peeled","apple-peeled-cored"]);
 assert.ok(ids({name:"Manzana roja",category:"fruits"}).includes("apple-peeled-cored"));
 assert.ok(ids({name:"Pomme",category:"fruits"}).includes("apple-cored-unpeeled"));
 assert.ok(ids({name:"Patata",category:"vegetables"}).includes("potato-peeled"));
 assert.ok(ids({name:"Carotte crue",category:"vegetables"}).includes("carrot-unpeeled"));
 assert.ok(ids({name:"Aguacate",category:"fruits"}).includes("avocado-peeled-pitted"));
 assert.ok(ids({name:"Poulet, poitrine",category:"meat"}).includes("chicken-skinless-boneless"));
 assert.ok(ids({name:"Salmón",category:"fish-seafood"}).includes("fish-fillet-skinless"));
 assert.ok(ids({name:"Crevettes",category:"fish-seafood"}).includes("shrimp-peeled-deveined"));
 assert.ok(ids({name:"Œuf",category:"eggs"}).includes("egg-boiled"));
 assert.deepEqual(ids({name:"Chicken",category:"other"}),[]);
 assert.deepEqual(ids({name:"Orange juice",category:"beverages"}),[]);
 assert.deepEqual(ids({name:"Unknown food",category:"vegetables"}),[]);
});


test("Food editor keeps core nutrition visible and progressively discloses advanced settings",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 const prep=html.indexOf('id="advanced-preparation-summary"'),nutrition=html.indexOf('id="food-nutrition-status"');
 assert.ok(prep>=0&&nutrition>prep,"nutrition inputs remain after the collapsed preparation section");
 assert.match(html,/id="advanced-package-summary"/);assert.match(html,/id="advanced-beverage-summary"/);
 assert.match(app,/function updateFoodNutritionStatus\(profile\)/);
 assert.match(app,/function createPreparationProfile\(name,preparation=\{\},presetId=null\)/);assert.match(html,/id="preparation-preset-add"/);
 assert.match(css,/\.food-advanced-section/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].nutritionDataComplete,locale);assert.ok(messages[locale].nutritionDataIncomplete,locale);}
});


test("package section summary uses an existing localized key",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/"advanced-package-summary":"packageInfo"/);
 assert.doesNotMatch(app,/"advanced-package-summary":"packageInfoHeading"/);
 assert.match(i18n,/packageInfo:"Package information/);
});
test("preparation management explains add and delete behaviour in all locales",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(html,/id="preparation-add"[^>]*>Add preparation/);
 assert.match(html,/id="preparation-remove" disabled>Delete selected preparation/);
 assert.match(app,/function createPreparationProfile\(name,preparation=\{\},presetId=null\)/);
 for(const locale of ["en-US","en-GB","es","fr"]){
  const pos=i18n.indexOf(locale==="es"||locale==="fr"?locale+":{":'"'+locale+'":{',i18n.indexOf("const preparationProfileMessages"));
  const end=i18n.indexOf("}",pos);
  const localeBlock=i18n.slice(pos,end);
  for(const key of ["preparationProfilesHelp","preparationSelect","preparationAdd","preparationRemove","preparationDefaultHelp"])assert.ok(localeBlock.includes(key+":"),locale+" "+key);
 }
});

import {estimateEnergy,checkEnergy,scaleNutrients} from "../src/core.js";
test("energy estimates include EU/US fibre conventions and ethanol energy",()=>{
 assert.equal(estimateEnergy({protein:20,fat:15,carbs:10,fiber:5,carbConvention:"eu",alcoholGrams:5}),300);
 assert.equal(estimateEnergy({protein:20,fat:15,carbs:15,fiber:5,carbConvention:"us",alcoholGrams:5}),300);
 assert.equal(estimateEnergy({protein:20,fat:15,carbs:15,fiber:null,carbConvention:"us"}),null);
 assert.equal(estimateEnergy({protein:20,fat:15,carbs:10,fiber:null,carbConvention:"eu"}),255);
});
test("declared energy consistency uses a 10 kcal or 7.5 percent tolerance and includes alcohol",()=>{
 const food={protein:20,fat:15,carbs:10,fiber:5,carbConvention:"eu",energy:255,baseQuantity:100,beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:0}};
 assert.equal(checkEnergy(food).status,"consistent");
 assert.equal(checkEnergy({...food,energy:230}).status,"review");
 const sugar={protein:0,fat:0,carbs:100,fiber:0,carbConvention:"eu",energy:375,baseQuantity:100};
 assert.equal(estimateEnergy(sugar),400);
 assert.equal(checkEnergy(sugar).status,"consistent");
 const spirit={protein:0,fat:0,carbs:0,fiber:0,carbConvention:"eu",energy:221,baseQuantity:100,beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:40}};
 assert.ok(Math.abs(checkEnergy(spirit).estimate-221.0)<0.1);
});
test("scaled nutrient data uses a calculated energy fallback without changing declared energy",()=>{
 const result=scaleNutrients({protein:20,fat:15,carbs:10,fiber:5,carbConvention:"eu",energy:null,baseQuantity:100},50);
 assert.equal(result.energy,132.5);assert.equal(result.energyEstimated,true);
 const declared=scaleNutrients({protein:20,fat:15,carbs:10,fiber:5,carbConvention:"eu",energy:250,baseQuantity:100},50);
 assert.equal(declared.energy,125);assert.equal(declared.energyEstimated,undefined);
});
test("zero macronutrients count as known and calculated energy completes the nutrition status",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/const estimated=!massInvalid&&estimateEnergy\(\{\.\.\.values,alcoholGrams\}\)!==null/);
 assert.match(app,/hasEnergy\|\|estimated\?1:0/);
 assert.match(app,/function updateFoodNutritionStatus\(profile\)/);
 const {estimateEnergy,scaleNutrients}=await import("../src/core.js");
 const sugar={protein:0,fat:0,carbs:100,fiber:0,carbConvention:"eu",energy:null,baseQuantity:100};
 assert.equal(estimateEnergy(sugar),400);
 assert.equal(scaleNutrients(sugar,100).energy,400);
 assert.equal(scaleNutrients(sugar,100).energyEstimated,true);
});
test("food editor displays localized estimated-energy guidance and a live estimate",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="food-energy-estimate"/);assert.match(app,/function updateFoodEnergyEstimate\(profile\)/);
 for(const locale of Object.keys(messages)){for(const key of ["energyEstimateUnavailable","energyEstimateFallback","energyEstimateConsistent","energyEstimateReview","energyEstimateLibrary","estimatedEnergy"])assert.ok(messages[locale][key],locale+" "+key);}
});

test("Diary nutrient scaling estimates ethanol energy and marks it as estimated",()=>{
 const food={id:"spirit",name:"Spirit",unit:"ml",baseQuantity:100,protein:0,fat:0,carbs:0,fiber:0,carbConvention:"eu",energy:null,beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:40}};
 const scaled=scalePreparationNutrients(food,100).nutrients;
 assert.ok(Math.abs(scaled.energy-220.92)<1e-9);
 assert.equal(scaled.energyEstimated,true);
});

test("gram-based foods reject impossible nutrient mass without double-counting US fibre",()=>{
 const sugar={protein:0,fat:0,carbs:100,fiber:0,carbConvention:"eu",baseQuantity:100,unit:"g"};
 assert.equal(nutrientMassExceedsBasis(sugar,100,"g"),false);
 assert.equal(nutrientMassExceedsBasis({...sugar,carbs:400},100,"g"),true);
 assert.equal(nutrientMassExceedsBasis({...sugar,carbs:100,fiber:5,carbConvention:"us"},100,"g"),false);
 assert.equal(nutrientMassExceedsBasis({...sugar,carbs:100,fiber:5,carbConvention:"eu"},100,"g"),true);
 assert.equal(nutrientMassExceedsBasis({...sugar,carbs:400},100,"ml"),false);
 assert.throws(()=>validateFood({id:"sugar",name:"White sugar",unit:"g",baseQuantity:100,protein:0,fat:0,carbs:400,fiber:0,energy:null}),/NUTRIENT_MASS_EXCEEDS_BASIS/);
 assert.doesNotThrow(()=>validateFood({id:"sugar",name:"White sugar",unit:"g",baseQuantity:100,protein:0,fat:0,carbs:100,fiber:0,energy:null}));
});
test("all preparation profiles enforce nutrient mass against their gram reference",()=>{
 const food={id:"sugar",name:"White sugar",unit:"g",baseQuantity:100,protein:0,fat:0,carbs:100,fiber:0,energy:null,preparations:[{id:"default",name:"As entered",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:0,fat:0,carbs:400,fiber:0,energy:null,carbConvention:"eu"},portions:[],yieldConversion:null}]};
 assert.throws(()=>validatePreparationProfiles(food),/NUTRIENT_MASS_EXCEEDS_BASIS/);
});
test("Food editor shows fixed gram suffixes and uses the simplified localized nutrient explanation",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 for(const id of ["food-protein","food-fat","food-carbs","food-fiber"])assert.match(html,new RegExp('id="'+id+'"[^>]*type="number"'));
 assert.match(html,/id="unit-hint">Enter each nutrient amount in grams/);
 assert.match(app,/"unit-hint":"unitHint"/);
 for(const locale of Object.keys(messages)){assert.ok(messages[locale].unitHint,locale);assert.ok(messages[locale].proteinGrams,locale);}
});
test("Food editor clearly labels nutrient grams and provides localized live mass validation",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="protein-label">Protein \(g\)</);
 assert.match(html,/id="fat-label">Fat \(g\)</);
 assert.match(html,/id="carbs-label">Carbohydrates \(g\)</);
 assert.match(html,/id="fiber-label">Fibre \(g\)</);
 for(const id of ["food-protein","food-fat","food-carbs","food-fiber"])assert.match(html,new RegExp('id="'+id+'"[^>]*type="number"'));
 assert.match(html,/id="food-nutrient-validation"/);
 assert.match(app,/function updateFoodNutrientMassValidity\(\)/);
 assert.match(app,/setCustomValidity\(message\)/);
 for(const locale of Object.keys(messages))for(const key of ["proteinGrams","fatGrams","carbsGrams","fiberGrams","unitHint","nutrientMassError"])assert.ok(messages[locale][key],locale+" "+key);
});


test("v0.12.2 adds a persistent seven-day in-app backup reminder without empty-install warnings",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="backup-due-notice"[^>]*hidden/);
 assert.match(html,/id="backup-due-export"/);
 assert.match(html,/id="backup-last-external"/);
 assert.match(html,/id="backup-next-reminder"/);
 assert.match(app,/function hasBackupData\(\)/);
 assert.match(app,/function renderBackupReminderNotice\(\)/);
 assert.match(app,/resolveBackupReminderPolicy\(\{hasData,firstDataAt:first,lastBackupAt:last/);
 assert.match(app,/if\(!hasBackupData\(\)\|\|typeof Notification==="undefined"/);
 for(const locale of Object.keys(messages))for(const key of ["backupNoticeTitle","backupNoticeNoBackup","backupNoticeOldBackup","backupNoticeButton","backupLastExternalLabel","backupNextReminderLabel","backupNoticeNever","backupNoticeNoData","backupNoticeDueNow"])assert.ok(messages[locale][key],locale+" "+key);
});
test("v0.12.2 protects the default preparation name but leaves its nutrition editable",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(app,/name:profile\.isDefault\?t\("preparationDefaultName"\):profile\.name/);
 assert.match(app,/\$\("food-preparation-name"\)\.readOnly=profile\.isDefault/);
 assert.match(app,/if\(!profile\.isDefault\)profile\.name=/);
 assert.match(app,/if\(!profile\.isDefault\)profile\.name=t\(preset\.nameKey\)/);
 assert.match(app,/\$\("preparation-remove"\)\.disabled=profile\.isDefault===true/);
 assert.match(html,/id="preparation-name-help"/);
});
test("v0.12.2 allows several preparation profiles to be edited before saving the food",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.doesNotMatch(app,/pendingFoodPreparationId/);
 assert.match(app,/function loadPreparationDraft\(id\)[\s\S]*?\$\("food-preparation-select"\)\.disabled=false/);
 assert.match(app,/\$\("food-preparation-select"\)\.addEventListener\("change",event=>\{saveActivePreparationDraft\(\);loadPreparationDraft\(event\.target\.value\);\}\)/);
 assert.match(app,/foodPreparationDrafts\.push\(profile\);\s*refreshPreparationSelector\(\);loadPreparationDraft\(profile\.id\)/);
 assert.match(app,/status\(t\("preparationProfileCreated"\)/);
 assert.doesNotMatch(app,/pendingFoodPreparationId/);
 for(const locale of Object.keys(messages))assert.ok(messages[locale].preparationDraftCreated,locale);
 assert.match(i18n,/you can add and edit more profiles before saving the food/);
});

test("v0.12.2 uses themed nutrient labels and keeps beverage guidance visible",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 for(const [id,label] of [["protein-label","Protein (g)"],["fat-label","Fat (g)"],["carbs-label","Carbohydrates (g)"],["fiber-label","Fibre (g)"]])assert.ok(html.includes('id="'+id+'">'+label+'</'));
 assert.doesNotMatch(html,/class="unit-suffix"/);
 assert.doesNotMatch(css,/background:#f1f4f5;color:#52616a/);
 const checkbox=html.indexOf('id="food-is-beverage"'),help=html.indexOf('id="beverage-info-help"'),fields=html.indexOf('id="food-beverage-fields"');
 assert.ok(checkbox>=0&&help>checkbox&&fields>help);
});
test("v0.12.2 restores default profile identity without replacing its nutrient data",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 assert.match(app,/if\(profile\.isDefault\)profile\.name=t\("preparationDefaultName"\)/);
 assert.match(app,/preparation-restore-default/);
 assert.match(app,/profile\.isDefault=profile\.id===chosen\.id/);
 assert.match(app,/loadPreparationDraft\(chosen\.id\)/);
 assert.match(html,/id="preparation-restore-default"/);
 for(const locale of Object.keys(messages))for(const key of ["preparationManagerHelp","preparationAdvanced","preparationRestoreDefault","preparationDefaultRestored"])assert.ok(messages[locale][key],locale+" "+key);
});
test("v0.12.2 provides specific raw, roasted, skin and hull nut-seed presets",async()=>{
 const {getPreparationPresets}=await import("../src/preparations.js");
 const almond=getPreparationPresets({name:"Almond",category:"nuts-seeds"});
 for(const id of ["almond-raw-skin-on","almond-raw-skinless","almond-dry-roasted-skin-on","almond-dry-roasted-skinless"])assert.ok(almond.some(x=>x.id===id),id);
 const seeds=getPreparationPresets({name:"Pumpkin seeds",category:"nuts-seeds"});
 assert.ok(seeds.some(x=>x.id==="seed-raw-hulled"));
 assert.ok(seeds.some(x=>x.id==="seed-raw-unhulled"));
});

test("v0.12.2 updates custom profile names as soon as a suggested preparation changes",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const i18n=await readFile(new URL("../src/i18n.js",import.meta.url),"utf8");
 assert.match(app,/function syncPreparationPresetName\(\)[\s\S]*?profile\.name=t\(preset\.nameKey\);\$\("food-preparation-name"\)\.value=profile\.name/);
 assert.match(app,/\$\("preparation-preset-select"\)\.addEventListener\("change",syncPreparationPresetName\)/);
 assert.match(app,/if\(!profile\.isDefault\)profile\.name=t\(preset\.nameKey\)/);
 assert.match(app,/if\(profile\.isDefault\)status\(t\("preparationPresetAppliedDefault"\)\)/);
 assert.doesNotMatch(html,/id="preparation-preset-add"[^>]*hidden/);
 for(const locale of Object.keys(messages))for(const key of ["preparationPresetAppliedDefault","preparationPresetDraftCreated"])assert.ok(messages[locale][key],locale+" "+key);
 assert.match(i18n,/preparationDraftCreated/);
});


test("Diary food selection uses measurement-aware amount defaults and a concise preparation label",async()=>{
 const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const css=await readFile(new URL("../styles.css",import.meta.url),"utf8");
 for(const id of ["diary-recent-section","diary-recent-heading","diary-recent-foods","diary-favourite-section","diary-favourite-heading","diary-favourite-foods","entry-selected-food","entry-food-results-wrap","entry-food-results-status"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/id="diary-search-tools"[^>]*>/);
 assert.match(app,/function renderDiaryQuickFoods\(\)/);
 assert.match(app,/function chooseDiaryFood\(foodId\)/);
 assert.match(app,/nutrition-recent-foods/);
 assert.match(app,/nutrition-last-preparation-by-food/);
 assert.match(app,/rememberPreparationForFood\(food,profileId\)/);
 assert.match(app,/function setEntryDefaultAmount\(food,unit=\$\("entry-unit"\)\.value\)\{\$\("entry-amount"\)\.value=String\(defaultDiaryAmount\(unit\)\);\}/);
 for(const locale of Object.keys(messages))for(const key of ["addFoodHeading","recentFoodsHeading","favouriteFoodsHeading","searchFullLibrary","selectedFood"])assert.ok(messages[locale][key],locale+" "+key);
 assert.match(css,/\.diary-quick-food-list/);
 assert.ok(app.includes('"entry-preparation-label":"entryPreparation"'));
 assert.ok(app.includes('setEntryDefaultAmount(food);$("entry-quantity-basis-wrap")'));
 for(const locale of Object.keys(messages))assert.equal(messages[locale].entryPreparation,locale.startsWith("en")?"Preparation":locale==="es"?"Preparación":"Préparation");

});


test("v0.12.2 safely saves preparation profiles with empty or legacy named-portion rows",async()=>{
 const app=await readFile(new URL("../src/app.js",import.meta.url),"utf8");
 const save=app.slice(app.indexOf("function saveActivePreparationDraft"),app.indexOf("function loadPreparationDraft"));
 const render=app.slice(app.indexOf("function renderPreparationPortions"),app.indexOf("function initialiseFoodPreparations"));
 assert.match(save,/\.flatMap\(row=>\{/);
 assert.match(save,/if\(!name&&edibleQuantity===null\)return \[\]/);
 assert.match(save,/id:row\.dataset\.portionId\|\|uid\(\)/);
 assert.match(render,/row\.dataset\.portionId=portion\.id\|\|uid\(\)/);
 assert.match(render,/name\.value=portion\.name\?\?portion\.unit\?\?""/);
 const {validatePreparationProfile}=await import("../src/preparations.js");
 const valid={id:"chicken-profile",name:"Skinless, boneless",reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:null,fat:null,carbs:null,fiber:null,energy:null,carbConvention:"eu"},portions:[],yieldConversion:null};
 assert.equal(validatePreparationProfile(valid),valid);
});
