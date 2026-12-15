import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {foodConsolidationBlockReason} from "../src/food-consolidation.js";

const base=(overrides={})=>({id:"food-a",name:"Chicken",unit:"g",customUnit:"",packageInfo:null,beverageInfo:null,...overrides});

test("food consolidation permits compatible food records",()=>{
 assert.equal(foodConsolidationBlockReason(base(),base({id:"food-b",name:"Chicken breast"})),"");
});

test("food consolidation rejects missing, identical and generated food records",()=>{
 assert.equal(foodConsolidationBlockReason(null,base()),"foodConsolidationChoose");
 assert.equal(foodConsolidationBlockReason(base(),base()),"foodConsolidationChoose");
 assert.equal(foodConsolidationBlockReason(base({sourceType:"recipe"}),base({id:"food-b"})),"foodConsolidationGenerated");
});

test("food consolidation blocks incompatible units, package data and beverage properties",()=>{
 assert.equal(foodConsolidationBlockReason(base(),base({id:"food-b",unit:"piece"})),"foodConsolidationUnitMismatch");
 assert.equal(foodConsolidationBlockReason(base(),base({id:"food-b",packageInfo:{netWeight:400}})),"foodConsolidationPackageMismatch");
 assert.equal(foodConsolidationBlockReason(base(),base({id:"food-b",beverageInfo:{volumeMlPerFoodUnit:1,alcoholABV:5}})),"foodConsolidationBeverageMismatch");
});

test("consolidation uses one atomic transaction and redirects all live references",async()=>{
 const source=await readFile(new URL("../src/food-consolidation.js",import.meta.url),"utf8");
 assert.match(source,/db\.transaction\(\["foods","entries","inventory","recipes"\],"readwrite"\)/);
 assert.match(source,/stores\.entries\.put\(entry\)/);
 assert.match(source,/stores\.inventory\.put\(item\)/);
 assert.match(source,/stores\.recipes\.put\(recipe\)/);
 assert.match(source,/stores\.foods\.delete\(sourceId\)/);
 assert.match(source,/snapshot\.profileId=profileMap\.get\(snapshot\.profileId\)/);
 assert.match(source,/tx\.oncomplete=\(\)=>\{if\(!failed\)resolve\(result\);\}/);
});
