import {scalePreparationNutrients} from "./preparations.js";
import {calculateBeverageContribution,calculateCombinationBeverage} from "./consumption.js";
const KEYS=["protein","fat","carbs","fiber","energy"];
export function calculateRecipeNutrients(recipe,foods){
 const totals={};let estimatedEnergy=false;
 for(const key of KEYS){
  let sum=0;
  for(const ingredient of recipe.ingredients){
   let scaled;
   if(ingredient.componentType==="direct-beverage")scaled={protein:0,fat:0,carbs:0,fiber:0,energy:0};
   else{const food=foods.find(item=>item.id===ingredient.foodId);if(!food){sum=null;break;}scaled=scalePreparationNutrients(food,ingredient.amount,ingredient.unit??food.unit,ingredient.preparationId??null).nutrients;}
   const value=scaled[key];
   if(key==="energy"&&scaled.energyEstimated)estimatedEnergy=true;
   if(value===null||value===undefined||!Number.isFinite(value)){sum=null;break;}
   sum+=value;
  }
  totals[key]=sum===null?null:sum/recipe.servings;
 }
 if(totals.energy!==null&&estimatedEnergy)totals.energyEstimated=true;
 return totals;
}

/** Calculate a Combination's explicit finished beverage volume and ingredient-derived ethanol. */
export function calculateRecipeBeverage(recipe,foods){
 const alcoholIngredients=[];
 for(const ingredient of recipe.ingredients){
  if(ingredient.componentType==="direct-beverage")continue;
  const food=foods.find(item=>item.id===ingredient.foodId);
  if(!food)throw new Error("A Combination ingredient no longer exists.");
  if(!food.beverageInfo||!(food.beverageInfo.alcoholABV>0))continue;
  const scaled=scalePreparationNutrients(food,ingredient.amount,ingredient.unit??food.unit,ingredient.preparationId??null);
  alcoholIngredients.push(calculateBeverageContribution(scaled.quantity/recipe.servings,food.beverageInfo));
 }
 return calculateCombinationBeverage(recipe.beverageVolumeMlPerServing??null,alcoholIngredients);
}
