function sameJson(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null);}

export function foodConsolidationBlockReason(source,target){
 if(!source||!target)return "Select both foods.";
 if(source.id===target.id)return "Choose two different foods.";
 if(source.sourceType==="recipe"||target.sourceType==="recipe")return "Combination-generated foods cannot be consolidated.";
 if(source.unit!==target.unit||String(source.customUnit??"")!==String(target.customUnit??""))return "The foods use different measurement units. Their quantities cannot be safely combined.";
 if(!sameJson(source.packageInfo,target.packageInfo))return "The package or portion definitions differ. Consolidate only foods with matching package definitions.";
 if(!sameJson(source.beverageInfo,target.beverageInfo))return "The beverage properties differ. Consolidate only foods with matching beverage properties.";
 return "";
}

function uniqueProfileName(name,used){
 const base=String(name||"Preparation").trim()||"Preparation";
 let candidate=base,index=2;
 while(used.has(candidate.toLocaleLowerCase()))candidate=base+" ("+(index++)+")";
 used.add(candidate.toLocaleLowerCase());
 return candidate;
}

/**
 * Atomically redirects all live references from one food to another and removes
 * the source food. Historical entry names and nutrient snapshots are retained.
 */
export function consolidateFoodRecords(db,{sourceId,targetId,sourceDefaultName,sourceProfiles,targetProfiles}){
 return new Promise((resolve,reject)=>{
  let tx;
  try{tx=db.transaction(["foods","entries","inventory","recipes"],"readwrite");}
  catch(error){reject(error);return;}
  const stores=Object.fromEntries(["foods","entries","inventory","recipes"].map(name=>[name,tx.objectStore(name)]));
  const results={},names=Object.keys(stores);let remaining=names.length,failed=false;
  let failure=null,result=null;
  const abort=error=>{if(failed)return;failed=true;failure=error;try{tx.abort();}catch{}};
  for(const name of names){
   const request=stores[name].getAll();
   request.onsuccess=()=>{
    if(failed)return;
    results[name]=request.result;
    if(--remaining!==0)return;
    try{
     const source=results.foods.find(food=>food.id===sourceId),target=results.foods.find(food=>food.id===targetId);
     const reason=foodConsolidationBlockReason(source,target);
     if(reason)throw new Error(reason);
     const defaultName=String(sourceDefaultName??"").trim();
     if(!defaultName)throw new Error("Name the source food's original default preparation before consolidating.");
     if(!Array.isArray(sourceProfiles)||!sourceProfiles.length||!Array.isArray(targetProfiles)||!targetProfiles.length)throw new Error("Preparation profiles could not be read. No records were changed.");
     const merged=structuredClone(target),profiles=structuredClone(targetProfiles),used=new Set(profiles.map(profile=>String(profile.name||"").trim().toLocaleLowerCase()).filter(Boolean)),profileMap=new Map();
     for(const original of sourceProfiles){
      const profile=structuredClone(original),newId=crypto.randomUUID();
      profileMap.set(profile.id,newId);
      profile.id=newId;
      profile.name=uniqueProfileName(profile.isDefault?defaultName:profile.name||source.name,used);
      profile.isDefault=false;profile.isLegacy=false;
      profiles.push(profile);
     }
     if(!profiles.some(profile=>profile.isDefault))throw new Error("The destination food has no default preparation. No records were changed.");
     merged.preparations=profiles;
     merged.favorite=target.favorite===true||source.favorite===true;
     if(source.note?.trim()&&source.note.trim()!==target.note?.trim()){
      const retained=target.note?.trim()||"";
      merged.note=[retained,source.name+": "+source.note.trim()].filter(Boolean).join("\n\n");
     }
     merged.updatedAt=new Date().toISOString();
     const changedEntries=results.entries.filter(entry=>entry.foodId===sourceId),changedInventory=results.inventory.filter(record=>record.foodId===sourceId),changedRecipes=results.recipes.filter(recipe=>(recipe.ingredients??[]).some(item=>item.foodId===sourceId));
     for(const entry of changedEntries){
      entry.foodId=targetId;
      const snapshot=entry.sourceSnapshot?.preparationSnapshot;
      if(snapshot?.profileId&&profileMap.has(snapshot.profileId))snapshot.profileId=profileMap.get(snapshot.profileId);
      stores.entries.put(entry);
     }
     for(const item of changedInventory){
      item.foodId=targetId;
      stores.inventory.put(item);
     }
     for(const recipe of changedRecipes){
      let changed=false;
      for(const ingredient of recipe.ingredients??[]){
       if(ingredient.foodId!==sourceId)continue;
       ingredient.foodId=targetId;
       if(ingredient.preparationId&&profileMap.has(ingredient.preparationId))ingredient.preparationId=profileMap.get(ingredient.preparationId);
       changed=true;
      }
      if(changed)stores.recipes.put(recipe);
     }
     stores.foods.put(merged);
     stores.foods.delete(sourceId);
     result={sourceId,targetId,foodName:source.name,entries:changedEntries.length,inventory:changedInventory.length,recipes:changedRecipes.length,profileCount:sourceProfiles.length};
    }catch(error){abort(error);}
   };
   request.onerror=()=>abort(request.error??new Error("Could not read food records for consolidation."));
  }
  tx.oncomplete=()=>{if(!failed)resolve(result);};
  tx.onerror=()=>{if(!failed)reject(tx.error??new Error("Food consolidation failed."));};
  tx.onabort=()=>reject(failure??tx.error??new Error("Food consolidation was cancelled. No records were changed."));
 });
}
