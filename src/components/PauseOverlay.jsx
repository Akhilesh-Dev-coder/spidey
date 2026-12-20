export function PauseOverlay() {
  return (
    <div id="ov">
      <h1>Spider-Man</h1>
      <h2>MANHATTAN SANDBOX</h2>
      <div id="ovMsg">
        Free-roam web-slinging over a Manhattan-shaped island — traffic on the
        avenues, crowds on the sidewalks, and <b>no way to die</b>. Chain fast,
        low swings for style, perform flips and tricks, and drop onto the
        pulsing red rooftops to <b>break up a mugging</b> with your fists.
      </div>

      {/* Settings Panel */}
      <div className="settings-panel">
        <div className="setting-item">
          <label>TIME OF DAY</label>
          <div className="btn-group" id="todGroup">
            <button className="s-btn active" data-tod="golden">
              GOLDEN
            </button>
            <button className="s-btn" data-tod="day">
              DAY
            </button>
            <button className="s-btn" data-tod="dusk">
              DUSK
            </button>
            <button className="s-btn" data-tod="overcast">
              OVERCAST
            </button>
            <button className="s-btn" data-tod="night">
              NIGHT
            </button>
            <button className="s-btn" data-tod="neon">
              NEON
            </button>
          </div>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>SFX VOLUME</label>
          <input
            type="range"
            id="sfxVol"
            min="0"
            max="1"
            step="0.05"
            defaultValue="0.7"
          />
        </div>
        <div className="setting-item">
          <label>MUSIC VOLUME</label>
          <input
            type="range"
            id="musVol"
            min="0"
            max="1"
            step="0.05"
            defaultValue="0.4"
          />
        </div>
      </div>

      {/* Graphics and Weather Settings Panel */}
      <div className="settings-panel" style={{ marginTop: '10px' }}>
        <div className="setting-item">
          <label>GRAPHICS PRESET</label>
          <div className="btn-group" id="gfxGroup">
            <button className="s-btn" data-gfx="low">
              LOW
            </button>
            <button className="s-btn" data-gfx="med">
              MEDIUM
            </button>
            <button className="s-btn" data-gfx="high">
              HIGH
            </button>
            <button className="s-btn active" data-gfx="auto">
              AUTO
            </button>
          </div>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>WEATHER</label>
          <div className="btn-group" id="weaGroup">
            <button className="s-btn active" data-wea="clear">
              CLEAR
            </button>
            <button className="s-btn" data-wea="rain">
              RAIN
            </button>
            <button className="s-btn" data-wea="storm">
              STORM
            </button>
          </div>
        </div>
      </div>

      {/* Sandbox & Mobile Settings Panel */}
      <div className="settings-panel" style={{ marginTop: '10px' }}>
        <div className="setting-item">
          <label>MAP SIZE</label>
          <div className="btn-group" id="mapGroup">
            <button className="s-btn active" data-map="standard">
              STANDARD
            </button>
            <button className="s-btn" data-map="expanded">
              EXPANDED
            </button>
            <button className="s-btn" data-map="mega">
              MEGA
            </button>
          </div>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>PEACEFUL ZEN MODE</label>
          <div className="btn-group" id="zenGroup">
            <button className="s-btn active" data-zen="off">
              FIGHT CRIME
            </button>
            <button className="s-btn" data-zen="on">
              ZEN MODE
            </button>
          </div>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>WORLD BORDERS</label>
          <div className="btn-group" id="borderGroup">
            <button className="s-btn active" data-border="bounce">
              BOUNCE
            </button>
            <button className="s-btn" data-border="wrap">
              ENDLESS WRAP
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Specific Control Settings */}
      <div className="settings-panel" style={{ marginTop: '10px' }}>
        <div className="setting-item">
          <label>FULLSCREEN MODE</label>
          <button
            className="s-btn active"
            id="btnOverlayFullscreen"
            style={{
              background: 'linear-gradient(135deg, var(--red), #b91c1c)',
              fontWeight: 800,
              padding: '6px 14px',
              borderRadius: '6px',
            }}
          >
            📱 GO FULLSCREEN (HIDE SEARCH BAR)
          </button>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>MOBILE JOYSTICK MODE</label>
          <div className="btn-group" id="joyModeGroup">
            <button className="s-btn active" data-joy="dynamic">
              DYNAMIC TOUCH
            </button>
            <button className="s-btn" data-joy="fixed">
              FIXED CORNER
            </button>
          </div>
        </div>
        <div className="setting-item" style={{ marginLeft: '10px' }}>
          <label>TOUCH LOOK SENSITIVITY</label>
          <div className="btn-group" id="touchSensGroup">
            <button className="s-btn" data-sens="0.6">
              LOW
            </button>
            <button className="s-btn active" data-sens="1.0">
              MED
            </button>
            <button className="s-btn" data-sens="1.5">
              HIGH
            </button>
          </div>
        </div>
      </div>

      <div className="cols">
        <div className="col">
          <h3>DUALSENSE / PS5</h3>
          <div className="row">
            <span className="g sq">□</span>
            <span>
              Light Combo / Air Combo (tap) · Heavy / Slam (hold / L2+□)
            </span>
          </div>
          <div className="row">
            <span className="g trig">R2</span>
            <span>Web-swing (hold) / Point Launch (tap ✕)</span>
          </div>
          <div className="row">
            <span className="g trig">R1</span>
            <span>Combat Web-Shot / Web-Yank &amp; Prop Throw (ground)</span>
          </div>
          <div className="row">
            <span className="g trig">L1</span>
            <span>Dual-web swing (hold second web)</span>
          </div>
          <div className="row">
            <span className="g trig">L2</span>
            <span>Reel in (hold) / Wall-run / Air Trick (+ L3)</span>
          </div>
          <div className="row">
            <span className="g cross">✕</span>
            <span>Jump / launch / Point Launch</span>
          </div>
          <div className="row">
            <span className="g tri">△</span>
            <span>Counter / Finisher (in combat) / Web-zip (traversal)</span>
          </div>
          <div className="row">
            <span className="g circ">○</span>
            <span>Dive (Air) / Directional &amp; Perfect Dodge (Ground)</span>
          </div>
          <div className="row">
            <span className="g stick">L3</span>
            <span>Steer / Dodge / Air Trick Direction</span>
          </div>
          <div className="row">
            <span className="g stick">R3</span>
            <span>Camera</span>
          </div>
          <div className="row">
            <span className="g trig">OPT</span>
            <span>Reset / Pause</span>
          </div>
        </div>
        <div className="col">
          <h3>KEYBOARD + MOUSE</h3>
          <div className="row">
            <kbd>E</kbd>
            <span>Light Combo / Air Combo (chain punches &amp; kicks)</span>
          </div>
          <div className="row">
            <kbd>C</kbd>
            <span>Heavy Launcher (Ground) / Ground Slam (Air)</span>
          </div>
          <div className="row">
            <kbd>V</kbd>
            <span>Counter (on warning) / Contextual Finisher</span>
          </div>
          <div className="row">
            <kbd>G</kbd>
            <span>Web-Shot (tap) / Web-Yank &amp; Throw Prop (hold/target)</span>
          </div>
          <div className="row">
            <kbd>Space</kbd>
            <span>Web-swing (hold) / Jump / Wall-Jump / Point Launch</span>
          </div>
          <div className="row">
            <kbd>Q</kbd>
            <span>Dual-web swing (hold second web)</span>
          </div>
          <div className="row">
            <kbd>Shift</kbd>
            <span>Reel in / Sprint / Wall-run / Air Trick (+ WASD)</span>
          </div>
          <div className="row">
            <kbd>F</kbd>
            <span>Web-zip to a rooftop</span>
          </div>
          <div className="row">
            <kbd>Ctrl</kbd>
            <span>Dive (Air) / Directional &amp; Perfect Dodge (Ground)</span>
          </div>
          <div className="row">
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd>
            <span>Move / Dodge / Air Trick Direction</span>
          </div>
          <div className="row">
            <kbd>Mouse</kbd> / <kbd>←</kbd>
            <kbd>→</kbd>
            <span>Camera direction</span>
          </div>
          <div className="row">
            <kbd>R</kbd>
            <span>Reset to spawn</span>
          </div>
        </div>
        <div className="col">
          <h3>MOBILE TOUCH</h3>
          <div className="row">
            <span className="g">🕹️ Joystick</span>
            <span>Move / Steer Spider-Man (Left thumb)</span>
          </div>
          <div className="row">
            <span className="g">🕸️ SWING</span>
            <span>Hold to Web-Swing / Tap near anchor</span>
          </div>
          <div className="row">
            <span className="g">⚡ ZIP</span>
            <span>Web-Zip straight to rooftop anchor</span>
          </div>
          <div className="row">
            <span className="g">👊 PUNCH</span>
            <span>Light Combo / Air Combo nearest hostile</span>
          </div>
          <div className="row">
            <span className="g">🕸️ WEB</span>
            <span>Web-Shot / Web-Yank &amp; Prop Throw</span>
          </div>
          <div className="row">
            <span className="g">⚡ COUNTER</span>
            <span>Counter incoming attack / Finisher</span>
          </div>
          <div className="row">
            <span className="g">🛡️ DODGE</span>
            <span>Dive (Air) / Directional &amp; Perfect Dodge (Ground)</span>
          </div>
          <div className="row">
            <span className="g">🌀 TRICK</span>
            <span>Perform Air Tricks / Flips</span>
          </div>
          <div className="row">
            <span className="g">👉 Touch Right</span>
            <span>Drag right screen half for Camera</span>
          </div>
        </div>
      </div>

      <div className="cta" id="ovCta">
        CLICK TO SLING &nbsp;·&nbsp; OR PRESS ✕ / R2 ON A CONTROLLER
      </div>
      <div className="note">
        Plug in a DualSense over USB or Bluetooth and press any button — the
        browser only exposes a pad after its first input. Haptics fire on
        impacts and web-hits.
      </div>
    </div>
  );
}
