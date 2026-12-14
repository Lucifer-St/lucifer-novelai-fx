export const MAX_IMAGE_BYTES = 64 * 1024 * 1024;
// Native drags can originate from an in-memory preview. Decode locally:
// the workbench CSP permits data: images but deliberately disallows fetch(data:).
export async function resultBlob(url){
  if(typeof url==='string'&&url.startsWith('data:')){
    const header=/^data:(image\/(?:png|jpeg|webp));base64,/i.exec(url);
    if(!header)throw Error('不支持的内嵌图像格式。');
    const data=url.slice(header[0].length).split('#',1)[0];
    if(data.length>Math.ceil(MAX_IMAGE_BYTES/3)*4)throw Error('内嵌图片过大。');
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),v=>v.charCodeAt(0));
    return new Blob([bytes],{type:header[1]});
  }
  const response=await fetch(url);
  if(!response.ok)throw Error('读取原图失败，请核对历史文件。');
  return response.blob();
}

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

/** Decode an image without changing its pixels or replacing the source data URL. */
export function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(
          new Error("图片尺寸无效，请选择另一张 PNG、JPEG 或 WebP 图片。"),
        );
        return;
      }
      resolve(image);
    };
    image.onerror = () =>
      reject(new Error("无法读取图片，请确认文件是有效的 PNG、JPEG 或 WebP。"));
    image.src = source;
  });
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("读取图片失败，请重新选择文件。"));
    reader.onabort = () => reject(new Error("图片读取已取消。"));
    reader.readAsDataURL(file);
  });
}

/** Return original file bytes as a data URL, plus verified raster image metadata. */
export async function readImageFile(file) {
  if (!file || typeof file.arrayBuffer !== "function")
    throw new Error("请选择图片文件。");
  if (file.size === 0) throw new Error("该文件为空，请选择另一张图片。");
  if (file.size > MAX_IMAGE_BYTES)
    throw new Error("本地读取的图片不能超过 64 MB。");

  // Check the bytes, not just the extension or a browser-provided MIME label.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every(
    (value, index) => header[index] === value,
  );
  const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const webp =
    header.length === 12 &&
    String.fromCharCode(...header.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  const type = png
    ? "image/png"
    : jpeg
      ? "image/jpeg"
      : webp
        ? "image/webp"
        : "";
  if (!SUPPORTED_IMAGE_TYPES.has(type)) {
    throw new Error(
      "仅支持 PNG、JPEG 和 WebP 图片，不支持 SVG、GIF 或其他格式。",
    );
  }

  // Correct an absent/incorrect MIME label while retaining all original file bytes.
  const dataURL = await readAsDataURL(
    file.type === type ? file : file.slice(0, file.size, type),
  );
  const decoded = await loadImage(dataURL);
  if (decoded.naturalWidth * decoded.naturalHeight > 64_000_000)
    throw new Error("图片超过 6400 万像素，请先缩小副本。");
  return {
    dataURL,
    name: file.name || "image",
    width: decoded.naturalWidth,
    height: decoded.naturalHeight,
    type,
    size: file.size,
  };
}

function drawingSurface(width, height) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("图片目标宽高必须是正整数。");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器无法创建图片画布。");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

// V5 uses 64-pixel buckets. The entries are min/max heights in units of 64 for widths 4–16.
const preciseBuckets = [
  [52,64],[43,51],[37,42],[33,36],[29,32],[26,28],[24,25],
  [22,23],[20,21],[19,19],[18,18],[17,17],[16,16],
].flatMap(([min,max],i)=>Array.from({length:max-min+1},(_,j)=>[(i+4)*64,(max-j)*64]));
const precisePortraitAndLandscape = [
  ...preciseBuckets, ...preciseBuckets.slice(0,-1).reverse().map(([w,h])=>[h,w]),
];
export function v5PreciseReferenceCrop(width,height) {
  const ratio=Math.log(width/height);
  const [targetWidth,targetHeight]=precisePortraitAndLandscape.reduce((nearest,bucket)=>
    Math.abs(Math.log(bucket[0]/bucket[1])-ratio)<Math.abs(Math.log(nearest[0]/nearest[1])-ratio)?bucket:nearest);
  const scale=Math.max(targetWidth/width,targetHeight/height);
  const resizeWidth=Math.max(Math.round(width*scale),targetWidth);
  const resizeHeight=Math.max(Math.round(height*scale),targetHeight);
  return {width:targetWidth,height:targetHeight,resizeWidth,resizeHeight,
    x:-Math.floor((resizeWidth-targetWidth)/2),y:-Math.floor((resizeHeight-targetHeight)/2)};
}

