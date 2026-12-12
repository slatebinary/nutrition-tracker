import {foodQuantityInBasis} from "./core.js";
const KEYS=["protein","fat","carbs","fiber","energy"];
export function calculateRecipeNutrients(recipe,foods){
 const totals={};
 for(const key of KEYS){
  let sum=0;
  for(const ingredient of recipe.ingredients){
   const food=foods.find(item=>item.id===ingredient.foodId);
   if(!food||food[key]===null||food[key]===undefined||!Number.isFinite(food[key])){sum=null;break;}
   const basis=Number.isFinite(food.baseQuantity)&&food.baseQuantity>0?food.baseQuantity:100;
   const quantity=foodQuantityInBasis(food,ingredient.amount,ingredient.unit??food.unit);
   sum+=food[key]*(quantity/basis);
  }
  totals[key]=sum===null?null:sum/recipe.servings;
 }
 return totals;
}
