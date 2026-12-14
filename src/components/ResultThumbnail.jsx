import {useState} from 'react';

// History and the generated library share the exact same local result URLs.
// Legacy entries without a canonical result name keep their original source.
const RESULT=/^\/api\/results\/(\d+-[a-f0-9]{8}-\d+\.(png|jpg|webp|gif))$/;

export default function ResultThumbnail({src,alt}){
 const match=RESULT.exec(src);
 const preview=match?'/api/thumbnails/'+match[1]:src;
 const [broken,setBroken]=useState(null);
 if(!src||broken===src)return <span>原件不可用</span>;

 function fallback(event){
  const img=event.currentTarget;
  if(preview!==src&&img.getAttribute('src')===preview)img.src=src;
  else setBroken(src);
 }
 function dragOriginal(event){
  const url=new URL(src,window.location.href).href;
  const mime='image/'+(match[2]==='jpg'?'jpeg':match[2]);
  event.dataTransfer.setData('text/uri-list',url);
  event.dataTransfer.setData('text/plain',url);
  event.dataTransfer.setData('text/html','<img src="'+url+'">');
  event.dataTransfer.setData('DownloadURL',mime+':'+match[1]+':'+url);
 }
 return <img key={src} src={preview} alt={alt} loading="lazy" decoding="async" onError={fallback} onDragStart={match?dragOriginal:undefined}/>;
}