/** Prepare an API-only copy; the caller retains the original uploaded data URL. */
export async function preparePreciseReference(dataURL,{v5=false}={}) {
  const source = await loadImage(dataURL);
  if(v5){
    const crop=v5PreciseReferenceCrop(source.naturalWidth,source.naturalHeight);
    const {canvas,context}=drawingSurface(crop.width,crop.height);
    context.drawImage(source,crop.x,crop.y,crop.resizeWidth,crop.resizeHeight);
    return {dataURL:canvas.toDataURL("image/png"),width:crop.width,height:crop.height};
  }
  const ratio = source.naturalWidth / source.naturalHeight;
  const [width, height] =
    ratio < 0.9 ? [1024, 1536] : ratio > 1.1 ? [1536, 1024] : [1472, 1472];
  const { canvas, context } = drawingSurface(width, height);
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  const scale = Math.min(
    width / source.naturalWidth,
    height / source.naturalHeight,
  );
  const imageWidth = source.naturalWidth * scale;
  const imageHeight = source.naturalHeight * scale;
  context.drawImage(
    source,
    (width - imageWidth) / 2,
    (height - imageHeight) / 2,
    imageWidth,
    imageHeight,
  );
  return { dataURL: canvas.toDataURL("image/png"), width, height };
}

/** Stretch an API-only PNG copy to the same coordinate space used by MaskEditor. */
export async function resizeSource(dataURL, width, height) {
  const { canvas, context } = drawingSurface(width, height);
  const source = await loadImage(dataURL);
  context.drawImage(source, 0, 0, width, height);
  return { dataURL: canvas.toDataURL("image/png"), width, height };
}

export async function makeThumbnail(dataURL,max=320){
  const image=await loadImage(dataURL),scale=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight));
  const {canvas,context}=drawingSurface(Math.max(1,Math.round(image.naturalWidth*scale)),Math.max(1,Math.round(image.naturalHeight*scale)));
  context.drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png');
}
export async function visionImage(dataURL,max=1536){return makeThumbnail(dataURL,max);}

export async function createPreciseReference(dataURL,{name,v5=false}={}){
  const [preparedV5,preparedV45]=await Promise.all([
    preparePreciseReference(dataURL,{v5:true}),
    preparePreciseReference(dataURL,{v5:false}),
  ]);
  return {
    id:crypto.randomUUID(),name,originalImage:dataURL,
    image:v5?preparedV5.dataURL:preparedV45.dataURL,
    imageV5:preparedV5.dataURL,
    imageV45:preparedV45.dataURL,
    type:v5?'character&style':'character',strength:1,fidelity:1,sameOutfit:true,enabled:true,
  };
}

/** Lazily backfill V5/V4.5 preprocessed copies for legacy or imported precise references. */
export async function ensurePreciseReferenceVariants(ref){
  const source=ref?.originalImage||ref?.image;
  if(!source)return ref;
  const needV5=!ref.imageV5,needV45=!ref.imageV45;
  if(!needV5&&!needV45)return ref;
  const [v5Copy,v45Copy]=await Promise.all([
    needV5?preparePreciseReference(source,{v5:true}):null,
    needV45?preparePreciseReference(source,{v5:false}):null,
  ]);
  return {
    ...ref,
    ...(v5Copy?{imageV5:v5Copy.dataURL}:{}),
    ...(v45Copy?{imageV45:v45Copy.dataURL}:{}),
  };
}
