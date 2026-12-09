import test from "node:test";
import assert from "node:assert/strict";
import {numberOrNull,estimateEnergy,checkEnergy,scaleNutrients,sumKnown,validateFood,validateEntry,inventoryBalance,weightToKg,weightFromKg} from "../src/core.js";
import {aggregateDaily,summarize} from "../src/analytics.js";
import {calculateRecipeNutrients} from "../src/recipes.js";
import {validateRecipe} from "../src/core.js";
test("blank nutrient values remain unknown and zero remains zero",()=>{assert.equal(numberOrNull(""),null);assert.equal(numberOrNull("0"),0);});
test("4/9/4 energy estimate requires all three macros",()=>{assert.equal(estimateEnergy({protein:10,fat:5,carbs:20}),165);assert.equal(estimateEnergy({protein:10,fat:null,carbs:20}),null);});
test("energy comparison distinguishes consistent, review and insufficient data",()=>{assert.equal(checkEnergy({protein:10,fat:5,carbs:20,energy:165}).status,"consistent");assert.equal(checkEnergy({protein:10,fat:10,carbs:10,energy:300}).status,"review");assert.equal(checkEnergy({protein:10,fat:null,carbs:null,energy:40}).status,"insufficient-data");});
test("nutrient scaling uses basis quantity and preserves unknowns",()=>{assert.deepEqual(scaleNutrients({baseQuantity:1,protein:20,fat:null,carbs:10,energy:150},.5),{protein:10,fat:null,carbs:5,energy:75});assert.deepEqual(scaleNutrients({baseQuantity:100,protein:20,fat:null,carbs:10,energy:150},50),{protein:10,fat:null,carbs:5,energy:75});});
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
  {date:"2026-12-01",protein:15,fat:2,carbs:4,energy:80},
  {date:"2026-12-02",protein:null,fat:null,carbs:null,energy:null}
 ]);
});
test("analytics summary calculates count, mean, median and extrema",()=>{
 assert.deepEqual(summarize([1,2,3,4]),{count:4,average:2.5,median:2.5,min:1,max:4});
 assert.deepEqual(summarize([null,NaN]),{count:0,average:null,median:null,min:null,max:null});
});

test("recipe nutrients are calculated per serving and preserve unknown ingredient data",()=>{
 const foods=[{id:"a",baseQuantity:100,protein:10,fat:2,carbs:5,energy:80},{id:"b",baseQuantity:1,protein:4,fat:1,carbs:null,energy:25}];
 const recipe={servings:2,ingredients:[{foodId:"a",amount:200},{foodId:"b",amount:1}]};
 assert.deepEqual(calculateRecipeNutrients(recipe,foods),{protein:12,fat:2.5,carbs:null,energy:92.5});
});
test("recipe validation requires a name, positive servings and ingredients",()=>{
 assert.throws(()=>validateRecipe({name:"",servings:1,ingredients:[{foodId:"a",amount:1}]}));
 assert.throws(()=>validateRecipe({name:"Soup",servings:0,ingredients:[{foodId:"a",amount:1}]}));
 assert.throws(()=>validateRecipe({name:"Soup",servings:1,ingredients:[]}));
 assert.doesNotThrow(()=>validateRecipe({name:"Soup",servings:2,ingredients:[{foodId:"a",amount:100}]}));
});
