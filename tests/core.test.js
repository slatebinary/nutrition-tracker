import test from "node:test";
import assert from "node:assert/strict";
import {numberOrNull,estimateEnergy,checkEnergy,scaleNutrients,sumKnown,validateFood,validateEntry,validateFluidRecord,normalizeFoodRecord,normalizeEntryRecord,inventoryBalance,makeBackup,restoreBackup,STORES,DB_VERSION,checksum,weightToKg,weightFromKg,foodQuantityInBasis,foodQuantityUnits,defaultDiaryAmount} from "../src/core.js";
import {aggregateDaily,summarize} from "../src/analytics.js";
import {calculateRecipeNutrients} from "../src/recipes.js";
import {validateRecipe} from "../src/core.js";
import {getPreparationProfiles,validatePreparationProfile,validatePreparationProfiles,preparationQuantityInBasis,scalePreparationNutrients,snapshotPreparationConsumption} from "../src/preparations.js";
import {calculateBeverageContribution,fluidConsumptionContribution,calculateCombinationBeverage,summarizeBeverageContributions} from "../src/consumption.js";
import {calculateRecipeBeverage} from "../src/recipes.js";
test("blank nutrient values remain unknown and zero remains zero",()=>{assert.equal(numberOrNull(""),null);assert.equal(numberOrNull("0"),0);});
test("4/9/4 energy estimate requires all three macros",()=>{assert.equal(estimateEnergy({protein:10,fat:5,carbs:20}),165);assert.equal(estimateEnergy({protein:10,fat:null,carbs:20}),null);});
test("energy comparison distinguishes consistent, review and insufficient data",()=>{assert.equal(checkEnergy({protein:10,fat:5,carbs:20,energy:165}).status,"consistent");assert.equal(checkEnergy({protein:10,fat:10,carbs:10,energy:300}).status,"review");assert.equal(checkEnergy({protein:10,fat:null,carbs:null,energy:40}).status,"insufficient-data");});
test("Diary amount defaults are 100 for grams and millilitres, and 1 for discrete units",()=>{assert.equal(defaultDiaryAmount("g"),100);assert.equal(defaultDiaryAmount("ml"),100);for(const unit of ["piece","portion","slice","large egg","serving","custom"])assert.equal(defaultDiaryAmount(unit),1);});

test("nutrient scaling uses basis quantity and preserves unknowns",()=>{assert.deepEqual(scaleNutrients({baseQuantity:1,protein:20,fat:null,carbs:10,energy:150},.5),{protein:10,fat:null,carbs:5,energy:75,fiber:null});assert.deepEqual(scaleNutrients({baseQuantity:100,protein:20,fat:null,carbs:10,energy:150},50),{protein:10,fat:null,carbs:5,fiber:null,energy:75});});
test("daily sums ignore unknown values but include recorded zero",()=>{assert.equal(sumKnown([{p:0},{p:null},{p:2}],"p"),2);assert.equal(sumKnown([{p:null}],"p"),null);});
test("food validation rejects missing names and nonpositive basis quantity",()=>{assert.throws(()=>validateFood({name:"",unit:"g",baseQuantity:100}));assert.throws(()=>validateFood({name:"Egg",unit:"g",baseQuantity:0}));});
test("diary validation requires positive amount and complete snapshot shape",()=>{assert.throws(()=>validateEntry({foodName:"Egg",date:"2026-01-01",time:"12:00",amount:0,nutrients:{}}));});
test("inventory balance is the sum of ledger deltas",()=>{assert.equal(inventoryBalance([{foodId:"x",delta:4},{foodId:"x",delta:-1},{foodId:"y",delta:8}],"x"),3);});

test("weight values convert to canonical kilograms and back",()=>{const kg=weightToKg(220.46226218,"lb");assert.ok(Math.abs(kg-100)<1e-8);assert.ok(Math.abs(weightFromKg(kg,"lb")-220.46226218)<1e-8);assert.equal(weightToKg(0,"kg"),null);});

test("daily analytics aggregate only known nutrients and preserve unknown days",()=>{
 const days=aggregateDaily([
  {date:"2026-12-01",nutrients:{protein:10,fat:null,carbs:4,energy:80}},
  {date:"2026-12-01",nutrients:{protein:5,fat:2,carbs:null,energy:null}},
  {date:"2026-12-02",nutrients:{protein:null,fat:null,carbs:null,energy:null}}
 ]);
 assert.deepEqual(days,[
  {date:"2026-12-01",protein:15,fat:null,carbs:null,fiber:null,energy:null},
  {date:"2026-12-02",protein:null,fat:null,carbs:null,fiber:null,energy:null}
 ]);
});
test("daily analytics preserve explicit zero values when all entries record zero",()=>{
 const days=aggregateDaily([{date:"2026-12-03",nutrients:{protein:0,fat:0,carbs:0,energy:0}}]);
 assert.deepEqual(days,[{date:"2026-12-03",protein:0,fat:0,carbs:0,fiber:null,energy:0}]);
});
test("analytics summary calculates count, mean, median and extrema",()=>{
 assert.deepEqual(summarize([1,2,3,4]),{count:4,average:2.5,median:2.5,min:1,max:4});
 assert.deepEqual(summarize([null,NaN]),{count:0,average:null,median:null,min:null,max:null});
});

