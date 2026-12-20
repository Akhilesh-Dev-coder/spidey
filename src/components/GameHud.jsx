export function GameHud() {
  return (
    <div id="hud">
      <div id="stateBox">
        <div className="lbl">STATUS</div>
        <div id="stateMsg">PERCHED</div>
        <div className="lbl" style={{ marginTop: '9px' }}>
          HEALTH
        </div>
        <div id="hpWrap">
          <div id="hpBar" />
        </div>
        <div className="lbl" style={{ marginTop: '9px' }}>
          ALTITUDE <span className="val" id="alt">0</span> M
        </div>
        <div className="lbl">
          TOKENS <span className="val" id="tok">0</span>
        </div>
        <div className="lbl">
          KNOCKOUTS <span className="val" id="kos">0</span>
        </div>
      </div>

      <div id="alertMsg">⚠ CRIME IN PROGRESS</div>

      <div id="bossBarBox">
        <div id="bossHeader">
          <span id="bossName">IRONCLAD</span>
          <span id="bossPhase">PHASE I</span>
        </div>
        <div id="bossHpWrap">
          <div id="bossHpBar" />
        </div>
      </div>

      <div id="missionBox">
        <div className="lbl">
          ACTIVE OBJECTIVE · <span className="val" id="lvlVal">LVL 1</span>
        </div>
        <div id="missionTitle">PATROL MANHATTAN</div>
        <div id="missionObj">Explore city or clear hideouts</div>
        <div id="xpWrap">
          <div id="xpBar" />
        </div>
      </div>

      <div id="combatCue">⚡ PERFECT DODGE!</div>
      <div id="targetHud">
        <div id="targetName">STREET THUG</div>
        <div id="targetHpWrap">
          <div id="targetHpBar" />
        </div>
      </div>

      <div id="mapBox">
        <canvas id="mm" width="150" height="210" />
        <div id="padState">⌨ KEYBOARD + MOUSE</div>
      </div>

      <div id="scoreBox">
        <div className="lbl">SCORE</div>
        <div id="scoreVal">0</div>
        <div id="comboVal">×1.0 STYLE</div>
      </div>

      <div id="spdBox">
        <div id="spdVal">
          0<small> MPH</small>
        </div>
        <div id="spdWrap">
          <div id="spdBar" />
        </div>
      </div>

      <div id="ret" />
    </div>
  );
}
