// One WebGL lighting formula and uniform binding for solid and textured meshes.
export const LIGHTING_GLSL=`
 uniform vec3 uAmbientLight,uDirectionalLight,uLightDirection,uReflectedLight,uReflectedDirection;
 vec3 illumination(vec3 normal,vec2 visibility){
  vec3 n=normalize(normal);
  return uAmbientLight+
    uDirectionalLight*max(dot(n,uLightDirection),0.0)*visibility.x+
    uReflectedLight*max(dot(n,uReflectedDirection),0.0)*visibility.y;
 }
 vec3 illumination(vec3 normal){return illumination(normal,vec2(1.0));}`;
export function lightingLocations(gl,program){
 return {ambientLight:gl.getUniformLocation(program,"uAmbientLight"),
 directionalLight:gl.getUniformLocation(program,"uDirectionalLight"),
 lightDirection:gl.getUniformLocation(program,"uLightDirection"),
 reflectedLight:gl.getUniformLocation(program,"uReflectedLight"),reflectedDirection:gl.getUniformLocation(program,"uReflectedDirection")};
}
export function linearLightRgb(light){
 if(light.linearRgb)return light.linearRgb.map(v=>v*light.intensity);
 const n=parseInt(light.color.slice(1),16),k=light.intensity/255;
 return [(n>>16&255)*k,(n>>8&255)*k,(n&255)*k];
}
export function bindLighting(gl,locations,lighting){
 gl.uniform3fv(locations.ambientLight,linearLightRgb(lighting.ambient));
 gl.uniform3fv(locations.directionalLight,linearLightRgb(lighting.directional));
 gl.uniform3fv(locations.lightDirection,lighting.directional.direction);
 gl.uniform3fv(locations.reflectedLight,lighting.reflected?linearLightRgb(lighting.reflected):[0,0,0]);
 gl.uniform3fv(locations.reflectedDirection,lighting.reflected?.direction??[0,1,0]);
}
// Each scene owns native lights, but their construction and synchronization
// are identical. The immutable renderer settings are the sole authority.
export function createSceneLights(THREE,scene){
 const ambient=new THREE.AmbientLight(),directional=new THREE.DirectionalLight();
 const reflected=new THREE.DirectionalLight(0xffffff,0);
 scene.add(ambient);scene.add(directional);scene.add(reflected);
 return {ambient,directional,reflected,settings:null};
}
function syncColor(target,light){
 if(light.linearRgb)target.setRGB(...light.linearRgb);
 else target.set(light.color);
}
export function syncSceneLights(lights,settings){
 if(!lights||lights.settings===settings)return;
 const {ambient,directional}=settings;
 syncColor(lights.ambient.color,ambient);
 lights.ambient.intensity=ambient.intensity*Math.PI;
 syncColor(lights.directional.color,directional);
 lights.directional.intensity=directional.intensity*Math.PI;
 lights.directional.position.set(...directional.direction);
 if(lights.reflected){
  syncColor(lights.reflected.color,settings.reflected??{color:'#ffffff'});
  lights.reflected.intensity=(settings.reflected?.intensity??0)*Math.PI;
  lights.reflected.position.set(...(settings.reflected?.direction??[0,1,0]));
 }
 lights.settings=settings;
}
export function litMaterial(THREE,options){
 return new THREE.MeshLambertMaterial(options);
}