test("recipe nutrients are calculated per serving and preserve unknown ingredient data",()=>{
 const foods=[{id:"a",baseQuantity:100,protein:10,fat:2,carbs:5,energy:80},{id:"b",baseQuantity:1,protein:4,fat:1,carbs:null,energy:25}];
 const recipe={servings:2,ingredients:[{foodId:"a",amount:200},{foodId:"b",amount:1}]};
 assert.deepEqual(calculateRecipeNutrients(recipe,foods),{protein:12,fat:2.5,carbs:null,fiber:null,energy:92.5});
});
test("recipe validation requires a name, positive servings and ingredients",()=>{
 assert.throws(()=>validateRecipe({name:"",servings:1,ingredients:[{foodId:"a",amount:1}]}));
 assert.throws(()=>validateRecipe({name:"Soup",servings:0,ingredients:[{foodId:"a",amount:1}]}));
 assert.throws(()=>validateRecipe({name:"Soup",servings:1,ingredients:[]}));
 assert.doesNotThrow(()=>validateRecipe({name:"Soup",servings:2,ingredients:[{foodId:"a",amount:100}]}));
});

test("package weights distinguish gross, net and drained quantities without using gross for nutrition",()=>{
 const food=validateFood({id:"sardines",name:"Sardines",unit:"g",baseQuantity:100,protein:24,fat:10,carbs:0,energy:190,packageInfo:{grossWeight:150,netWeight:100,drainedWeight:70,nutritionBasis:"drained",packageName:"can",portionsPerPackage:4,portionName:"fish",portionWeight:null}});
 assert.equal(foodQuantityInBasis(food,1,"can"),70);
 assert.equal(foodQuantityInBasis(food,2,"fish"),35);
 assert.equal(foodQuantityInBasis(food,35,"g"),35);
 assert.deepEqual(foodQuantityUnits(food).map(x=>x.value),["g","can","fish"]);
 assert.ok(Math.abs(scaleNutrients(food,foodQuantityInBasis(food,2,"fish")).protein-8.4)<1e-10);
});
test("explicit average portion weight overrides the equal-share estimate",()=>{
 const food={unit:"g",baseQuantity:100,packageInfo:{grossWeight:160,netWeight:110,drainedWeight:80,nutritionBasis:"drained",packageName:"can",portionsPerPackage:4,portionName:"fish",portionWeight:18}};
 assert.equal(foodQuantityInBasis(food,2,"fish"),36);
});
test("net-basis packages do not offer fish portions or use drained weight",()=>{
 const food={unit:"g",baseQuantity:100,packageInfo:{grossWeight:150,netWeight:100,drainedWeight:70,nutritionBasis:"net",packageName:"can",portionsPerPackage:4,portionName:"fish"}};
 assert.equal(foodQuantityInBasis(food,1,"can"),100);
 assert.deepEqual(foodQuantityUnits(food).map(x=>x.value),["g","can"]);
});
test("gross-only package information remains optional and does not change legacy units",()=>{
 const food=validateFood({name:"Packaged food",unit:"piece",baseQuantity:1,protein:1,fat:1,carbs:1,energy:17,packageInfo:{grossWeight:150,netWeight:null,drainedWeight:null,nutritionBasis:"net",packageName:"can",portionsPerPackage:null,portionName:"fish",portionWeight:null}});
 assert.deepEqual(foodQuantityUnits(food),[{value:"piece",label:"piece"}]);
 assert.equal(foodQuantityInBasis(food,2,"piece"),2);
});

test("recipe calculations convert package and portion units into the nutritional basis",()=>{
 const foods=[{id:"sardines",unit:"g",baseQuantity:100,protein:24,fat:10,carbs:0,energy:190,packageInfo:{grossWeight:150,netWeight:100,drainedWeight:70,nutritionBasis:"drained",packageName:"can",portionsPerPackage:4,portionName:"fish"}}];
 const recipe={servings:1,ingredients:[{foodId:"sardines",amount:2,unit:"fish"}]};
 const result=calculateRecipeNutrients(recipe,foods);assert.ok(Math.abs(result.protein-8.4)<1e-10);assert.deepEqual({...result,protein:8.4},{protein:8.4,fat:3.5,carbs:0,fiber:null,energy:66.5});
});

