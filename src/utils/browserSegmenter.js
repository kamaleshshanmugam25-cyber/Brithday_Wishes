import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';

let segmenterPromise = null;

async function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
      );
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      }).catch(() =>
        ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
      );
    })();
  }
  return segmenterPromise;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Removes background directly in the browser using Google MediaPipe Selfie Segmentation
 * and tightly crops to a clean 4:5 portrait (720x900 transparent PNG).
 */
export async function removeBackgroundInBrowser(blob) {
  const bmp = await createImageBitmap(blob);
  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  wCtx.drawImage(bmp, 0, 0, w, h);

  const segmenter = await getSegmenter();
  const result = segmenter.segment(work);
  const masks = result?.confidenceMasks;
  if (!masks || masks.length === 0) {
    throw new Error('No segmentation mask returned');
  }

  // Selfie segmenter outputs a single float confidence mask [0..1] for person
  const maskData = masks[0].getAsFloat32Array();
  const imgData = wCtx.getImageData(0, 0, w, h);
  const px = imgData.data;

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  let solidCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const conf = maskData[i];
      // Crisp feathered alpha curve removing faint background haze cleanly
      const alpha = smoothstep(0.28, 0.72, conf);
      px[i * 4 + 3] = Math.round(alpha * 255);
      if (alpha > 0.5) {
        solidCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  masks.forEach((m) => m.close?.());
  wCtx.putImageData(imgData, 0, 0);

  if (solidCount < 100) {
    throw new Error('Person silhouette too small');
  }

  // Auto-crop tightly to a flattering 4:5 head-and-shoulders portrait
  const personW = Math.max(1, maxX - minX);
  const personH = Math.max(1, maxY - minY);
  const headCutoffY = minY + personH * 0.28;

  let headSumX = 0;
  let headCount = 0;
  for (let y = minY; y <= Math.min(h - 1, Math.round(headCutoffY)); y++) {
    for (let x = minX; x <= maxX; x++) {
      if (px[(y * w + x) * 4 + 3] > 140) {
        headSumX += x;
        headCount++;
      }
    }
  }
  const headCx = headCount > 0 ? headSumX / headCount : (minX + maxX) * 0.5;

  const cropH = Math.min(h, Math.max(personH * 0.68, personW * 1.15));
  const cropW = cropH * 0.8;
  const headroom = cropH * 0.08;

  let top = Math.max(0, minY - headroom);
  if (top + cropH > h) top = Math.max(0, h - cropH);
  let left = headCx - cropW * 0.5;
  left = Math.max(0, Math.min(Math.max(0, w - cropW), left));

  const out = document.createElement('canvas');
  out.width = 720;
  out.height = 900;
  const oCtx = out.getContext('2d');
  oCtx.drawImage(work, left, top, Math.min(cropW, w - left), Math.min(cropH, h - top), 0, 0, 720, 900);

  const fx = Math.max(0.25, Math.min(0.75, (headCx - left) / Math.max(1, cropW)));
  const fy = Math.max(0.22, Math.min(0.58, (minY + personH * 0.16 - top) / Math.max(1, cropH)));

  return {
    imageDataUrl: out.toDataURL('image/png'),
    cx: Number(fx.toFixed(4)),
    cy: Number(fy.toFixed(4)),
    zoom: 1.0,
    width: 720,
    height: 900,
    segmented: true,
  };
}
