// Shadow caster policy shared by WebGL and Three.js.
// Read only the objects in this frame's draw list. Near-ground flat terrain
// and road sheets receive light/shadows but cannot self-occlude through their
// triangulation; walls, buildings and elevated planes remain shadow casters.
const verticalRanges=new WeakMap();
export function castsDirectionalShadow(item){
  if(!item?.visible || (item.opacity??1)<.999 || item.surface?.glow||item.castsShadow===false)return false;
  let range=verticalRanges.get(item.geometry);
  if(!range){
    let low=Infinity,high=-Infinity;
    const positions=item.geometry.positions;
    for(let i=1;i<positions.length;i+=3){
      low=Math.min(low,positions[i]);
      high=Math.max(high,positions[i]);
    }
    range={low,high};
    verticalRanges.set(item.geometry,range);
  }
  const worldTop=range.high+item.position[1];
  // A terrain batch can include 1 m-deep riverbanks and still be entirely
  // below ground level. Its vertical span is NOT a reliable caster signal:
  // allowing that batch to cast produces stripes on its own land/water top.
  // Low ground-level geometry receives shadows but does not cast them.
  return worldTop>=.5;
}