test("package validation rejects inconsistent gross, net and drained weights",()=>{
 const base={name:"Fish",unit:"g",baseQuantity:100,protein:10,fat:5,carbs:0,energy:85};
 assert.throws(()=>validateFood({...base,packageInfo:{grossWeight:90,netWeight:100,drainedWeight:70,nutritionBasis:"drained"}}),/Gross weight/);
 assert.throws(()=>validateFood({...base,packageInfo:{grossWeight:150,netWeight:100,drainedWeight:110,nutritionBasis:"drained"}}),/Drained weight/);
 assert.throws(()=>validateFood({...base,packageInfo:{grossWeight:150,netWeight:null,drainedWeight:70,nutritionBasis:"net"}}),/Enter net weight/);
});


test("fluid records validate volume, date, time and beverage type",()=>{const base={id:"f1",date:"2026-12-12",time:"09:30",kind:"tea",amountMl:250,note:""};assert.deepEqual(validateFluidRecord(base),base);assert.throws(()=>validateFluidRecord({...base,amountMl:0}));assert.throws(()=>validateFluidRecord({...base,kind:"unknown"}));assert.throws(()=>validateFluidRecord({...base,amountMl:10001}));});

test("fluid validation rejects impossible calendar dates and clock times",()=>{const base={id:"f1",date:"2026-12-12",time:"09:30",kind:"tea",amountMl:250};assert.doesNotThrow(()=>validateFluidRecord(base));assert.throws(()=>validateFluidRecord({...base,date:"2026-02-30"}));assert.throws(()=>validateFluidRecord({...base,time:"24:00"}));assert.throws(()=>validateFluidRecord({...base,time:"09:60"}));});

test("EU carbohydrate values are already available carbohydrate; US total carbohydrate subtracts known fibre",()=>{assert.deepEqual(scaleNutrients({baseQuantity:100,protein:10,fat:2,carbs:30,fiber:8,energy:180,carbConvention:"eu"},50),{protein:5,fat:1,carbs:15,fiber:4,energy:90});assert.equal(scaleNutrients({baseQuantity:100,protein:10,fat:2,carbs:30,fiber:8,energy:180,carbConvention:"us"},50).carbs,11);assert.equal(scaleNutrients({baseQuantity:100,protein:10,fat:2,carbs:30,fiber:null,energy:180,carbConvention:"us"},50).carbs,null);});
test("food validation defaults old records to EU convention and rejects impossible US fibre values",()=>{const legacy=validateFood({id:"f",name:"Food",unit:"g",baseQuantity:100,protein:null,fat:null,carbs:10,fiber:null,energy:null});assert.equal(legacy.carbConvention,"eu");assert.throws(()=>validateFood({id:"us",name:"US food",unit:"g",baseQuantity:100,protein:null,fat:null,carbs:10,fiber:11,energy:null,carbConvention:"us"}));});

test("energy estimate normalizes US total carbohydrate and accounts approximately for fibre",()=>{assert.equal(estimateEnergy({protein:10,fat:5,carbs:30,fiber:8,carbConvention:"us"}),189);assert.equal(estimateEnergy({protein:10,fat:5,carbs:30,fiber:null,carbConvention:"us"}),null);assert.equal(estimateEnergy({protein:10,fat:5,carbs:20,fiber:8,carbConvention:"eu"}),181);});

test("combination calculations normalize US carbohydrate labels before summing ingredients",()=>{const foods=[{id:"eu",unit:"g",baseQuantity:100,protein:10,fat:2,carbs:20,fiber:5,energy:150,carbConvention:"eu"},{id:"us",unit:"g",baseQuantity:100,protein:10,fat:2,carbs:30,fiber:10,energy:180,carbConvention:"us"}];const recipe={servings:1,ingredients:[{foodId:"eu",amount:100},{foodId:"us",amount:100}]};assert.equal(calculateRecipeNutrients(recipe,foods).carbs,40);assert.equal(calculateRecipeNutrients(recipe,foods).fiber,15);});
test("combination available carbohydrates remain unknown if US fibre is unknown",()=>{const foods=[{id:"us",unit:"g",baseQuantity:100,protein:10,fat:2,carbs:30,fiber:null,energy:180,carbConvention:"us"}];const recipe={servings:1,ingredients:[{foodId:"us",amount:100}]};assert.equal(calculateRecipeNutrients(recipe,foods).carbs,null);});

