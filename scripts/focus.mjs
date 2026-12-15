// Depth-only pass with alpha cutouts for the original Nocturne paper actors.
export function installFocus(spec){
  const {T,renderer,scene,cam}=window.production;
  const canvas=renderer.domElement;
  const copy=document.createElement('canvas');
  copy.width=canvas.width;
  copy.height=canvas.height;
  const ctx=copy.getContext('2d');
  const color=new T.CanvasTexture(copy);
  color.generateMipmaps=false;
  color.minFilter=T.LinearFilter;
  const target=new T.WebGLRenderTarget(copy.width,copy.height);
  target.depthTexture=new T.DepthTexture(copy.width,copy.height,T.UnsignedIntType);
  const cache=new Map();
  const quadScene=new T.Scene();
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,2);
  const uniforms={
    picture:{value:color}, depths:{value:target.depthTexture},
    pixel:{value:new T.Vector2(1/copy.width,1/copy.height)},
    clip:{value:new T.Vector2()}, focus:{value:1}, radius:{value:0}
  };
  const shader=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 point; void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 point;
      uniform sampler2D picture,depths;
      uniform vec2 pixel,clip;
      uniform float focus,radius;
      float distanceAt(vec2 p){
        float z=texture2D(depths,p).x;
        return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
      }
      void main(){
        float z=distanceAt(point);
        float blur=radius*min(1.,abs(1.-focus/max(.01,z)));
        vec3 sum=texture2D(picture,point).rgb;
        float weight=1.;
        if(blur>.35){
          for(int i=1;i<=32;i++){
            float a=float(i)*2.399963;
            vec2 q=point+pixel*blur*sqrt(float(i)/32.)*vec2(cos(a),sin(a));
            float w=smoothstep(.75,1.,distanceAt(q)/z);
            sum+=texture2D(picture,q).rgb*w;
            weight+=w;
          }
        }
        gl_FragColor=vec4(sum/weight,1.);
      }`
  });
  quadScene.add(new T.Mesh(new T.PlaneGeometry(2,2),shader));
  window.focusFrame=(source,state)=>{
    if(!state || state.strength<=0)return source;
    if(copy.width!==source.width||copy.height!==source.height){
      copy.width=source.width;copy.height=source.height;
      target.setSize(copy.width,copy.height);
      uniforms.pixel.value.set(1/copy.width,1/copy.height);
    }
    ctx.drawImage(source,0,0);
    color.needsUpdate=true;
    const saved=[];
    const originalTarget=renderer.getRenderTarget();
    const shadows=renderer.shadowMap.autoUpdate;
    try{
      scene.traverseVisible(node=>{
        if(!node.material)return;
        const mat=node.material;
        saved.push([node,mat]);
        if(mat.colorWrite===false || !node.isMesh || (mat.transparent && !mat.alphaTest && !node.customDepthMaterial)){
          node.visible=false;
          return;
        }
        if(!cache.has(mat))cache.set(mat,new T.MeshDepthMaterial({
          side:T.DoubleSide,map:mat.map||null,alphaTest:mat.transparent?.4:mat.alphaTest||0
        }));
        node.material=node.customDepthMaterial||cache.get(mat);
      });
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,cam);
    }finally{
      renderer.setRenderTarget(originalTarget);
      renderer.shadowMap.autoUpdate=shadows;
      for(const [node,material] of saved){node.visible=true;node.material=material}
    }
    const u=state.direction==='backToFront'?1-state.pull:state.pull;
    const near=spec.nearMeters??2,far=spec.farMeters??7;
    uniforms.focus.value=1/((1-u)/near+u/far);
    uniforms.radius.value=Math.min(24,Math.max(0,state.strength*18))*copy.height/1080;
    uniforms.clip.value.set(cam.near,cam.far);
    renderer.render(quadScene,lens);
    return canvas;
  };
}
