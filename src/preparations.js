import {foodQuantityInBasis,scaleNutrients} from "./core.js";


const PREPARATION_PRESETS = [
  {id:"apple-whole-unpeeled",nameKey:"presetWholeUnpeeled",match:food=>/\b(apples?|pears?)\b/i.test(food.name),preparation:{peeled:false,cored:false}},
  {id:"apple-cored-unpeeled",nameKey:"presetCoredUnpeeled",match:food=>/\b(apples?|pears?)\b/i.test(food.name),preparation:{peeled:false,cored:true}},
  {id:"apple-whole-peeled",nameKey:"presetWholePeeled",match:food=>/\b(apples?|pears?)\b/i.test(food.name),preparation:{peeled:true,cored:false}},
  {id:"apple-peeled-cored",nameKey:"presetPeeledCored",match:food=>/\b(apples?|pears?)\b/i.test(food.name),preparation:{peeled:true,cored:true}},
  {id:"potato-unpeeled",nameKey:"presetUnpeeled",match:food=>/\bpotatoes?\b/i.test(food.name),preparation:{peeled:false}},
  {id:"potato-peeled",nameKey:"presetPeeled",match:food=>/\bpotatoes?\b/i.test(food.name),preparation:{peeled:true}},
  {id:"chicken-skin-bone",nameKey:"presetSkinOnBoneIn",match:food=>/\bchicken\b/i.test(food.name),preparation:{cooked:false,skinOn:true,boneIn:true}},
  {id:"chicken-skinless-bone",nameKey:"presetSkinlessBoneIn",match:food=>/\bchicken\b/i.test(food.name),preparation:{cooked:false,skinOn:false,boneIn:true}},
  {id:"chicken-skinless-boneless",nameKey:"presetSkinlessBoneless",match:food=>/\bchicken\b/i.test(food.name),preparation:{cooked:false,skinOn:false,boneIn:false}},
  {id:"chicken-cooked-boneless",nameKey:"presetCookedSkinlessBoneless",match:food=>/\bchicken\b/i.test(food.name),preparation:{cooked:true,skinOn:false,boneIn:false}},
  {id:"fish-whole",nameKey:"presetWholeFish",match:food=>/\b(fish|salmon|trout|cod|tuna|sea bass|mackerel|sardine)\b/i.test(food.name),preparation:{filleted:false,gutted:false,skinOn:true}},
  {id:"fish-gutted",nameKey:"presetGuttedFish",match:food=>/\b(fish|salmon|trout|cod|tuna|sea bass|mackerel|sardine)\b/i.test(food.name),preparation:{filleted:false,gutted:true,skinOn:true}},
  {id:"fish-fillet-skin",nameKey:"presetFilletSkinOn",match:food=>/\b(fish|salmon|trout|cod|tuna|sea bass|mackerel|sardine)\b/i.test(food.name),preparation:{filleted:true,gutted:true,skinOn:true}},
  {id:"fish-fillet-skinless",nameKey:"presetSkinlessFillet",match:food=>/\b(fish|salmon|trout|cod|tuna|sea bass|mackerel|sardine)\b/i.test(food.name),preparation:{filleted:true,gutted:true,skinOn:false}},
  {id:"egg-raw",nameKey:"presetRawEgg",match:food=>/\beggs?\b/i.test(food.name)||food.category==="eggs",preparation:{cooked:false,shellIncluded:false}},
  {id:"egg-boiled",nameKey:"presetBoiledEgg",match:food=>/\beggs?\b/i.test(food.name)||food.category==="eggs",preparation:{cooked:true,cookingMethod:"boiled",shellIncluded:false}},
  {id:"almond-skin",nameKey:"presetSkinOn",match:food=>/\balmonds?\b/i.test(food.name),preparation:{skinOn:true}},
  {id:"almond-blanched",nameKey:"presetBlanched",match:food=>/\balmonds?\b/i.test(food.name),preparation:{skinOn:false,blanched:true}},
  {id:"peas-in-pod",nameKey:"presetInPod",match:food=>/\bpeas?\b/i.test(food.name),preparation:{shelled:false}},
  {id:"peas-shelled",nameKey:"presetShelled",match:food=>/\bpeas?\b/i.test(food.name),preparation:{shelled:true}}
];

/** Return food-aware preparation templates. Presets describe state only, not nutrient values or edible yield. */
export function getPreparationPresets(food={}) {
  const candidate={name:String(food.name??""),category:String(food.category??"other")};
  const matches=PREPARATION_PRESETS.filter(preset=>preset.match(candidate));
  const unique=new Map(matches.map(preset=>[preset.id,{id:preset.id,nameKey:preset.nameKey,preparation:{...preset.preparation}}]));
  return [...unique.values()];
}

export const LEGACY_PREPARATION_ID = "legacy-default";
const NUTRIENT_KEYS = ["protein","fat","carbs","fiber","energy"];