test("legacy food and diary records normalize missing fibre and convention to explicit unknown/EU defaults",()=>{const food={id:"f",name:"Food",unit:"g",baseQuantity:100};assert.deepEqual(normalizeFoodRecord(food),{id:"f",name:"Food",unit:"g",baseQuantity:100,fiber:null,carbConvention:"eu"});const entry={id:"e",nutrients:{protein:1},sourceSnapshot:{baseQuantity:100,carbs:5}};normalizeEntryRecord(entry);assert.equal(entry.nutrients.fiber,null);assert.equal(entry.sourceSnapshot.fiber,null);assert.equal(entry.sourceSnapshot.carbConvention,"eu");});

function fakeDatabase(seed={}){const state=Object.fromEntries(STORES.map(name=>[name,structuredClone(seed[name]??[])]));const db={transaction(names,mode){const tx={objectStore(name){return{getAll(){const request={};Object.defineProperty(request,"onsuccess",{set(handler){queueMicrotask(()=>{request.result=structuredClone(state[name]);handler();});}});return request;},clear(){state[name]=[];},put(value){const index=state[name].findIndex(x=>x.id===value.id);if(index<0)state[name].push(structuredClone(value));else state[name][index]=structuredClone(value);}};}};Object.defineProperty(tx,"oncomplete",{set(handler){queueMicrotask(()=>queueMicrotask(handler));}});return tx;}};return{db,state};}

test("v4 JSON backup round-trips fluid records, preferences and carbohydrate conventions",async()=>{const seed={foods:[{id:"f",name:"US oats",unit:"g",baseQuantity:100,protein:10,fat:5,carbs:60,fiber:10,carbConvention:"us",energy:350}],entries:[{id:"e",foodId:"f",foodName:"US oats",amount:50,unit:"g",canonicalAmount:50,baseQuantity:100,sourceSnapshot:{baseQuantity:100,protein:10,fat:5,carbs:60,fiber:10,carbConvention:"us",energy:350},date:"2026-12-12",time:"08:00",nutrients:{protein:5,fat:2.5,carbs:25,fiber:5,energy:175}}],fluids:[{id:"w",date:"2026-12-12",time:"09:00",kind:"water",amountMl:300}],settings:[{id:"hydration",dailyTargetMl:2000}]};const source=fakeDatabase(seed),backup=await makeBackup(source.db),payload=JSON.parse(backup).payload;assert.equal(payload.schemaVersion,DB_VERSION);assert.equal(payload.formatVersion,1);const target=fakeDatabase();await restoreBackup(target.db,backup);assert.deepEqual(target.state.foods,seed.foods);assert.deepEqual(target.state.entries,seed.entries);assert.deepEqual(target.state.fluids,seed.fluids);assert.deepEqual(target.state.settings,seed.settings);});
test("v3 JSON backups restore with fibre unknown and EU carbohydrate convention",async()=>{const payload={format:"nutrition-tracker-backup",schemaVersion:3,exportedAt:"2026-12-12T08:00:00.000Z",data:{foods:[{id:"f",name:"Old food",unit:"g",baseQuantity:100,protein:5,fat:2,carbs:10,energy:80}],entries:[{id:"e",foodId:"f",foodName:"Old food",amount:100,unit:"g",date:"2026-12-12",time:"08:00",nutrients:{protein:5,fat:2,carbs:10,energy:80},sourceSnapshot:{baseQuantity:100,protein:5,fat:2,carbs:10,energy:80}}],weights:[],inventory:[],recipes:[]}};const backup=JSON.stringify({payload,sha256:await checksum(JSON.stringify(payload))}),target=fakeDatabase();await restoreBackup(target.db,backup);assert.equal(target.state.foods[0].fiber,null);assert.equal(target.state.foods[0].carbConvention,"eu");assert.equal(target.state.entries[0].nutrients.fiber,null);assert.equal(target.state.entries[0].sourceSnapshot.carbConvention,"eu");assert.deepEqual(target.state.fluids,[]);assert.deepEqual(target.state.settings,[]);});


const appleFood={
 id:"apple",name:"Apple",unit:"g",baseQuantity:100,
 preparations:[
  {id:"whole",name:"Raw, with peel and core",isDefault:true,preparation:{state:"raw",peel:"present",core:"present"},reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu"},portions:[],yieldConversion:null},
  {id:"peeled-cored",name:"Raw, peeled and cored",isDefault:false,preparation:{state:"raw",peel:"removed",core:"removed"},reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:0.2,fat:0.1,carbs:11,fiber:1.3,energy:45,carbConvention:"eu"},portions:[],yieldConversion:null}
 ]
};

