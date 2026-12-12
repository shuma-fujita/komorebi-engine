// Generic 2D swipe momentum, in caller-defined distance units and milliseconds.
export class SwipeInertia {
 constructor({threshold=300,stopSpeed=25,maxSpeed=1800,decay=7,windowMs=80,idleMs=60}={}){
  Object.assign(this,{threshold,stopSpeed,maxSpeed,decay,windowMs,idleMs});this.clear();
 }
 clear(){this.samples=[];this.vx=0;this.vy=0;this.last=null;}
 begin(x,y,t){this.clear();this.samples=[{x,y,t}];}
 move(x,y,t){
  const a=this.samples;if(!a.length||!Number.isFinite(t)||t<a.at(-1).t)return;
  if(t===a.at(-1).t){a[a.length-1]={x,y,t};return;}
  a.push({x,y,t});while(a.length>2&&a[1].t<=t-this.windowMs)a.shift();
 }
 release(t){
  const a=this.samples,b=a.at(-1);this.samples=[];
  if(a.length<2||!Number.isFinite(t)||t<b.t||t-b.t>=this.idleMs)return;
  const start=Math.max(a[0].t,t-this.windowMs);
  if(t-start<=0||start>=b.t)return;
  let i=0;while(i+1<a.length&&a[i+1].t<=start)i++;
  const p=a[i],q=a[i+1],f=q?(start-p.t)/(q.t-p.t):0;
  const x=p.x+(q?q.x-p.x:0)*f,y=p.y+(q?q.y-p.y:0)*f;
  const vx=(b.x-x)*1000/(t-start),vy=(b.y-y)*1000/(t-start),speed=Math.hypot(vx,vy);
  if(speed<=this.threshold)return;
  // Remove the activation threshold continuously, avoiding a jump at the boundary.
  const initial=Math.min(this.maxSpeed,speed-this.threshold);
  if(initial<=this.stopSpeed)return;
  this.vx=vx*initial/speed;this.vy=vy*initial/speed;this.last=t;
 }
 take(t){
  if(this.last===null||!Number.isFinite(t)||t<=this.last)return {x:0,y:0};
  const speed=Math.hypot(this.vx,this.vy);
  const dt=Math.min((t-this.last)/1000,Math.log(speed/this.stopSpeed)/this.decay);
  const factor=-Math.expm1(-this.decay*dt)/this.decay;
  const out={x:this.vx*factor,y:this.vy*factor};
  const f=Math.exp(-this.decay*dt);this.vx*=f;this.vy*=f;this.last=t;
  if(Math.hypot(this.vx,this.vy)<=this.stopSpeed*(1+1e-10))this.clear();
  return out;
 }
}
