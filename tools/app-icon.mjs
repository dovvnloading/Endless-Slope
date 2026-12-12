// GitHub renders the source once at high resolution. Keep Sharp out of the game build.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import sharp from 'sharp';

const source=await readFile('favicon.svg','utf8');
const square=source.replace('clip-path="url(#tile)"','');
const adaptive=square.replace('viewBox="0 0 512 512"','viewBox="-48 -48 608 608"');
const render=svg=>sharp(Buffer.from(svg),{density:216}).png().toBuffer();
const resize=(image,size)=>sharp(image).resize(size,size).png().toBuffer();
const rounded=await render(source);
const output='artifacts/icons/';
await mkdir(output+'assets/icons',{recursive:true});
for(const [name,size,img] of [
 ['icon-192',192,rounded],['icon-512',512,rounded],
 ['apple-touch-icon',180,await render(square)],['maskable-512',512,await render(adaptive)]
]){
 const png=await resize(img,size);
 assert.equal((await sharp(png).stats()).isOpaque,img!==rounded,name+' alpha');
 await writeFile(output+'assets/icons/'+name+'.png',png);
}

// Windows ICONDIR followed by one ICONDIRENTRY per embedded RGBA PNG.
const sizes=[16,24,32,48,64,128,256];
const header=Buffer.alloc(6+16*sizes.length);
header.writeUInt16LE(1,2);
header.writeUInt16LE(sizes.length,4);
const frames=[];
let offset=header.length;
for(const [i,size] of sizes.entries()){
 const frame=await resize(rounded,size),p=6+i*16;
 header[p]=header[p+1]=size===256?0:size;
 header.writeUInt16LE(1,p+4);
 header.writeUInt16LE(32,p+6);
 header.writeUInt32LE(frame.length,p+8);
 header.writeUInt32LE(offset,p+12);
 offset+=frame.length;
 frames.push(frame);
}
await writeFile(output+'favicon.ico',Buffer.concat([header,...frames]));

// Review at actual tab sizes on light and dark surfaces and with a circular launcher mask.
const mask=Buffer.from('<svg width="128" height="128"><circle cx="64" cy="64" r="64"/></svg>');
const circle=await sharp(output+'assets/icons/maskable-512.png').resize(128).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
const background=async (width,height,color)=>sharp({create:{width,height,channels:3,background:color}}).png().toBuffer();
const layers=[{input:await background(368,88,'#f3f3f3'),left:312,top:0},
 {input:frames.at(-1),left:28,top:24},{input:circle,left:430,top:169}];
for(const y of [44,132])for(const [i,x] of [352,408,472,544,628].entries()){
 layers.push({input:frames[i],left:x-sizes[i]/2,top:y-sizes[i]/2});
}
await sharp(await background(680,304,'#151a2a')).composite(layers).png().toFile('artifacts/icon-preview.png');