test("legacy foods resolve to one implicit preparation profile without changing their records",()=>{
 const food={id:"old",name:"Old food",unit:"g",baseQuantity:100,protein:10,fat:2,carbs:20,fiber:4,energy:140,carbConvention:"eu",packageInfo:{netWeight:200,nutritionBasis:"net",packageName:"pack"}};
 const before=structuredClone(food),profiles=getPreparationProfiles(food);
 assert.equal(profiles.length,1);assert.equal(profiles[0].isLegacy,true);assert.equal(profiles[0].isDefault,true);
 assert.deepEqual(food,before);
 assert.deepEqual(scalePreparationNutrients(food,50,"g").nutrients,{protein:5,fat:1,carbs:10,fiber:2,energy:70});
 assert.deepEqual(validatePreparationProfiles(food).map(x=>x.id),["legacy-default"]);
});

test("apple preparation profiles keep distinct nutrient compositions",()=>{
 const whole=scalePreparationNutrients(appleFood,150,"g","whole").nutrients;
 const peeled=scalePreparationNutrients(appleFood,150,"g","peeled-cored").nutrients;
 assert.ok(Math.abs(whole.fiber-3.6)<1e-10);assert.ok(Math.abs(peeled.fiber-1.95)<1e-10);
 assert.equal(whole.carbs,18);assert.equal(peeled.carbs,16.5);
 assert.equal(getPreparationProfiles(appleFood).length,2);
});

test("portion conversions belong to a preparation profile and use edible reference quantities",()=>{
 const food={id:"egg",name:"Egg",unit:"g",baseQuantity:100,preparations:[
  {id:"shelled",name:"Without shell",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:13,fat:11,carbs:1,fiber:0,energy:155,carbConvention:"eu"},portions:[{id:"large",name:"Large egg",unit:"large egg",quantity:1,edibleQuantity:60,edibleUnit:"g"}]},
  {id:"shell-on",name:"With shell",isDefault:false,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:11,fat:9,carbs:1,fiber:0,energy:140,carbConvention:"eu"},portions:[{id:"large-shell",name:"Large egg with shell",unit:"large egg with shell",quantity:1,edibleQuantity:68,edibleUnit:"g"}]}
 ]};
 assert.equal(preparationQuantityInBasis(getPreparationProfiles(food)[0],2,"large egg").quantity,120);
 assert.equal(preparationQuantityInBasis(getPreparationProfiles(food)[1],2,"large egg with shell").quantity,136);
 assert.throws(()=>preparationQuantityInBasis(getPreparationProfiles(food)[0],1,"large egg with shell"),/not available/);
});

test("gross weight is converted only when the user explicitly selects it and the profile has a yield",()=>{
 const profile={id:"apple-whole",name:"Whole apple",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu"},portions:[],yieldConversion:{inputBasis:"gross",outputBasis:"edible",inputUnit:"g",outputUnit:"g",factor:0.88,method:"Measured average from this batch"}};
 assert.throws(()=>preparationQuantityInBasis({...profile,yieldConversion:null},180,"g",{quantityBasis:"gross"}),/No gross-to-edible/);
 const converted=preparationQuantityInBasis(profile,180,"g",{quantityBasis:"gross"});
 assert.equal(converted.quantity,158.4);assert.equal(converted.estimated,true);
 const food={id:"apple",name:"Apple",unit:"g",baseQuantity:100,preparations:[profile]};
 const result=scalePreparationNutrients(food,180,"g",profile.id,{quantityBasis:"gross"});
 assert.equal(result.estimated,true);assert.equal(result.quantity,158.4);
});

test("shell-on egg gross mass cannot be treated as edible mass without a configured yield",()=>{
 const profile={id:"shell-on",name:"Egg with shell",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:11,fat:9,carbs:1,fiber:0,energy:140,carbConvention:"eu"},portions:[],yieldConversion:null};
 assert.throws(()=>preparationQuantityInBasis(profile,70,"g",{quantityBasis:"gross"}),/No gross-to-edible/);
});

test("preparation profiles retain independent EU/US carbohydrate conventions",()=>{
 const food={id:"bread",name:"Bread",unit:"g",baseQuantity:100,preparations:[
  {id:"eu",name:"EU label",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:10,fat:2,carbs:30,fiber:8,energy:180,carbConvention:"eu"},portions:[]},
  {id:"us",name:"US label",isDefault:false,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:10,fat:2,carbs:30,fiber:8,energy:180,carbConvention:"us"},portions:[]}
 ]};
 assert.equal(scalePreparationNutrients(food,100,"g","eu").nutrients.carbs,30);
 assert.equal(scalePreparationNutrients(food,100,"g","us").nutrients.carbs,22);
});

