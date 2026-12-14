// Never infer sample N from the seed of sample 0. Old output filenames
// include the per-image value the server extracted from PNG metadata.
function validSeed(value) {
  if (typeof value === 'string' && /^\d{1,10}$/.test(value)) value = Number(value);
  return Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value : null;
}

function fileSeed(name) {
  const match = /-seed(\d+)-[a-f0-9]{8}-\d+(?:-\d+)?\.(?:png|jpe?g|webp|gif)$/i.exec(name || '');
  return validSeed(match?.[1]);
}

export function imageSeed(image, index, requestSeed) {
  return validSeed(image?.seed) ?? fileSeed(image?.outputName) ?? fileSeed(image?.savedName)
    ?? (index === 0 ? validSeed(requestSeed) : null);
}
