export const ETHANOL_DENSITY_G_PER_ML = 0.789;

/** A millilitre-based Food unit maps directly to one millilitre of beverage. Other units require an explicit conversion. */
export function defaultBeverageVolumePerFoodUnit(unit){return unit==="ml"?1:null;}
export const ETHANOL_ENERGY_KCAL_PER_G = 7;

function positive(value){return Number.isFinite(value)&&value>0;}
function nonNegative(value){return Number.isFinite(value)&&value>=0;}

/**
 * Calculate the beverage contribution of a Food quantity.
 * volumeMlPerFoodUnit is the beverage volume represented by one canonical
 * Food unit (for example 1 ml per ml, or 0.97 ml per gram of milk).
 */
export function calculateBeverageContribution(foodQuantity,beverageInfo){
 if(!beverageInfo)return null;
 if(!positive(foodQuantity))throw new Error("Beverage quantity must be greater than zero.");
 if(!positive(beverageInfo.volumeMlPerFoodUnit))throw new Error("Beverage volume per Food unit must be greater than zero.");
 const abv=beverageInfo.alcoholABV==null?0:beverageInfo.alcoholABV;
 if(!nonNegative(abv)||abv>100)throw new Error("Alcohol by volume must be between 0 and 100 percent.");
 const volumeMl=foodQuantity*beverageInfo.volumeMlPerFoodUnit;
 const ethanolGrams=volumeMl*(abv/100)*ETHANOL_DENSITY_G_PER_ML;
 return {
  isBeverage:true,
  volumeMl,
  nonAlcoholicVolumeMl:abv>0?0:volumeMl,
  plainWaterMl:0,
  alcoholABV:abv,
  ethanolGrams,
  alcoholEnergyKcal:ethanolGrams*ETHANOL_ENERGY_KCAL_PER_G
 };
}

/** Adapt an existing direct beverage record to the common contribution shape. */
export function fluidConsumptionContribution(record){
 if(!record||!positive(record.amountMl))throw new Error("Beverage volume must be greater than zero.");
 return {
  isBeverage:true,
  volumeMl:record.amountMl,
  nonAlcoholicVolumeMl:record.amountMl,
  plainWaterMl:record.kind==="water"?record.amountMl:0,
  alcoholABV:0,
  ethanolGrams:0,
  alcoholEnergyKcal:0
 };
}

/**
 * Calculate a Combination's beverage contribution. Final volume is deliberately
 * explicit: ingredient volumes are not assumed to equal the finished drink.
 */
export function calculateCombinationBeverage(finishedVolumeMlPerServing,ingredientContributions=[]){
 if(finishedVolumeMlPerServing!=null&&!positive(finishedVolumeMlPerServing))throw new Error("Finished beverage volume must be greater than zero.");
 const beverageIngredients=ingredientContributions.filter(item=>item?.ethanolGrams>0);
 const ethanolGrams=beverageIngredients.reduce((sum,item)=>sum+(item.ethanolGrams??0),0);
 const isBeverage=finishedVolumeMlPerServing!=null;
 const volumeMl=finishedVolumeMlPerServing??null;
 const alcoholABV=volumeMl&&ethanolGrams>0?ethanolGrams/(volumeMl*ETHANOL_DENSITY_G_PER_ML)*100:(ethanolGrams>0?null:0);
 if(alcoholABV!=null&&alcoholABV>100)throw new Error("Calculated alcohol concentration exceeds 100 percent; check the ingredient quantities and finished volume.");
 return {
  isBeverage,
  volumeMl,
  nonAlcoholicVolumeMl:!isBeverage?0:(ethanolGrams>0?0:volumeMl),
  plainWaterMl:0,
  alcoholABV,
  ethanolGrams,
  alcoholEnergyKcal:ethanolGrams*ETHANOL_ENERGY_KCAL_PER_G
 };
}

/** Aggregate beverage contributions without silently treating unknown volume as zero. */
export function summarizeBeverageContributions(contributions=[]){
 const items=contributions.filter(item=>item?.isBeverage);
 const alcoholItems=contributions.filter(item=>item&&(item.isBeverage||(item.ethanolGrams??0)>0));
 const sum=(list,key)=>list.reduce((total,item)=>total+(item[key]??0),0);
 const totalUnknown=items.some(item=>item.volumeMl==null);
 const nonAlcoholicUnknown=items.some(item=>item.nonAlcoholicVolumeMl==null);
 return {
  beverageCount:items.length,
  totalVolumeMl:totalUnknown?null:sum(items,"volumeMl"),
  nonAlcoholicVolumeMl:nonAlcoholicUnknown?null:sum(items,"nonAlcoholicVolumeMl"),
  plainWaterMl:sum(contributions,"plainWaterMl"),
  ethanolGrams:sum(alcoholItems,"ethanolGrams"),
  alcoholEnergyKcal:sum(alcoholItems,"alcoholEnergyKcal")
 };
}