test("consumption snapshots preserve profile, selected portion conversion and nutrient values",()=>{
 const food={id:"bread",name:"Protein bread",unit:"g",baseQuantity:100,preparations:[
  {id:"slice",name:"Standard slice",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:25,fat:4,carbs:10,fiber:8,energy:180,carbConvention:"eu"},portions:[{id:"slice-45",name:"45 g slice",unit:"slice",quantity:1,edibleQuantity:45,edibleUnit:"g"}]}
 ]};
 const snapshot=snapshotPreparationConsumption(food,2,"slice","slice");
 assert.equal(snapshot.profileId,"slice");assert.equal(snapshot.enteredQuantity,2);assert.equal(snapshot.resolvedQuantity,90);
 assert.equal(snapshot.nutrients.protein,22.5);assert.equal(snapshot.profileNutrients.protein,25);assert.equal(snapshot.calculationVersion,1);assert.equal(snapshot.conversion.portionId,"slice-45");
 food.preparations[0].nutrients.protein=99;
 assert.equal(snapshot.nutrients.protein,22.5);
});

test("preparation profile collections require unique IDs and exactly one default",()=>{
 const valid=structuredClone(appleFood);assert.equal(validatePreparationProfiles(valid).length,2);
 const duplicate=structuredClone(appleFood);duplicate.preparations[1].id="whole";
 assert.throws(()=>validatePreparationProfiles(duplicate),/IDs must be unique/);
 const noDefault=structuredClone(appleFood);noDefault.preparations.forEach(x=>x.isDefault=false);
 assert.throws(()=>validatePreparationProfiles(noDefault),/Exactly one/);
});

test("preparation validation rejects invalid yield and nutrient reference data",()=>{
 const base={id:"p",name:"Peeled",isDefault:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:1,fat:1,carbs:2,fiber:3,energy:20,carbConvention:"us"},portions:[]};
 assert.throws(()=>validatePreparationProfile(base),/Fibre cannot exceed/);
 assert.throws(()=>validatePreparationProfile({...base,nutrients:{...base.nutrients,fiber:1},yieldConversion:{inputBasis:"gross",outputBasis:"edible",inputUnit:"g",outputUnit:"g",factor:1.2,method:"estimate"}}),/yield must be a factor/);
});


test("Combination calculations can select a preparation profile per ingredient",()=>{
 const foods=[appleFood];
 const recipe={servings:1,ingredients:[{foodId:"apple",amount:100,unit:"g",preparationId:"peeled-cored"}]};
 assert.deepEqual(calculateRecipeNutrients(recipe,foods),{protein:0.2,fat:0.1,carbs:11,fiber:1.3,energy:45});
});


test("profile-aware calculations retain legacy package unit conversion",()=>{
 const food={id:"fish",name:"Fish",unit:"g",baseQuantity:100,protein:24,fat:10,carbs:0,fiber:0,energy:190,packageInfo:{grossWeight:150,netWeight:100,drainedWeight:70,nutritionBasis:"drained",packageName:"can",portionsPerPackage:4,portionName:"fish"},preparations:[
  {id:"drained",name:"Drained",isDefault:true,isLegacy:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:24,fat:10,carbs:0,fiber:0,energy:190,carbConvention:"eu"},portions:[]},
  {id:"rinsed",name:"Rinsed",isDefault:false,isLegacy:false,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:25,fat:8,carbs:0,fiber:0,energy:170,carbConvention:"eu"},portions:[]}
 ]};
 const result=scalePreparationNutrients(food,2,"fish","rinsed");
 assert.ok(Math.abs(result.nutrients.protein-8.75)<1e-10);
 assert.ok(Math.abs(result.quantity-35)<1e-10);
});

