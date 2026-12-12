import {scalePreparationNutrients} from "./preparations.js";
const KEYS=["protein","fat","carbs","fiber","energy"];
export function calculateRecipeNutrients(recipe,foods){
 const totals={};
 for(const key of KEYS){
  let sum=0;
  for(const ingredient of recipe.ingredients){
   const food=foods.find(item=>item.id===ingredient.foodId);
   if(!food){sum=null;break;}
   let scaled;
   try{
    scaled=scalePreparationNutrients(food,ingredient.amount,ingredient.unit??food.unit,ingredient.preparationId??null).nutrients;
   }catch{
    sum=null;break;
   }
   const value=scaled[key];
   if(value===null||value===undefined||!Number.isFinite(value)){sum=null;break;}
   sum+=value;
  }
  totals[key]=sum===null?null:sum/recipe.servings;
 }
 return totals;
}
