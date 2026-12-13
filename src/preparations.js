import {foodQuantityInBasis,scaleNutrients} from "./core.js";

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
  {id:"almond-skin",nameKey:"presetSkinOn",aliases:["almond","almonds","almendra","almendras","amande","amandes"],categories:["nuts-seeds"],preparation:{skinOn:true}},
  {id:"almond-blanched",nameKey:"presetBlanched",aliases:["almond","almonds","almendra","almendras","amande","amandes"],categories:["nuts-seeds"],preparation:{skinOn:false,blanched:true}},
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

