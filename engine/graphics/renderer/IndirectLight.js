// Shared diffuse irradiance shading. Coefficients are already convolved
// with the cosine kernel. Divide by pi for Lambertian outgoing radiance.
export function prepareIndirectLight(input){
 if(input==null)return null;
 const {coefficients,exposure}=input;
 if(!Number.isFinite(exposure)||exposure<0||!Array.isArray(coefficients)||coefficients.length!==9||!coefficients.every(c=>Array.isArray(c)&&c.length===3&&c.every(Number.isFinite)))throw new RangeError('Invalid indirect lighting');
 const scaled=coefficients.map(c=>Object.freeze(c.map(v=>v*exposure/Math.PI)));
 if(!scaled.every(c=>c.every(v=>Number.isFinite(Math.fround(v)))))throw new RangeError('Indirect light exceeds float range');
 return Object.freeze(scaled);
}
const zero=Object.freeze(Array.from({length:9},()=>Object.freeze([0,0,0])));
export const INDIRECT_LIGHT_GLSL=`
 uniform float uIndirectEnabled;
 uniform vec3 uIndirectCoefficients[9];
 vec3 indirectDiffuse(vec3 n){
  if(uIndirectEnabled<0.5)return vec3(0.0);
  n=normalize(n);
  float x=n.x,y=n.y,z=n.z;
  return max(vec3(0.0),
   uIndirectCoefficients[0]*0.28209479177387814+
   uIndirectCoefficients[1]*(0.4886025119029199*x)+
   uIndirectCoefficients[2]*(0.4886025119029199*y)+
   uIndirectCoefficients[3]*(0.4886025119029199*z)+
   uIndirectCoefficients[4]*(1.0925484305920792*x*y)+
   uIndirectCoefficients[5]*(1.0925484305920792*y*z)+
   uIndirectCoefficients[6]*(0.31539156525252005*(3.0*z*z-1.0))+
   uIndirectCoefficients[7]*(1.0925484305920792*x*z)+
   uIndirectCoefficients[8]*(0.5462742152960396*(x*x-y*y)));
 }
`;
export function indirectLocations(gl,p){return {enabled:gl.getUniformLocation(p,'uIndirectEnabled'),coefficients:gl.getUniformLocation(p,'uIndirectCoefficients[0]')};}
export function bindIndirect(gl,u,c){gl.uniform1f(u.enabled,c?1:0);gl.uniform3fv(u.coefficients,(c??zero).flat());}
export function indirectUniforms(T,c){return {uIndirectEnabled:{value:c?1:0},uIndirectCoefficients:{value:(c??zero).map(v=>new T.Vector3(...v))}};}
export function syncIndirect(u,c){u.uIndirectEnabled.value=c?1:0;(c??zero).forEach((v,i)=>u.uIndirectCoefficients.value[i].set(...v));}
// Three Lambert's indirect diffuse BRDF already divides irradiance by pi.
// Add pi times the exposed outgoing-radiance factor to its irradiance input,
// in world-space normal coordinates. Do not apply direct-light shadow masks.
export function patchLambertIndirect(shader,uniforms){
 const marker='#include <lights_fragment_end>';
 if(!shader.fragmentShader.includes(marker))throw Error('Unsupported indirect Lambert shader contract');
 Object.assign(shader.uniforms,uniforms);
 shader.fragmentShader=INDIRECT_LIGHT_GLSL+'\n'+shader.fragmentShader.replace(marker,'irradiance += 3.141592653589793 * indirectDiffuse(geometryNormal * mat3(viewMatrix));\n'+marker);
}