test("Food preparation profiles are stored as independent compositions with one default",()=>{
 const food={id:"apple",name:"Apple",unit:"g",baseQuantity:100,protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu",preparations:structuredClone(appleFood.preparations)};
 assert.equal(validatePreparationProfiles(food).length,2);
 assert.notEqual(food.preparations[0].nutrients.fiber,food.preparations[1].nutrients.fiber);
});

test("diary and Combination UI expose preparation profile selectors",async()=>{
 const fs=await import("node:fs/promises");
 const html=await fs.readFile(new URL("../index.html",import.meta.url),"utf8");
 const app=await fs.readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(html,/id="food-preparation-select"/);assert.match(html,/id="preparation-portions"/);assert.match(html,/id="preparation-portion-add"/);assert.match(html,/id="preparation-yield-enabled"/);assert.match(html,/id="entry-quantity-basis"/);assert.match(html,/id="food-is-beverage"/);assert.match(html,/id="recipe-beverage-volume"/);assert.match(html,/id="recipe-add-beverage"/);
 assert.match(html,/id="entry-preparation"/);
 assert.match(app,/snapshotPreparationConsumption\(food,amount,enteredUnit,profileId/);
 assert.match(app,/preparationId:row\.querySelector\("\.recipe-preparation-select"\)\.value/);assert.match(app,/preparation_snapshot_json/);assert.match(app,/preparations_json/);assert.match(app,/ingredient_preparation_id/);assert.match(app,/beverage_info_json/);assert.match(app,/beverage_snapshot_json/);assert.match(app,/beverageSnapshot:calculateRecipeBeverage\(recipe,foods\)/);assert.match(app,/summarizeBeverageContributions\(contributions\)/);assert.match(app,/componentType:"direct-beverage"/);
});


test("Combination diary logging captures immutable preparation snapshots for each ingredient",async()=>{
 const fs=await import("node:fs/promises");
 const app=await fs.readFile(new URL("../src/app.js",import.meta.url),"utf8");
 assert.match(app,/function snapshotRecipeIngredients\(recipe\)/);
 assert.match(app,/combinationSnapshot:\{recipeId:recipe\.id,recipeName:recipe\.name,servings:recipe\.servings,ingredients:snapshotRecipeIngredients\(recipe\)\}/);
});


test("legacy default profiles can use newly defined named portion variants",()=>{
 const food={id:"egg",name:"Egg",unit:"g",baseQuantity:100,protein:13,fat:11,carbs:1,fiber:0,energy:155,carbConvention:"eu",preparations:[
  {id:"legacy-default",name:"Without shell",isDefault:true,isLegacy:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:13,fat:11,carbs:1,fiber:0,energy:155,carbConvention:"eu"},portions:[{id:"large",name:"Large egg",unit:"large egg",quantity:1,edibleQuantity:60,edibleUnit:"g"}],yieldConversion:null}
 ]};
 const result=scalePreparationNutrients(food,2,"large egg","legacy-default");
 assert.ok(Math.abs(result.nutrients.protein-15.6)<1e-10);
 assert.equal(result.quantity,120);
});

test("gross-to-edible yield estimates are supported on the legacy default profile",()=>{
 const food={id:"apple",name:"Apple",unit:"g",baseQuantity:100,protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu",preparations:[
  {id:"legacy-default",name:"Whole apple",isDefault:true,isLegacy:true,reference:{quantity:100,unit:"g",weightBasis:"edible"},nutrients:{protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu"},portions:[],yieldConversion:{inputBasis:"gross",outputBasis:"edible",inputUnit:"g",outputUnit:"g",factor:0.88,method:"Measured batch average"}}
 ]};
 const result=scalePreparationNutrients(food,180,"g","legacy-default",{quantityBasis:"gross"});
 assert.equal(result.estimated,true);assert.ok(Math.abs(result.quantity-158.4)<1e-10);
});


test("preparation profiles and historical profile snapshots survive JSON backup restore",async()=>{
 const food={id:"apple",name:"Apple",unit:"g",baseQuantity:100,protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu",preparations:structuredClone(appleFood.preparations)};
 const milk={id:"milk",name:"Milk",unit:"ml",baseQuantity:100,protein:3.4,fat:3.6,carbs:4.8,fiber:0,energy:64,carbConvention:"eu",beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:null}};
 const profileSnapshot=snapshotPreparationConsumption(food,180,"g","whole",{quantityBasis:"edible"});
 const entry={id:"entry-apple",foodId:"apple",foodName:"Apple",amount:180,unit:"g",canonicalAmount:180,baseQuantity:100,sourceSnapshot:{baseQuantity:100,protein:0.3,fat:0.2,carbs:12,fiber:2.4,energy:52,carbConvention:"eu",preparationSnapshot:profileSnapshot,combinationSnapshot:{ingredients:[{componentType:"direct-beverage",beverageKind:"tea",amount:200,unit:"ml"}]},beverageSnapshot:{isBeverage:true,volumeMl:250,nonAlcoholicVolumeMl:250,plainWaterMl:0,alcoholABV:0,ethanolGrams:0,alcoholEnergyKcal:0}},date:"2026-12-12",time:"13:00",nutrients:profileSnapshot.nutrients};
 const source=fakeDatabase({foods:[food,milk],entries:[entry]}),backup=await makeBackup(source.db),target=fakeDatabase();
 await restoreBackup(target.db,backup);
 assert.deepEqual(target.state.foods,[food,milk]);assert.deepEqual(target.state.entries,[entry]);
});


test("Food beverage properties calculate volume, ethanol mass and separate alcohol energy",()=>{
 const milk=calculateBeverageContribution(250,{volumeMlPerFoodUnit:1,alcoholABV:null});
 assert.equal(milk.volumeMl,250);assert.equal(milk.nonAlcoholicVolumeMl,250);assert.equal(milk.ethanolGrams,0);
 const beer=calculateBeverageContribution(500,{volumeMlPerFoodUnit:1,alcoholABV:5});
 assert.equal(beer.volumeMl,500);assert.equal(beer.nonAlcoholicVolumeMl,0);
 assert.ok(Math.abs(beer.ethanolGrams-19.725)<1e-10);
 assert.ok(Math.abs(beer.alcoholEnergyKcal-138.075)<1e-10);
});

test("direct water, tea and coffee records map into the common beverage contribution model",()=>{
 assert.deepEqual(fluidConsumptionContribution({kind:"water",amountMl:350}),{isBeverage:true,volumeMl:350,nonAlcoholicVolumeMl:350,plainWaterMl:350,alcoholABV:0,ethanolGrams:0,alcoholEnergyKcal:0});
 assert.equal(fluidConsumptionContribution({kind:"tea",amountMl:250}).plainWaterMl,0);
});

test("Combination finished volume is explicit and is not inferred from ingredient volumes",()=>{
 const ingredients=[calculateBeverageContribution(50,{volumeMlPerFoodUnit:1,alcoholABV:40}),calculateBeverageContribution(150,{volumeMlPerFoodUnit:1,alcoholABV:null})];
 const unknownVolume=calculateCombinationBeverage(null,ingredients);
 assert.equal(unknownVolume.volumeMl,null);assert.equal(unknownVolume.nonAlcoholicVolumeMl,0);
 assert.ok(Math.abs(unknownVolume.ethanolGrams-15.78)<1e-10);
 const finished=calculateCombinationBeverage(250,ingredients);
 assert.equal(finished.volumeMl,250);assert.ok(Math.abs(finished.alcoholABV-8)<0.01);
});

test("beverage aggregation keeps unknown finished volume distinct from zero and excludes alcohol from hydration volume",()=>{
 const summary=summarizeBeverageContributions([
  fluidConsumptionContribution({kind:"water",amountMl:500}),
  calculateBeverageContribution(250,{volumeMlPerFoodUnit:1,alcoholABV:null}),
  calculateBeverageContribution(330,{volumeMlPerFoodUnit:1,alcoholABV:5}),
  calculateCombinationBeverage(null,[calculateBeverageContribution(30,{volumeMlPerFoodUnit:1,alcoholABV:40})])
 ]);
 assert.equal(summary.totalVolumeMl,1080);
 assert.equal(summary.nonAlcoholicVolumeMl,750);
 assert.equal(summary.plainWaterMl,500);
 assert.ok(Math.abs(summary.ethanolGrams-(330*.05*.789+30*.4*.789))<1e-10);
});


test("Food validation accepts valid beverage properties and rejects invalid ABV",()=>{
 const base={id:"beer",name:"Beer",unit:"ml",baseQuantity:100,protein:0,fat:0,carbs:3,energy:43,beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:5}};
 assert.equal(validateFood(structuredClone(base)).beverageInfo.alcoholABV,5);
 assert.throws(()=>validateFood({...base,beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:105}}),/between 0 and 100/);
 assert.throws(()=>validateFood({...base,beverageInfo:{volumeMlPerFoodUnit:0,alcoholABV:5}}),/volume per Food unit/);
});

