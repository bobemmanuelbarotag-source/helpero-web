// Files and object URLs live only as long as this page is loaded.
const images = new Map();
const previewUrls = new WeakMap();

export function withImages(files, save) {
  const refs = files.map(file => {
    const ref = crypto.randomUUID();
    images.set(ref, file);
    return ref;
  });
  try {
    return save(refs);
  } catch (error) {
    for (const ref of refs) forgetImage(ref);
    throw error;
  }
}

export function forgetImage(ref) {
  images.delete(ref);
}

export function imageMetadata(ref) {
  const file = images.get(ref);
  return file ? { type: file.type, size: file.size } : null;
}

export function previewImage(file, alt, fallback) {
  const image = document.createElement("img");
  image.alt = alt;
  const url = URL.createObjectURL(file);
  previewUrls.set(image, url);
  image.addEventListener("load", () => releasePreview(image), { once: true });
  image.addEventListener("error", () => {
    releasePreview(image);
    if (fallback) image.replaceWith(fallback());
  }, { once: true });
  image.src = url;
  return image;
}

export function imageByRef(ref, alt, fallback) {
  const file = images.get(ref);
  return file ? previewImage(file, alt, fallback) : null;
}

function releasePreview(image) {
  const url = previewUrls.get(image);
  if (url) {
    URL.revokeObjectURL(url);
    previewUrls.delete(image);
  }
}

export function releasePreviews(container) {
  for (const image of container.querySelectorAll("img")) releasePreview(image);
}
