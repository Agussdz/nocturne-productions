// Runs inside the isolated renderer page. All source positions are world coordinates.
export function installLighting(shot){
  const {T,scene}=window.production;
  const lamps=(shot.lights||[]).map(config=>{
    const light=new T.PointLight(config.color||'#ffdfba',0,config.range??5,2);
    light.castShadow=config.shadows===true;
    if(light.castShadow){
      light.shadow.mapSize.set(512,512);
      light.shadow.bias=-.0004;
      light.shadow.normalBias=.012;
    }
    scene.add(light);
    const keys=config.keys||[{at:0,position:config.position,intensity:config.intensity}];
    keys.forEach((key,i)=>{
      if(key.position?.length!==3||!key.position.every(Number.isFinite)||!Number.isFinite(key.at)||
        !Number.isFinite(key.intensity)||key.intensity<0||(i&&key.at<=keys[i-1].at)){
        throw Error('Periksa keyframe lampu pada '+shot.id);
      }
    });
    if(!keys.length)throw Error('Lampu tanpa keyframe');
    return t=>{
      const i=keys.findIndex(k=>k.at>=t);
      const end=i<0?keys.length-1:i;
      const a=keys[Math.max(0,end-1)],b=keys[end];
      const u=i<=0?1:(t-a.at)/(b.at-a.at);
      light.position.fromArray(a.position).lerp(new T.Vector3(...b.position),u);
      light.intensity=a.intensity+(b.intensity-a.intensity)*u;
    };
  });
  window.updateLighting=t=>lamps.forEach(update=>update(t));

  window.lightActor=(material,actor,canvas)=>{
    const control=new T.Vector4(actor.relief??.48,actor.rim??.56,actor.wrap??.32,actor.catchlight??.85);
    const head=new T.Vector4();
    const eyes=[new T.Vector4(),new T.Vector4()];
    const parameters={nStyle:{value:control},nHead:{value:head},nEyes:{value:eyes},
      nAspect:{value:canvas.width/canvas.height},nDetail:{value:0}};
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,parameters);
      const loop=T.ShaderChunk.lights_fragment_begin;
      const direct=/RE_Direct\s*\(\s*directLight\s*,[^;]*;/g;
      if(!loop.match(direct))throw Error('Versi shader cahaya tidak didukung');
      const uv=T.ShaderChunk.map_fragment.includes('vMapUv')?'vMapUv':'vUv';
      const funcs=`
        uniform vec4 nStyle, nHead, nEyes[2];
        uniform float nAspect,nDetail;
        vec2 physical(vec2 p){return vec2(p.x*nAspect,p.y);}
        float eyeShine(vec4 eye,vec2 uv,vec2 dir){
          vec2 q=physical(uv-eye.xy)/max(.00001,eye.z)-dir*.37;
          return eye.w*(1.-smoothstep(.12,.47,length(q)));
        }
        float coverage(vec2 uv){return texture2D(map,uv).a;}
      `;
      const surface=`
        vec2 loc=${uv};
        vec2 delta=physical(loc-nHead.xy);
        float radius=max(length(nHead.zw),.0001);
        vec2 right=nHead.zw/radius;
        vec2 up=vec2(-right.y,right.x);
        vec2 p=vec2(dot(delta,right),dot(delta,up))/radius;
        p.y*=.84;
        float face=1.-smoothstep(.88,1.18,length(p));
        vec2 stepPx=.008*vec2(1./nAspect,1.);
        vec2 edge=vec2(
          coverage(loc-vec2(stepPx.x,0.))-coverage(loc+vec2(stepPx.x,0.)),
          coverage(loc-vec2(0.,stepPx.y))-coverage(loc+vec2(0.,stepPx.y)));
        vec2 nose=p-vec2(0.,-.16);
        vec2 bridge=nose*vec2(5.6,3.5);
        vec2 cheek=(abs(p.x)-.44)*vec2(sign(p.x),0.)+vec2(0.,p.y+.19);
        vec2 form=p*.88+nDetail*(bridge*exp(-dot(bridge,bridge))*.95+
          cheek*exp(-dot(cheek,cheek)*12.)*.75);
        vec2 slope=(right*form.x+up*form.y)*face+edge*.64;
        normal=normalize(normal+vec3(slope*nStyle.x,0.));
        vec3 bounce=vec3(0.);
      `;
      const response=`
        {
          vec3 L=directLight.direction;
          float along=max(0.,dot(edge,L.xy));
          float rim=along*(.22+max(0.,-L.z))*nStyle.y;
          float wrap=(1.-smoothstep(.0,.65,abs(dot(normal,L))))*nStyle.z;
          float shine=eyeShine(nEyes[0],loc,L.xy)+eyeShine(nEyes[1],loc,L.xy);
          bounce+=directLight.color*(vec3(rim)+wrap*diffuseColor.rgb+
            nStyle.w*shine*smoothstep(-.12,.25,L.z));
        }`;
      shader.fragmentShader=shader.fragmentShader
        .replace('void main()',funcs+'\nvoid main()')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+surface)
        .replace('#include <lights_fragment_begin>',loop.replace(direct,call=>call+response))
        .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n totalEmissiveRadiance+=bounce/(1.+bounce);');
    };
    return features=>{
      head.fromArray(features.head);
      parameters.nDetail.value=features.front?1:0;
      eyes.forEach((eye,i)=>eye.fromArray(features.eyes[i]||[0,0,0,0]));
    };
  };
}