test("Combination alcohol is calculated from ingredient ABV and divided by servings",()=>{
 const beer={id:"beer",name:"Beer",unit:"ml",baseQuantity:100,protein:0,fat:0,carbs:3,fiber:0,energy:43,carbConvention:"eu",beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:5}};
 const recipe={servings:2,beverageVolumeMlPerServing:250,ingredients:[{foodId:"beer",amount:500,unit:"ml"}]};
 const result=calculateRecipeBeverage(recipe,[beer]);
 assert.equal(result.volumeMl,250);assert.ok(Math.abs(result.ethanolGrams-9.8625)<1e-10);
 assert.ok(Math.abs(result.alcoholABV-5)<1e-10);
});


test("Combination validation rejects a non-positive finished beverage volume",()=>{
 assert.throws(()=>validateRecipe({name:"Drink",servings:1,beverageVolumeMlPerServing:0,ingredients:[{foodId:"tea",amount:250,unit:"ml"}]}),/Finished beverage volume/);
});


test("plain beverage components contribute zero core nutrients and require finished volume",()=>{
 const tea={componentType:"direct-beverage",beverageKind:"tea",amount:250,unit:"ml"};
 const recipe={servings:1,beverageVolumeMlPerServing:250,ingredients:[tea]};
 assert.deepEqual(calculateRecipeNutrients(recipe,[]),{protein:0,fat:0,carbs:0,fiber:0,energy:0});
 assert.throws(()=>validateRecipe({name:"Tea with milk",servings:1,ingredients:[tea]}),/finished beverage volume/);
 assert.equal(validateRecipe({name:"Tea with milk",servings:1,beverageVolumeMlPerServing:250,ingredients:[tea]}).beverageVolumeMlPerServing,250);
 const beverage=calculateRecipeBeverage(recipe,[]);
 assert.equal(beverage.volumeMl,250);assert.equal(beverage.nonAlcoholicVolumeMl,250);
});
