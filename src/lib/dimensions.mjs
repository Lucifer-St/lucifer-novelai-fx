// Ordinary dimension inputs only; imported/expert request validation stays strict.
export const OPUS_MAX_PIXELS=1048576;

export const OPUS_RATIO_PRESETS=Object.freeze([
 {label:'2:3',w:2,h:3},
 {label:'3:2',w:3,h:2},
 {label:'1:1',w:1,h:1},
 {label:'3:4',w:3,h:4},
 {label:'4:3',w:4,h:3},
 {label:'9:16',w:9,h:16},
 {label:'16:9',w:16,h:9},
 {label:'21:9',w:21,h:9},
]);

export function snapDimension(value){
 if(!['string','number'].includes(typeof value)||typeof value==='string'&&!value.trim())return null;
 const number=Number(value);if(!Number.isFinite(number))return null;
 return Math.max(64,Math.min(4096,Math.round(number/64)*64));
}

/** Find the largest 64-aligned width × height within maxPixels matching wRatio:hRatio. */
export function opusDimensionsForRatio(wRatio,hRatio,maxPixels=OPUS_MAX_PIXELS){
 const rw=Number(wRatio),rh=Number(hRatio);
 if(!Number.isFinite(rw)||!Number.isFinite(rh)||rw<=0||rh<=0)return {width:1024,height:1024};
 const target=Math.log(rw/rh);
 let best=null;
 const maxSteps=Math.min(64,Math.floor(4096/64));
 for(let wi=4;wi<=maxSteps;wi++){
  const width=wi*64;
  const maxH=Math.min(4096,Math.floor(maxPixels/width/64)*64);
  if(maxH<256)continue;
  const idealH=Math.round((width*rh/rw)/64)*64;
  const candidates=[idealH,idealH-64,idealH+64,maxH];
  for(const height of candidates){
   if(height<256||height>maxH||width*height>maxPixels)continue;
   const diff=Math.abs(Math.log(width/height)-target);
   const area=width*height;
   // Favor tight ratio fidelity first, then largest pixel area under 1MP.
   const score=diff*4+(1-area/maxPixels)*0.35;
   if(!best||score<best.score||(Math.abs(score-best.score)<1e-9&&area>best.area)){
    best={width,height,area,score};
   }
  }
 }
 return best?{width:best.width,height:best.height}:{width:1024,height:1024};
}
