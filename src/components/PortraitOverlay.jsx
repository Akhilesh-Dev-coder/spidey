export function PortraitOverlay() {
  return (
    <div id="portraitOverlay">
      <div className="rotate-icon">🔄</div>
      <h2>Rotate Device</h2>
      <p>Please rotate your device to landscape mode to play Spider-Man!</p>
      <button id="portraitFsBtn" className="portrait-cta">
        📱 PLAY FULLSCREEN LANDSCAPE
      </button>
      <button id="portraitSkipBtn" className="portrait-skip">
        PLAY IN PORTRAIT ANYWAY
      </button>
    </div>
  );
}
