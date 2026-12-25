import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GiftGardenScene } from '../three/GiftGardenScene';
import { GiftMakerPanel } from './GiftMakerPanel';
import { audioEngine } from '../utils/audioEngine';

export function GardenView() {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);

  const [panelVisible, setPanelVisible] = useState(true);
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
    setBarVisible(false);
    sceneRef.current?.build({ photo, crop, fx, fy, name, message, shape });
    sceneRef.current?.play();
  };

  const handleCanvasClick = () => {
    if (!panelVisible && sceneRef.current?.scene) {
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

      <GiftMakerPanel visible={panelVisible} onStart={handleStartGarden} />

      {barVisible && !panelVisible && (
        <div className="gift-bar">
          <button type="button" className="gift-btn" onClick={handleReplay}>
            Play again
          </button>
          <button type="button" className="gift-btn secondary" onClick={handleChangeDetails}>
            Change details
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
