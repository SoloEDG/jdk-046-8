import { Zap } from 'lucide-react';
import { useInductionTrial } from './useInductionTrial';
import { InductionCanvas } from './InductionCanvas';
import { InductionTimeline } from './InductionTimeline';
import { InductionControls } from './InductionControls';
import { InductionLedger } from './InductionLedger';
import { PRESETS, RING_PORT } from '../model/presets';
import type { PresetId } from '../model/presets';

export function InductionWorkbench() {
  const { settings, setSettings, trial, cursor, setCursor, playing, togglePlay, startTime, endTime } = useInductionTrial();
  const applyPreset = (id: PresetId) => setSettings(PRESETS[id].settings);
  return <div className="induction-workbench">
    <section className="panel orbit">
      <div className="panel-head"><h2><Zap size={17} /> 磁环感应取电试航</h2><span className="mode">相对环体能量核对</span></div>
      <div className="map"><InductionCanvas trial={trial} cursor={cursor} ringPort={RING_PORT} /></div>
      <div className="panel-body">
        <InductionTimeline trial={trial} cursor={cursor} startTime={startTime} endTime={endTime}
          playing={playing} onSeek={setCursor} onTogglePlay={togglePlay} />
      </div>
    </section>
    <div className="ind-side">
      <InductionControls settings={settings} onChange={setSettings} onPreset={applyPreset} />
      <section className="panel">
        <div className="panel-head"><h2><Zap size={16} /> 取电台账</h2></div>
        <InductionLedger trial={trial} cursor={cursor} settings={settings} />
      </section>
    </div>
  </div>;
}
