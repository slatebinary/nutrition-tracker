import test from "node:test";
import assert from "node:assert/strict";
import { numberOrNull, estimateEnergy, checkEnergy, scaleNutrients, sumKnown } from "../src/core.js";

test("blank nutrient values remain unknown, not zero",()=>{assert.equal(numberOrNull(""),null);assert.equal(numberOrNull("0"),0);});
test("macro energy estimate uses 4/9/4 factors",()=>{assert.equal(estimateEnergy({protein:10,fat:5,carbs:20}),165);});
test("energy validation reports missing data and discrepancies",()=>{
  assert.equal(checkEnergy({protein:10,fat:null,carbs:null,energy:40}).status,"insufficient-data");
  assert.equal(estimateEnergy({protein:10,fat:null,carbs:20}),null);
  assert.equal(checkEnergy({protein:10,fat:5,carbs:20,energy:165}).status,"consistent");
  assert.equal(checkEnergy({protein:null,fat:null,carbs:null,energy:100}).status,"insufficient-data");
  assert.equal(checkEnergy({protein:10,fat:10,carbs:10,energy:300}).status,"review");
});
test("scaling preserves unknown values and scales known values",()=>{
  assert.deepEqual(scaleNutrients({protein:20,fat:null,carbs:10,energy:150},50),{protein:10,fat:null,carbs:5,energy:75});
});
test("sumKnown ignores unknown values but retains zero",()=>{assert.equal(sumKnown([{p:0},{p:null},{p:2}],"p"),2);assert.equal(sumKnown([{p:null}],"p"),null);});
