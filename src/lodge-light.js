// Vertex order is part of the lightmap format. The roof and front hide in
// cutaway mode but still enclose the room for the purposes of lighting.
export const SHELL=['interior','front','roof'];
export const LAMP_SCALE=.236;
export const FIRE=[0,.81,-3.44,4.28];
export function lampData(lights){
 return new Float32Array(lights.slice(0,24).flatMap(([x,y,z,w,r])=>[x,y,z,w*r*LAMP_SCALE]));
}

// LODGE001, little-endian width, height, vertex counts, WebP size, then
// SHA-256 of the bake input, normalized UV16 pairs and a lossless RGBA map.
export function readLighting(buffer,parts){
 const header=new DataView(buffer),uv={};
 const word=i=>header.getUint32(8+4*i,true);
 const width=word(0),height=word(1);
 if(new TextDecoder().decode(new Uint8Array(buffer,0,8))!=='LODGE001'||!width||!height)
  throw Error('Unrecognized lodge lightmap');
 let at=64;
 for(const [i,name] of SHELL.entries()){
  const count=word(i+2);
  if(count*10!==parts[name].length)throw Error('Lodge lightmap is out of date for '+name);
  uv[name]=new Uint16Array(buffer,at,count*2);
  at+=count*4;
 }
 if(at+word(5)!==buffer.byteLength)throw Error('Incomplete lodge lightmap');
 return {width,height,uv,hash:new Uint8Array(buffer,32,32),image:new Uint8Array(buffer,at)};
}
