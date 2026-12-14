import {foodQuantityInBasis,scaleNutrients,nutrientMassExceedsBasis} from "./core.js";
import {ETHANOL_DENSITY_G_PER_ML} from "./consumption.js";
function alcoholGramsPerBase(food,baseQuantity){
 const info=food.beverageInfo;
 if(!info||!Number.isFinite(info.volumeMlPerFoodUnit)||info.volumeMlPerFoodUnit<=0||!Number.isFinite(info.alcoholABV)||info.alcoholABV<=0)return 0;
 return baseQuantity*info.volumeMlPerFoodUnit*info.alcoholABV/100*ETHANOL_DENSITY_G_PER_ML;
}

const PREPARATION_PRESETS = [
  // Fruit: names are recognised in English, Spanish and French.
  {id:"apple-whole-unpeeled",nameKey:"presetWholeUnpeeled",aliases:["apple","apples","pear","pears","manzana","manzanas","pera","peras","pomme","pommes","poire","poires"],categories:["fruits"],preparation:{peeled:false,cored:false}},
  {id:"apple-cored-unpeeled",nameKey:"presetCoredUnpeeled",aliases:["apple","apples","pear","pears","manzana","manzanas","pera","peras","pomme","pommes","poire","poires"],categories:["fruits"],preparation:{peeled:false,cored:true}},
  {id:"apple-whole-peeled",nameKey:"presetWholePeeled",aliases:["apple","apples","pear","pears","manzana","manzanas","pera","peras","pomme","pommes","poire","poires"],categories:["fruits"],preparation:{peeled:true,cored:false}},
  {id:"apple-peeled-cored",nameKey:"presetPeeledCored",aliases:["apple","apples","pear","pears","manzana","manzanas","pera","peras","pomme","pommes","poire","poires"],categories:["fruits"],preparation:{peeled:true,cored:true}},
  {id:"banana-peeled",nameKey:"presetPeeled",aliases:["banana","bananas","plantain","plantains","plátano","platanos","platano","banane","bananes"],categories:["fruits"],preparation:{peeled:true}},
  {id:"orange-peeled",nameKey:"presetPeeled",aliases:["orange","oranges","naranja","naranjas","orange"],categories:["fruits"],preparation:{peeled:true}},
  {id:"orange-peeled-pith-removed",nameKey:"presetPeeledPithRemoved",aliases:["orange","oranges","naranja","naranjas","orange"],categories:["fruits"],preparation:{peeled:true,pithRemoved:true}},
  {id:"avocado-peeled-pitted",nameKey:"presetPeeledPitted",aliases:["avocado","avocados","aguacate","aguacates","avocat","avocats"],categories:["fruits"],preparation:{peeled:true,pitted:true}},
  // Vegetables.
  {id:"potato-unpeeled",nameKey:"presetUnpeeled",aliases:["potato","potatoes","patata","patatas","papa","papas","pomme de terre","pommes de terre"],categories:["vegetables"],preparation:{peeled:false}},
  {id:"potato-peeled",nameKey:"presetPeeled",aliases:["potato","potatoes","patata","patatas","papa","papas","pomme de terre","pommes de terre"],categories:["vegetables"],preparation:{peeled:true}},
  {id:"carrot-unpeeled",nameKey:"presetUnpeeled",aliases:["carrot","carrots","zanahoria","zanahorias","carotte","carottes"],categories:["vegetables"],preparation:{peeled:false}},
  {id:"carrot-peeled",nameKey:"presetPeeled",aliases:["carrot","carrots","zanahoria","zanahorias","carotte","carottes"],categories:["vegetables"],preparation:{peeled:true}},
  {id:"cucumber-unpeeled",nameKey:"presetUnpeeled",aliases:["cucumber","cucumbers","pepino","pepinos","concombre","concombres"],categories:["vegetables"],preparation:{peeled:false}},
  {id:"cucumber-peeled",nameKey:"presetPeeled",aliases:["cucumber","cucumbers","pepino","pepinos","concombre","concombres"],categories:["vegetables"],preparation:{peeled:true}},
  {id:"onion-peeled",nameKey:"presetPeeled",aliases:["onion","onions","cebolla","cebollas","oignon","oignons"],categories:["vegetables"],preparation:{peeled:true}},
  {id:"garlic-peeled",nameKey:"presetPeeled",aliases:["garlic","ajo","ajos","ail"],categories:["vegetables"],preparation:{peeled:true}},
  {id:"broccoli-trimmed",nameKey:"presetBroccoliTrimmed",aliases:["broccoli","brócoli","brocoli","brocolis"],categories:["vegetables"],preparation:{leavesRemoved:true,woodyStemRemoved:true}},
  {id:"cauliflower-trimmed",nameKey:"presetCauliflowerTrimmed",aliases:["cauliflower","coliflor","chou-fleur","choufleur"],categories:["vegetables"],preparation:{leavesRemoved:true,coreTrimmed:true}},
  // Meat and seafood.
  {id:"chicken-skin-bone",nameKey:"presetSkinOnBoneIn",aliases:["chicken","poulet","pollo"],categories:["meat"],preparation:{cooked:false,skinOn:true,boneIn:true}},
  {id:"chicken-skinless-bone",nameKey:"presetSkinlessBoneIn",aliases:["chicken","poulet","pollo"],categories:["meat"],preparation:{cooked:false,skinOn:false,boneIn:true}},
  {id:"chicken-skinless-boneless",nameKey:"presetSkinlessBoneless",aliases:["chicken","poulet","pollo"],categories:["meat"],preparation:{cooked:false,skinOn:false,boneIn:false}},
  {id:"chicken-cooked-boneless",nameKey:"presetCookedSkinlessBoneless",aliases:["chicken","poulet","pollo"],categories:["meat"],preparation:{cooked:true,skinOn:false,boneIn:false}},
  {id:"fish-whole",nameKey:"presetWholeFish",aliases:["fish","salmon","trout","cod","tuna","sea bass","mackerel","sardine","poisson","saumon","truite","cabillaud","thon","maquereau","sardine","pescado","salmón","salmon","trucha","bacalao","atún","atun","caballa"],categories:["fish-seafood"],preparation:{filleted:false,gutted:false,skinOn:true}},
  {id:"fish-gutted",nameKey:"presetGuttedFish",aliases:["fish","salmon","trout","cod","tuna","sea bass","mackerel","sardine","poisson","saumon","truite","cabillaud","thon","maquereau","sardine","pescado","salmón","salmon","trucha","bacalao","atún","atun","caballa"],categories:["fish-seafood"],preparation:{filleted:false,gutted:true,skinOn:true}},
  {id:"fish-fillet-skin",nameKey:"presetFilletSkinOn",aliases:["fish","salmon","trout","cod","tuna","sea bass","mackerel","sardine","poisson","saumon","truite","cabillaud","thon","maquereau","sardine","pescado","salmón","salmon","trucha","bacalao","atún","atun","caballa"],categories:["fish-seafood"],preparation:{filleted:true,gutted:true,skinOn:true}},
  {id:"fish-fillet-skinless",nameKey:"presetSkinlessFillet",aliases:["fish","salmon","trout","cod","tuna","sea bass","mackerel","sardine","poisson","saumon","truite","cabillaud","thon","maquereau","sardine","pescado","salmón","salmon","trucha","bacalao","atún","atun","caballa"],categories:["fish-seafood"],preparation:{filleted:true,gutted:true,skinOn:false}},
  {id:"shrimp-shell-on",nameKey:"presetShellOn",aliases:["shrimp","shrimps","prawn","prawns","gambas","camarón","camaron","camarones","crevette","crevettes"],categories:["fish-seafood"],preparation:{shellIncluded:true,veinRemoved:false}},
  {id:"shrimp-peeled-deveined",nameKey:"presetPeeledDeveined",aliases:["shrimp","shrimps","prawn","prawns","gambas","camarón","camaron","camarones","crevette","crevettes"],categories:["fish-seafood"],preparation:{shellIncluded:false,veinRemoved:true}},
  // Other familiar preparation states.
  {id:"egg-raw",nameKey:"presetRawEgg",aliases:["egg","eggs","huevo","huevos","œuf","oeuf","œufs","oeufs"],categories:["eggs"],preparation:{cooked:false,shellIncluded:false}},
  {id:"egg-boiled",nameKey:"presetBoiledEgg",aliases:["egg","eggs","huevo","huevos","œuf","oeuf","œufs","oeufs"],categories:["eggs"],preparation:{cooked:true,cookingMethod:"boiled",shellIncluded:false}},
  {id:"almond-raw-skin-on",nameKey:"presetRawSkinOn",aliases:["almond","almonds","almendra","almendras","amande","amandes","hazelnut","hazelnuts","avellana","avellanas","noisette","noisettes"],categories:["nuts-seeds"],preparation:{cookingMethod:"raw",skinOn:true}},
  {id:"almond-raw-skinless",nameKey:"presetRawSkinless",aliases:["almond","almonds","almendra","almendras","amande","amandes","hazelnut","hazelnuts","avellana","avellanas","noisette","noisettes"],categories:["nuts-seeds"],preparation:{cookingMethod:"raw",skinOn:false,blanched:true}},
  {id:"almond-dry-roasted-skin-on",nameKey:"presetDryRoastedSkinOn",aliases:["almond","almonds","almendra","almendras","amande","amandes","hazelnut","hazelnuts","avellana","avellanas","noisette","noisettes","peanut","peanuts","cacahuete","cacahuetes","arachide","arachides"],categories:["nuts-seeds"],preparation:{cookingMethod:"dry-roasted",skinOn:true}},
  {id:"almond-dry-roasted-skinless",nameKey:"presetDryRoastedSkinless",aliases:["almond","almonds","almendra","almendras","amande","amandes","hazelnut","hazelnuts","avellana","avellanas","noisette","noisettes"],categories:["nuts-seeds"],preparation:{cookingMethod:"dry-roasted",skinOn:false,blanched:true}},
  {id:"seed-raw-unhulled",nameKey:"presetRawUnhulled",aliases:["sunflower seed","sunflower seeds","pumpkin seed","pumpkin seeds","sesame","sesame seeds","semilla de girasol","semillas de girasol","semillas de calabaza","graines de tournesol","graines de courge","graines de sésame"],categories:["nuts-seeds"],preparation:{cookingMethod:"raw",hulled:false}},
  {id:"seed-raw-hulled",nameKey:"presetRawHulled",aliases:["sunflower seed","sunflower seeds","pumpkin seed","pumpkin seeds","sesame","sesame seeds","semilla de girasol","semillas de girasol","semillas de calabaza","graines de tournesol","graines de courge","graines de sésame"],categories:["nuts-seeds"],preparation:{cookingMethod:"raw",hulled:true}},
  {id:"seed-dry-roasted-hulled",nameKey:"presetDryRoastedHulled",aliases:["sunflower seed","sunflower seeds","pumpkin seed","pumpkin seeds","sesame","sesame seeds","semilla de girasol","semillas de girasol","semillas de calabaza","graines de tournesol","graines de courge","graines de sésame"],categories:["nuts-seeds"],preparation:{cookingMethod:"dry-roasted",hulled:true}},
  {id:"peas-in-pod",nameKey:"presetInPod",aliases:["pea","peas","guisante","guisantes","petit pois","petits pois"],categories:["vegetables","grains-legumes"],preparation:{shelled:false}},
  {id:"peas-shelled",nameKey:"presetShelled",aliases:["pea","peas","guisante","guisantes","petit pois","petits pois"],categories:["vegetables","grains-legumes"],preparation:{shelled:true}}
];

