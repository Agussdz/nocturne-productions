// Validate continuity across shots without changing established identities.
export function validateCast(shots){
  const cast=new Map();
  for(const shot of shots){
    const present=new Set();
    const actors=shot.actors||[];
    for(const [index,actor] of actors.entries()){
      const id=actor.castId||actor.character?.id;
      const who=shot.id+' / '+(id||index);
      const seatAnchored=!!actor.seat||!!actor.vehicle;
      if(!seatAnchored&&(!Array.isArray(actor.at)||actor.at.length!==3||!actor.at.every(Number.isFinite))){
        throw Error(who+' memerlukan posisi x, y, z');
      }
      if(actor.heightMeters!=null&&(!Number.isFinite(actor.heightMeters)||actor.heightMeters<=0)){
        throw Error(who+' memiliki tinggi tidak valid');
      }
      if(actor.studio==='human'&&(actor.heightMeters>2.25||actor.heightMeters<.48)){
        console.warn('Tinjau proporsi '+who);
      }
      const traits=['age','sex','body','face','eyes','nose','skin','hair','faceWidth','eyeSpacing'];
      const signature=traits.map(key=>actor.character?.[key]??null);
      if(id){
        if(present.has(id)&&!actor.allowDouble)throw Error('ID muncul dua kali di '+who);
        present.add(id);
        const earlier=cast.get(id);
        if(earlier&&!actor.identityChange){
          const conflicts=signature.some((v,i)=>v!=null&&earlier.signature[i]!=null&&v!==earlier.signature[i]);
          const resized=actor.heightMeters&&earlier.height&&Math.abs(actor.heightMeters-earlier.height)>.01;
          if(conflicts||resized)throw Error('Perubahan identitas atau tinggi di '+who);
        }
        cast.set(id,{signature,height:actor.heightMeters});
      }
      for(const other of actors.slice(0,index)){
        if(actor.allowDouble||other.allowDouble)continue;
        const sameBase=traits.every(k=>actor.character?.[k]===other.character?.[k]);
        if(sameBase&&actor.outfit===other.outfit&&actor.ghostId===other.ghostId&&actor.studio===other.studio){
          console.warn('Periksa kemiripan pemeran di '+who);
        }
        if(actor.at&&other.at&&actor.at.every((v,i)=>Math.abs(v-other.at[i])<.01)){
          throw Error('Pijakan dua pemeran bertumpuk di '+who);
        }
        if(actor.seat&&other.seat&&actor.seat===other.seat){
          throw Error('Dua pemeran di kursi sama pada '+who);
        }
      }
    }
  }
}
