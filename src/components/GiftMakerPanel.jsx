import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Circle,
  Heart,
  ImagePlus,
  Infinity as InfinityIcon,
  Share2,
  Sparkles,
  Star,
} from 'lucide-react';

import { removeBackgroundInBrowser } from '../utils/browserSegmenter';
import { createWishShareUrl } from '../utils/shareLink';

const TAU = Math.PI * 2;

const SHAPE_OPTIONS = [
  { id: 'heart', label: 'Heart', Icon: Heart },
  { id: 'star', label: 'Star', Icon: Star },
  { id: 'circle', label: 'Wreath', Icon: Circle },
  { id: 'butterfly', label: 'Butterfly', Icon: Sparkles },
  { id: 'infinity', label: 'Infinity', Icon: InfinityIcon },
];

function getCropFromPhoto(photo, cx, cy, zoom) {
  const w = photo.width;
  const h = photo.height;
  const sw = Math.min(w, h * 0.8) / zoom;
  const sh = sw / 0.8;
  return [
    Math.max(0, Math.min(w - sw, cx * w - sw / 2)),
    Math.max(0, Math.min(h - sh, cy * h - sh / 2)),
    sw,
    sh,
  ];
}

function getFacePoint(photo, crop, cx, cy) {
  const [sx, sy, sw, sh] = crop;
  return [(cx * photo.width - sx) / sw, (cy * photo.height - sy) / sh];
}