function copyNutrients(source={}) {
  return Object.fromEntries([...NUTRIENT_KEYS,"carbConvention"].map(key=>[
    key,key==="carbConvention"?(source[key]??"eu"):(source[key]??null)
  ]));
}

/**
 * Return the preparation profiles defined for a Food. A v0.9.0 Food without
 * profiles is represented by an implicit profile; the source record is not
 * mutated and no legacy fields are discarded.
 */
export function getPreparationProfiles(food) {
  if(!food||typeof food!=="object")throw new TypeError("A food record is required.");
  if(Array.isArray(food.preparations)&&food.preparations.length){
    return food.preparations.map((profile,index)=>({
      ...profile,
      id:profile.id||`preparation-${index+1}`,
      isDefault:profile.isDefault===true,
      reference:{...profile.reference},
      nutrients:copyNutrients(profile.nutrients),
      portions:Array.isArray(profile.portions)?profile.portions.map(portion=>({...portion})):[],
      yieldConversion:profile.yieldConversion?{...profile.yieldConversion}:null
    }));
  }
  return [{
    id:LEGACY_PREPARATION_ID,
    name:"As entered",
    isDefault:true,
    isLegacy:true,
    preparation:{},
    reference:{quantity:food.baseQuantity??100,unit:food.unit??"g",weightBasis:food.unit==="ml"?"volume":"edible"},
    nutrients:copyNutrients(food),
    portions:[],
    yieldConversion:null,
    legacyPackageInfo:food.packageInfo??null
  }];
}

export function getPreparationProfile(food,profileId=null) {
  const profiles=getPreparationProfiles(food);
  if(profileId){
    const found=profiles.find(profile=>profile.id===profileId);
    if(!found)throw new Error("The selected preparation profile no longer exists.");
    return found;
  }
  return profiles.find(profile=>profile.isDefault)||profiles[0];
}

function positive(value) {
  return Number.isFinite(value)&&value>0;
}

export function validatePreparationProfile(profile) {
  if(!profile||typeof profile!=="object")throw new Error("A preparation profile is required.");
  if(typeof profile.id!=="string"||!profile.id.trim())throw new Error("Preparation profile ID is required.");
  if(typeof profile.name!=="string"||!profile.name.trim())throw new Error("Preparation profile name is required.");
  if(!profile.reference||!positive(profile.reference.quantity)||typeof profile.reference.unit!=="string"||!profile.reference.unit.trim())throw new Error("Preparation profile needs a positive nutritional reference quantity and unit.");
  if(!["edible","volume","portion"].includes(profile.reference.weightBasis??"edible"))throw new Error("Invalid nutritional weight basis.");
  const nutrients=profile.nutrients??{};
  if(!["eu","us"].includes(nutrients.carbConvention??"eu"))throw new Error("Select a valid carbohydrate label convention.");
  for(const key of NUTRIENT_KEYS)if(nutrients[key]!=null&&(!Number.isFinite(nutrients[key])||nutrients[key]<0))throw new Error("Nutrient values must be non-negative numbers or blank.");
  if((nutrients.carbConvention??"eu")==="us"&&nutrients.carbs!=null&&nutrients.fiber!=null&&nutrients.fiber>nutrients.carbs)throw new Error("Fibre cannot exceed total carbohydrate on a US label.");
  const portions=profile.portions??[];
  if(!Array.isArray(portions))throw new Error("Preparation portions must be a list.");
  const units=new Set();
  for(const portion of portions){
    if(!portion||typeof portion.id!=="string"||!portion.id.trim()||typeof portion.name!=="string"||!portion.name.trim())throw new Error("Each portion needs an ID and a name.");
    if(typeof portion.unit!=="string"||!portion.unit.trim()||!positive(portion.quantity)||!positive(portion.edibleQuantity)||portion.edibleUnit!==profile.reference.unit)throw new Error("Each portion needs a positive quantity converted to the profile's reference unit.");
    if(units.has(portion.unit))throw new Error("Portion units must be unique within a preparation profile.");
    units.add(portion.unit);
  }
  const yieldConversion=profile.yieldConversion;
  if(yieldConversion){
    if(yieldConversion.inputBasis!=="gross"||yieldConversion.outputBasis!=="edible"||!positive(yieldConversion.factor)||yieldConversion.factor>1)throw new Error("Gross-to-edible yield must be a factor greater than zero and no more than one.");
    if(yieldConversion.inputUnit!==profile.reference.unit||yieldConversion.outputUnit!==profile.reference.unit)throw new Error("Gross-to-edible yield units must match the nutritional reference unit.");
    if(typeof yieldConversion.method!=="string"||!yieldConversion.method.trim())throw new Error("Describe the source or method of the estimated yield.");
  }
  return profile;
}

/**
 * Convert a diary quantity to the profile's nutritional reference unit.
 * Gross weight is accepted only when the caller explicitly selects gross
 * basis and the profile has a configured gross-to-edible yield.
 */
