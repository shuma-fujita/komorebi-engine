// Add independent emitted radiance in linear RGB, preserving the existing
// display-space base color when emission is absent. Mask is sampled as raw data.
// Local glow uses display-space additive blending in both backends.
export const GLOW_GLSL=`
 vec4 surfaceGlow(vec4 texel,vec3 tint,float strength){
  vec3 color=mix(texel.rgb,tint,step(0.0,tint.r));
  float peak=max(color.r,max(color.g,color.b));
  color=peak>0.001?color/peak:vec3(0.0);
  return vec4(color,min(0.90,texel.a*max(0.0,strength)*1.35));
 }
`;
export const EMISSION_GLSL=`
 vec3 emissionSrgbToLinear(vec3 v){return mix(v/12.92,pow((v+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),v));}
 vec3 emissionLinearToSrgb(vec3 v){return mix(v*12.92,1.055*pow(max(v,vec3(0.0)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),v));}
 vec3 addSurfaceEmission(vec3 lit,vec3 source,vec3 tint,float strength,float coverage){
  vec3 color=mix(source,tint,step(0.0,tint.r));
  float peak=max(color.r,max(color.g,color.b));
  vec3 hue=peak>0.001?color/peak:vec3(1.0);
  float power=max(0.0,strength);
  // Overexposed luminous core, while the separate halo keeps its hue.
  vec3 core=mix(hue,vec3(1.0),smoothstep(0.5,3.0,power)*0.94);
  return lit+core*power*coverage;
 }
`;
