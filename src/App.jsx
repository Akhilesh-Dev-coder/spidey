import { useEffect, useRef } from 'react';
import { PortraitOverlay } from './components/PortraitOverlay.jsx';
import { MobileHud } from './components/MobileHud.jsx';
import { GameHud } from './components/GameHud.jsx';
import { PauseOverlay } from './components/PauseOverlay.jsx';
import { initSpiderManGame } from './game/spidermanEngine.js';

export default function App() {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const cleanup = initSpiderManGame();
    return () => {
      if (typeof cleanup === 'function') cleanup();
      initializedRef.current = false;
    };
  }, []);

  return (
    <div id="stage">
      <PortraitOverlay />
      <MobileHud />
      <canvas id="cv" />
      <GameHud />
      <div id="speedFx" />
      <div id="flash" />
      <div id="modelLoader">
        <div className="spinner" />
        <span id="modelLoaderText">LOADING SPIDER-MAN RIG...</span>
      </div>
      <PauseOverlay />
    </div>
  );
}