export function preparationQuantityInBasis(profile,amount,unit=profile.reference.unit,{quantityBasis="edible"}={}) {
  validatePreparationProfile(profile);
  if(!positive(amount))throw new Error("Quantity must be greater than zero.");
  if(quantityBasis==="gross"){
    const yieldConversion=profile.yieldConversion;
    if(!yieldConversion||unit!==yieldConversion.inputUnit)throw new Error("No gross-to-edible conversion is configured for this preparation.");
    return {quantity:amount*yieldConversion.factor,unit:yieldConversion.outputUnit,estimated:true,conversion:{...yieldConversion}};
  }
  if(quantityBasis!=="edible")throw new Error("Select a valid quantity basis.");
  if(unit===profile.reference.unit)return {quantity:amount,unit,estimated:false,conversion:null};
  const portion=(profile.portions??[]).find(item=>item.unit===unit);
  if(portion)return {quantity:amount/portion.quantity*portion.edibleQuantity,unit:portion.edibleUnit,estimated:false,conversion:{portionId:portion.id,portionName:portion.name}};
  throw new Error("This quantity unit is not available for the selected preparation profile.");
}

export function scalePreparationNutrients(food,amount,unit=food.unit,profileId=null,options={}) {
  const profile=getPreparationProfile(food,profileId);
  if(profile.isLegacy){
    let converted;
    try{converted=preparationQuantityInBasis(profile,amount,unit,options);}
    catch(error){
      if(options.quantityBasis==="gross")throw error;
      const canonical=foodQuantityInBasis(food,amount,unit);
      converted={quantity:canonical,unit:food.unit,estimated:false,conversion:null};
    }
    return {nutrients:scaleNutrients(food,converted.quantity),quantity:converted.quantity,unit:converted.unit,estimated:converted.estimated,conversion:converted.conversion,profile};
  }
  let converted;
  try{converted=preparationQuantityInBasis(profile,amount,unit,options);}
  catch(error){
    if(options.quantityBasis==="gross"||unit===profile.reference.unit||profile.reference.unit!==food.unit||!food.packageInfo)throw error;
    const canonical=foodQuantityInBasis(food,amount,unit);
    converted={quantity:canonical,unit:profile.reference.unit,estimated:false,conversion:{packageUnit:unit}};
  }
  const nutrientFood={...profile.nutrients,baseQuantity:profile.reference.quantity};
  return {
    nutrients:scaleNutrients(nutrientFood,converted.quantity),
    quantity:converted.quantity,
    unit:converted.unit,
    estimated:converted.estimated,
    conversion:converted.conversion,
    profile
  };
}


export function validatePreparationProfiles(food) {
  const profiles=getPreparationProfiles(food);
  if(!profiles.length)throw new Error("A food must have at least one preparation profile.");
  const ids=new Set();
  let defaults=0;
  for(const profile of profiles){
    validatePreparationProfile(profile);
    if(ids.has(profile.id))throw new Error("Preparation profile IDs must be unique within a food.");
    ids.add(profile.id);
    if(profile.isDefault)defaults++;
  }
  if(defaults!==1)throw new Error("Exactly one preparation profile must be the default.");
  const defaultProfile=profiles.find(profile=>profile.isDefault);
  if(defaultProfile.isLegacy&&(defaultProfile.reference.quantity!==food.baseQuantity||defaultProfile.reference.unit!==food.unit))throw new Error("The legacy default preparation must match the Food reference quantity and unit.");
  return profiles;
}

/** Snapshot the profile and the exact quantity conversion used for a consumption. */
export function snapshotPreparationConsumption(food,amount,unit=food.unit,profileId=null,options={}) {
  const result=scalePreparationNutrients(food,amount,unit,profileId,options);
  const profileSnapshot=snapshotPreparation(food,result.profile.id);
  return structuredClone({
    ...profileSnapshot,
    profileNutrients:profileSnapshot.nutrients,
    calculationVersion:1,
    enteredQuantity:amount,
    enteredUnit:unit,
    quantityBasis:options.quantityBasis??"edible",
    resolvedQuantity:result.quantity,
    resolvedUnit:result.unit,
    estimated:result.estimated,
    conversion:result.conversion??null,
    nutrients:result.nutrients
  });
}

/** Build an immutable, JSON-safe snapshot of the selected profile and conversion. */
export function snapshotPreparation(food,profileId=null) {
  const profile=getPreparationProfile(food,profileId);
  return structuredClone({
    foodId:food.id??null,
    foodName:food.name??"",
    profileId:profile.id,
    profileName:profile.name,
    isLegacy:profile.isLegacy===true,
    preparation:profile.preparation??{},
    reference:profile.reference,
    nutrients:profile.nutrients,
    portions:profile.portions??[],
    yieldConversion:profile.yieldConversion??null
  });
}