function normalizeFoodName(value) {
  return String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase().replace(/[’']/g," ").replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/\s+/g," ");
}
function containsFoodAlias(name,alias) {
  const normalizedAlias=normalizeFoodName(alias);
  return normalizedAlias.length>0&&(" "+name+" ").includes(" "+normalizedAlias+" ");
}

/** Return curated food-aware templates; never infer nutrient values or edible yield. */
export function getPreparationPresets(food={}) {
  const name=normalizeFoodName(food.name);
  const category=String(food.category??"other");
  if(!name)return [];
  const matches=PREPARATION_PRESETS.filter(preset=>
    preset.categories.includes(category)&&preset.aliases.some(alias=>containsFoodAlias(name,alias))
  );
  return matches.map(preset=>({id:preset.id,nameKey:preset.nameKey,preparation:{...preset.preparation}}));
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
  if(nutrientMassExceedsBasis(nutrients,profile.reference.quantity,profile.reference.unit))throw new Error("NUTRIENT_MASS_EXCEEDS_BASIS");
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
    return {nutrients:scaleNutrients(food,converted.quantity,{alcoholGramsPerBase:alcoholGramsPerBase(food,food.baseQuantity||100)}),quantity:converted.quantity,unit:converted.unit,estimated:converted.estimated,conversion:converted.conversion,profile};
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
    nutrients:scaleNutrients(nutrientFood,converted.quantity,{alcoholGramsPerBase:alcoholGramsPerBase(food,profile.reference.quantity)}),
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