async function processWithAI(fileOrBlob, timeoutMs = 8000) {
  const form = new FormData();
  form.append('file', fileOrBlob, 'portrait.jpg');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/process-portrait', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error('AI server error');
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

export function GiftMakerPanel({
  visible,
  onStart,
  initialName = '',
  initialMessage = 'every flower led me to you',
}) {
  const previewRef = useRef(null);
  const fileInputRef = useRef(null);

  const [photo, setPhoto] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [cx, setCx] = useState(0.5);
  const [cy, setCy] = useState(0.35);
  const [zoom, setZoom] = useState(1);
  // Editable oval center (in preview-normalized 0..1 coords) and radii (px on 256x320 canvas)
  const [ovalX, setOvalX] = useState(0.5);
  const [ovalY, setOvalY] = useState(0.32);
  const [ovalRx, setOvalRx] = useState(58);
  const [ovalRy, setOvalRy] = useState(74);
  const [aiDefaults, setAiDefaults] = useState({ cx: 0.5, cy: 0.35, ovalX: 0.5, ovalY: 0.32 });
  const dragModeRef = useRef(null); // 'move' | 'rx-left' | 'rx-right' | 'ry-top' | 'ry-bottom'
  const restoredRef = useRef(false);

  const [name, setName] = useState(initialName);
  const [message, setMessage] = useState(initialMessage);
  const [shape, setShape] = useState('heart');
  const [error, setError] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [isAiReady, setIsAiReady] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [shareNote, setShareNote] = useState('');

  // Restore state from THIS tab's sessionStorage only (keeps data on refresh,
  // stays 100% private and empty when opened in a new tab or by another user)
  useEffect(() => {
    let cancelled = false;
    async function restore() {
      let saved = null;
      try {
        // Clear any legacy shared localStorage entry for privacy
        localStorage.removeItem('garden_gift_state');
        const raw = sessionStorage.getItem('garden_gift_state');
        if (raw) saved = JSON.parse(raw);
      } catch {
        // ignore invalid storage
      }
      if (cancelled || !saved) {
        restoredRef.current = true;
        return;
      }
      if (saved.name !== undefined) setName(saved.name);
      if (saved.message !== undefined) setMessage(saved.message);
      if (saved.shape) setShape(saved.shape);
      if (saved.cx !== undefined) setCx(saved.cx);
      if (saved.cy !== undefined) setCy(saved.cy);
      if (saved.zoom !== undefined) setZoom(saved.zoom);
      if (saved.ovalX !== undefined) setOvalX(saved.ovalX);
      if (saved.ovalY !== undefined) setOvalY(saved.ovalY);
      if (saved.ovalRx !== undefined) setOvalRx(saved.ovalRx);
      if (saved.ovalRy !== undefined) setOvalRy(saved.ovalRy);
      if (saved.isAiReady !== undefined) setIsAiReady(saved.isAiReady);
      if (saved.aiStatus) setAiStatus(saved.aiStatus);
      setAiDefaults({
        cx: saved.cx ?? 0.5,
        cy: saved.cy ?? 0.35,
        ovalX: saved.ovalX ?? 0.5,
        ovalY: saved.ovalY ?? 0.32,
      });

      if (saved.imageDataUrl) {
        try {
          const img = new Image();
          img.src = saved.imageDataUrl;
          await img.decode();
          if (!cancelled) {
            setPhoto(img);
            setPhotoDataUrl(saved.imageDataUrl);
          }
        } catch {
          // ignore unreadable image
        }
      }
      restoredRef.current = true;
    }
    restore();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save gift state to Python API & localStorage whenever user edits anything
  useEffect(() => {
    if (!restoredRef.current) return;
    const payload = {
      imageDataUrl: photoDataUrl || null,
      name,
      message,
      shape,
      cx,
      cy,
      zoom,
      ovalX,
      ovalY,
      ovalRx,
      ovalRy,
      isAiReady,
      aiStatus,
    };
    const timer = window.setTimeout(() => {
      try {
        sessionStorage.setItem('garden_gift_state', JSON.stringify(payload));
      } catch {
        // ignore quota limits
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [photoDataUrl, name, message, shape, cx, cy, zoom, ovalX, ovalY, ovalRx, ovalRy, isAiReady, aiStatus]);

  useEffect(() => {
    if (!photo || !previewRef.current) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    const crop = getCropFromPhoto(photo, cx, cy, zoom);

    ctx.clearRect(0, 0, 256, 320);
    ctx.drawImage(photo, ...crop, 0, 0, 256, 320);

    const ex = ovalX * 256;
    const ey = ovalY * 320;

    // Subtle dark vignette outside oval so user can see exact focus zone
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 256, 320);
    ctx.ellipse(ex, ey, ovalRx, ovalRy, 0, 0, TAU, true);
    ctx.fillStyle = 'rgba(6, 9, 24, 0.28)';
    ctx.fill('evenodd');
    ctx.restore();

    // Dashed oval border
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 190, 150, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(ex, ey, ovalRx, ovalRy, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // 4 interactive resize handles (Top, Bottom, Left, Right)
    const handles = [
      [ex, ey - ovalRy],
      [ex, ey + ovalRy],
      [ex - ovalRx, ey],
      [ex + ovalRx, ey],
    ];
    handles.forEach(([hx, hy]) => {
      ctx.beginPath();
      ctx.arc(hx, hy, 5.5, 0, TAU);
      ctx.fillStyle = '#ffb38a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0d1228';
      ctx.stroke();
    });
  }, [photo, cx, cy, zoom, ovalX, ovalY, ovalRx, ovalRy]);

  const loadBlobWithAI = async (blob, fallbackCy = 0.35) => {
    setError('');
    setIsProcessing(true);
    setIsAiReady(false);
    setAiStatus('Removing background & framing face…');

    const applyCutout = async (data, statusText) => {
      const img = new Image();
      img.src = data.imageDataUrl;
      await img.decode();
      const ncx = data.cx ?? 0.5;
      const ncy = data.cy ?? fallbackCy;
      const crop = getCropFromPhoto(img, ncx, ncy, data.zoom ?? 1);
      const [fx, fy] = getFacePoint(img, crop, ncx, ncy);
      setPhoto(img);
      setPhotoDataUrl(data.imageDataUrl);
      setCx(ncx);
      setCy(ncy);
      setZoom(data.zoom ?? 1);
      setOvalX(fx);
      setOvalY(fy);
      setOvalRx(58);
      setOvalRy(74);
      setAiDefaults({ cx: ncx, cy: ncy, ovalX: fx, ovalY: fy });
      setIsAiReady(Boolean(data.segmented));
      setAiStatus(statusText);
    };

    try {
      // 1. Try instant local/browser MediaPipe AI background removal (works on Vercel & offline!)
      const browserResult = await removeBackgroundInBrowser(blob);
      await applyCutout(browserResult, 'AI cutout & face framing ready');
    } catch {
      try {
        // 2. Fallback to Python rembg API if running locally
        const apiResult = await processWithAI(blob);
        await applyCutout(
          apiResult,
          apiResult.segmented ? 'AI cutout & face framing ready' : 'Photo enhanced (no cutout)'
        );
      } catch {
        try {
          const bmp = await createImageBitmap(blob);
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
          };
          reader.readAsDataURL(blob);
          setPhoto(bmp);
          setCx(0.5);
          setCy(fallbackCy);
          setZoom(1);
          setOvalX(0.5);
          setOvalY(fallbackCy);
          setOvalRx(62);
          setOvalRy(80);
          setAiDefaults({ cx: 0.5, cy: fallbackCy, ovalX: 0.5, ovalY: fallbackCy });
          setIsAiReady(false);
          setAiStatus('Local mode — manual oval framing');
        } catch {
          setError('That photo didn’t open. Try a JPG or PNG.');
          setAiStatus('');
        }
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    await loadBlobWithAI(file, 0.35);
  };

  const handleUseSample = async () => {
    try {
      const res = await fetch('/images/friend.jpg');
      const blob = await res.blob();
      await loadBlobWithAI(blob, 0.38);
    } catch {
      setError('Could not load sample photo.');
    }
  };

  const getCanvasCoords = (e) => {
    const rect = previewRef.current.getBoundingClientRect();
    return {
      px: ((e.clientX - rect.left) / rect.width) * 256,
      py: ((e.clientY - rect.top) / rect.height) * 320,
    };
  };

  const handlePreviewPointerDown = (e) => {
    if (!photo || !previewRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { px, py } = getCanvasCoords(e);
    const ex = ovalX * 256;
    const ey = ovalY * 320;
    const hitRadius = 18;

    if (Math.hypot(px - ex, py - (ey - ovalRy)) < hitRadius) {
      dragModeRef.current = 'ry-top';
    } else if (Math.hypot(px - ex, py - (ey + ovalRy)) < hitRadius) {
      dragModeRef.current = 'ry-bottom';
    } else if (Math.hypot(px - (ex - ovalRx), py - ey) < hitRadius) {
      dragModeRef.current = 'rx-left';
    } else if (Math.hypot(px - (ex + ovalRx), py - ey) < hitRadius) {
      dragModeRef.current = 'rx-right';
    } else {
      dragModeRef.current = 'move';
      setOvalX(Math.max(0.12, Math.min(0.88, px / 256)));
      setOvalY(Math.max(0.1, Math.min(0.9, py / 320)));
    }
  };

  const handlePreviewPointerMove = (e) => {
    if (!dragModeRef.current || !previewRef.current) return;
    const { px, py } = getCanvasCoords(e);
    const ex = ovalX * 256;
    const ey = ovalY * 320;
    const mode = dragModeRef.current;

    if (mode === 'move') {
      const nx = Math.max(0.12, Math.min(0.88, px / 256));
      const ny = Math.max(0.1, Math.min(0.9, py / 320));
      setOvalX(nx);
      setOvalY(ny);
    } else if (mode === 'rx-left' || mode === 'rx-right') {
      setOvalRx(Math.max(20, Math.min(200, Math.abs(px - ex))));
    } else if (mode === 'ry-top' || mode === 'ry-bottom') {
      setOvalRy(Math.max(24, Math.min(240, Math.abs(py - ey))));
    }
  };

  const handlePreviewPointerUp = () => {
    dragModeRef.current = null;
  };

  const handleResetFraming = () => {
    setCx(aiDefaults.cx);
    setCy(aiDefaults.cy);
    setZoom(1);
    setOvalX(aiDefaults.ovalX);
    setOvalY(aiDefaults.ovalY);
    setOvalRx(58);
    setOvalRy(74);
  };

  const handleStart = () => {
    if (isProcessing) return;
    if (!photo) {
      setError('Please choose a photo first (or use the sample photo).');
      return;
    }
    setError('');
    const crop = getCropFromPhoto(photo, cx, cy, zoom);
    onStart({
      photo,
      crop,
      fx: ovalX,
      fy: ovalY,
      name: name.trim() || 'Friend',
      message: message.trim(),
      shape,
    });
  };

  const handleShareLink = async () => {
    if (isSharing) return;
    if (!photo) {
      setError('Please choose a photo first.');
      return;
    }
    setError('');
    setIsSharing(true);
    try {
      const crop = getCropFromPhoto(photo, cx, cy, zoom);
      const { url, isShort } = await createWishShareUrl({
        photo,
        crop,
        fx: ovalX,
        fy: ovalY,
        name,
        message,
        shape,
      });

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
        }
        setShareNote(
          isShort
            ? `Short link copied! (${url})`
            : 'Share link copied! Send it on WhatsApp or anywhere.'
        );
        setShareCopied(true);
        window.setTimeout(() => setShareCopied(false), 4000);
      } catch {
        window.prompt('Copy this wish link:', url);
      }

      if (navigator.share) {
        navigator
          .share({
            title: `A Garden for ${name.trim() || 'You'}`,
            text: message.trim() || 'I made a magical flower garden for you',
            url,
          })
          .catch(() => {
            // user dismissed share sheet
          });
      }
    } finally {
      setIsSharing(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="maker-backdrop">
      <div className="maker-card">
        {/* Left Column: Portrait Upload & Framing */}
        <div className="maker-media-col">
          {!photo ? (
            <div
              className={`maker-dropzone ${dragActive ? 'drag-active' : ''}`}
              onClick={() => !isProcessing && fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleFile(e.dataTransfer.files?.[0]);
              }}
            >
              <div className="maker-drop-icon">
                <ImagePlus size={26} />
              </div>
              <p className="maker-drop-title">
                {isProcessing ? 'Preparing portrait…' : 'Drop a photo here'}
              </p>
              <p className="maker-drop-sub">or click to browse · clear face works best</p>
              <button
                type="button"
                className="maker-ghost-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUseSample();
                }}
                disabled={isProcessing}
              >
                Use sample photo
              </button>
            </div>
          ) : (
            <div className="maker-preview-wrap">
              <div className="maker-preview-frame">
                <canvas
                  ref={previewRef}
                  className="gift-preview-canvas"
                  width={256}
                  height={320}
                  onPointerDown={handlePreviewPointerDown}
                  onPointerMove={handlePreviewPointerMove}
                  onPointerUp={handlePreviewPointerUp}
                  onPointerCancel={handlePreviewPointerUp}
                />
              </div>

              <div className="maker-zoom-row">
                <span>Drag oval to move · Drag dots to resize</span>
                <label className="mini-slider-label">
                  <span>Zoom</span>
                  <input
                    type="range"
                    min="1"
                    max="8"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                  />
                </label>
                <label className="mini-slider-label">
                  <span>Oval size</span>
                  <input
                    type="range"
                    min="24"
                    max="200"
                    step="1"
                    value={ovalRx}
                    onChange={(e) => {
                      const rx = parseFloat(e.target.value);
                      setOvalRx(rx);
                      setOvalRy(Math.min(240, Math.round(rx * 1.25)));
                    }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="maker-ghost-btn"
                  onClick={handleResetFraming}
                >
                  Reset oval
                </button>
                <button
                  type="button"
                  className="maker-ghost-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                >
                  Change photo
                </button>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          {aiStatus && (
            <div className={`maker-status-pill ${isAiReady ? 'ready' : ''}`}>
              <span className="maker-status-dot" />
              <span>{aiStatus}</span>
            </div>
          )}
        </div>

        {/* Right Column: Name, Shape Picker, Message & Launch */}
        <div className="maker-form-col">
          <div className="maker-heading-group">
            <span className="maker-eyebrow">Interactive 3D Gift</span>
            <h1 className="maker-title">A garden for you</h1>
            <p className="maker-subtitle">
              Watch glowing flowers spell their name, butterflies rise, and petals form their portrait.
            </p>
          </div>

          <div className="maker-field">
            <label htmlFor="friend-name">Friend’s name (appears inside the garden)</label>
            <input
              id="friend-name"
              type="text"
              maxLength={14}
              placeholder="e.g. Ananya"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="maker-field">
            <label>Garden shape</label>
            <div className="shape-grid" role="radiogroup" aria-label="Garden shape">
              {SHAPE_OPTIONS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={shape === id}
                  className={`shape-chip ${shape === id ? 'active' : ''}`}
                  onClick={() => setShape(id)}
                >
                  <Icon size={15} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="maker-field">
            <label htmlFor="friend-note">Closing message</label>
            <input
              id="friend-note"
              type="text"
              maxLength={90}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          {error && <p className="gift-err">{error}</p>}

          <div className="maker-actions">
            <button
              type="button"
              className="maker-cta-btn"
              onClick={handleStart}
              disabled={isProcessing}
            >
              <Sparkles size={16} />
              <span>{isProcessing ? 'Preparing portrait…' : 'Start the garden'}</span>
            </button>

            <button
              type="button"
              className="maker-export-btn"
              onClick={handleShareLink}
              disabled={isProcessing || isSharing}
              title={shareCopied ? 'Wish link copied!' : 'Copy short shareable wish link'}
              aria-label="Share wish link"
            >
              {shareCopied ? <Check size={16} color="#98c379" /> : <Share2 size={16} />}
            </button>
          </div>

          {shareCopied && (
            <p style={{ color: '#98c379', fontSize: '12.5px', margin: 0, wordBreak: 'break-all' }}>
              {shareNote}
            </p>
          )}

          <p className="maker-footnote">
            Processed locally on your device. Click the canvas during playback for controls.
          </p>
        </div>
      </div>
    </div>
  );
}
