import { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { GiftGardenScene } from '../three/GiftGardenScene';
import { GiftMakerPanel } from './GiftMakerPanel';
import { audioEngine } from '../utils/audioEngine';
import { parseWishFromUrl } from '../utils/shareLink';

export function GardenView() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);

  const [sharedWish] = useState(() => parseWishFromUrl());
  const [panelVisible, setPanelVisible] = useState(() => !parseWishFromUrl());
  const [openingGift, setOpeningGift] = useState(() => Boolean(parseWishFromUrl()));
  const [barVisible, setBarVisible] = useState(false);
  const [caption, setCaption] = useState('');
  const [isMuted, setIsMuted] = useState(false);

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
    if (window.location.hash.startsWith('#wish=')) {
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
