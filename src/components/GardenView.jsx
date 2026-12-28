import { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { GiftGardenScene } from '../three/GiftGardenScene';
import { GiftMakerPanel } from './GiftMakerPanel';
import { audioEngine } from '../utils/audioEngine';
import { fetchWishById, getShortWishIdFromUrl, parseWishFromUrl } from '../utils/shareLink';

export function GardenView() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);

  const [shortWishId] = useState(() => getShortWishIdFromUrl());
  const [sharedWish, setSharedWish] = useState(() => parseWishFromUrl());
  const [loadingWish, setLoadingWish] = useState(() => Boolean(getShortWishIdFromUrl()) && !parseWishFromUrl());
  const [wishError, setWishError] = useState('');
  const [panelVisible, setPanelVisible] = useState(
    () => !parseWishFromUrl() && !getShortWishIdFromUrl()
  );
  const [openingGift, setOpeningGift] = useState(() => Boolean(parseWishFromUrl()));
  const [barVisible, setBarVisible] = useState(false);
  const [caption, setCaption] = useState('');
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (!shortWishId || sharedWish) return;
    let cancelled = false;
    fetchWishById(shortWishId)
      .then((wish) => {
        if (cancelled) return;
        if (!wish) {
          setWishError('Wish link not found or expired.');
          setLoadingWish(false);
          return;
        }
        setSharedWish(wish);
        setOpeningGift(true);
        setLoadingWish(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setWishError(err?.message || 'Could not load this wish link.');
        setLoadingWish(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shortWishId, sharedWish]);

  useEffect(() => {
    if (!canvasRef.current) return;
    const garden = new GiftGardenScene(canvasRef.current, {
      onCaptionChange: (text) => setCaption(text),
    });
    sceneRef.current = garden;

    return () => {
      garden.dispose();
      sceneRef.current = null;
      audioEngine.dispose();
    };
  }, []);

  const handleStartGarden = async ({ photo, crop, fx, fy, name, message, shape }) => {
    audioEngine.init();
    try {
      await document.fonts.load('italic 700 40px Fraunces', name);
    } catch {
      // fallback font if offline
    }
    setPanelVisible(false);
    setOpeningGift(false);
    setBarVisible(false);
    sceneRef.current?.build({ photo, crop, fx, fy, name, message, shape });
    sceneRef.current?.play();
  };

  const handleOpenSharedGift = async () => {
    if (!sharedWish) return;
    const img = new Image();
    img.src = sharedWish.imageDataUrl;
    await img.decode();
    await handleStartGarden({
      photo: img,
      crop: [0, 0, img.width, img.height],
      fx: sharedWish.fx,
      fy: sharedWish.fy,
      name: sharedWish.name,
      message: sharedWish.message,
      shape: sharedWish.shape,
    });
  };

  const handleCanvasClick = () => {
    if (!panelVisible && !openingGift && sceneRef.current?.scene) {
      setBarVisible((prev) => !prev);
    }
  };

  const handleReplay = () => {
    setBarVisible(false);
    sceneRef.current?.play();
  };

  const handleChangeDetails = () => {
    sceneRef.current?.pause();
    setBarVisible(false);
    setCaption('');
    setOpeningGift(false);
    setWishError('');
    setLoadingWish(false);
    if (
      window.location.hash.startsWith('#wish=') ||
      window.location.hash.startsWith('#w2=') ||
      window.location.search.includes('w=')
    ) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setPanelVisible(true);
  };

  const handleToggleMute = (e) => {
    e.stopPropagation();
    if (!audioEngine.isStarted) audioEngine.init();
    setIsMuted(audioEngine.toggleMute());
  };

  return (
    <>
      <canvas ref={canvasRef} className="gift-canvas" onClick={handleCanvasClick} />
      <div className="gift-shade" />

      <div className={`gift-caption ${caption ? 'visible' : ''}`}>{caption}</div>

      {loadingWish && (
        <div className="maker-backdrop">
          <div
            className="maker-card"
            style={{
              gridTemplateColumns: '1fr',
              width: 'min(90vw, 420px)',
              textAlign: 'center',
              gap: '14px',
            }}
          >
            <span className="maker-eyebrow">A Special Wish</span>
            <h1 className="maker-title">Opening your gift…</h1>
            <p className="maker-subtitle">Loading your glowing midnight garden.</p>
          </div>
        </div>
      )}

      {!loadingWish && wishError && (
        <div className="maker-backdrop">
          <div
            className="maker-card"
            style={{
              gridTemplateColumns: '1fr',
              width: 'min(90vw, 420px)',
              textAlign: 'center',
              gap: '16px',
            }}
          >
            <span className="maker-eyebrow">Link Unavailable</span>
            <h1 className="maker-title">Wish not found</h1>
            <p className="maker-subtitle">{wishError}</p>
            <button type="button" className="maker-cta-btn" onClick={handleChangeDetails}>
              <span>Create a new garden</span>
            </button>
          </div>
        </div>
      )}

      {openingGift && sharedWish && (
        <div className="maker-backdrop">
          <div
            className="maker-card"
            style={{
              gridTemplateColumns: '1fr',
              width: 'min(90vw, 420px)',
              textAlign: 'center',
              gap: '18px',
            }}
          >
            <span className="maker-eyebrow">A Special Wish</span>
            <h1 className="maker-title">For you, {sharedWish.name}</h1>
            <p className="maker-subtitle">
              Someone made a glowing midnight garden just for you. Tap below to open your gift.
            </p>
            <button type="button" className="maker-cta-btn" onClick={handleOpenSharedGift}>
              <Sparkles size={16} />
              <span>Open your gift</span>
            </button>
          </div>
        </div>
      )}

      <GiftMakerPanel visible={panelVisible} onStart={handleStartGarden} />

      {barVisible && !panelVisible && !openingGift && (
        <div className="gift-bar">
          <button type="button" className="gift-btn" onClick={handleReplay}>
            Play again
          </button>
          <button type="button" className="gift-btn secondary" onClick={handleChangeDetails}>
            {sharedWish ? 'Make your own' : 'Change details'}
          </button>
          <button
            type="button"
            className="gift-btn secondary"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute music' : 'Mute music'}
            title={isMuted ? 'Unmute music' : 'Mute music'}
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      )}
    </>
  );
}
