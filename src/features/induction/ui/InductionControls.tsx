import { Magnet, SlidersHorizontal } from 'lucide-react';
import type { LoadLevel } from '../model/circuit';
import { LOAD_LEVELS } from '../model/circuit';
import { PRESETS } from '../model/presets';
import type { BatteryChoice, PresetId, TrialSettings } from '../model/presets';

interface Props {
  settings: TrialSettings;
  onChange: (patch: Partial<TrialSettings>) => void;
  onPreset: (id: PresetId) => void;
}

export function InductionControls({ settings, onChange, onPreset }: Props) {
  return <section className="panel">
    <div className="panel-head"><h2><Magnet size={16} /> 磁环取电设置</h2><SlidersHorizontal size={15} /></div>
    <div className="panel-body">
      <div className="preset-row">
        {(Object.keys(PRESETS) as PresetId[]).map(id => (
          <button key={id} className="preset-btn" title={PRESETS[id].hint} onClick={() => onPreset(id)}>{PRESETS[id].name}</button>
        ))}
      </div>

      <div className="range-field">
        <span>取电档位（越大制动越强）<strong>q = {settings.load}</strong></span>
        <input type="range" min={0} max={5} step={1} value={settings.load}
          aria-label="取电档位"
          onChange={e => onChange({ load: Number(e.currentTarget.value) as LoadLevel })} />
        <div className="load-ticks">{LOAD_LEVELS.map(q => <i key={q} className={q === settings.load ? 'on' : ''}>{q}</i>)}</div>
      </div>

      <div className="range-field">
        <span>线圈朝向</span>
        <div className="seg">
          <button className={settings.fixedAxis === null ? 'seg-on' : ''}
            onClick={() => onChange({ fixedAxis: null })}>自动跟随相对速度</button>
          <button className={settings.fixedAxis !== null ? 'seg-on' : ''}
            onClick={() => onChange({ fixedAxis: settings.fixedAxis ?? 0 })}>固定轴角</button>
        </div>
        {settings.fixedAxis !== null && <input type="range" min={-180} max={180} step={5}
          value={(settings.fixedAxis * 180) / Math.PI}
          aria-label="固定轴角（度）"
          onChange={e => onChange({ fixedAxis: (Number(e.currentTarget.value) * Math.PI) / 180 })} />}
      </div>

      <div className="range-field">
        <span>蓄电池</span>
        <div className="seg">
          <button className={settings.battery === 'standard' ? 'seg-on' : ''}
            onClick={() => onChange({ battery: 'standard' as BatteryChoice })}>标准 30</button>
          <button className={settings.battery === 'compact' ? 'seg-on' : ''}
            onClick={() => onChange({ battery: 'compact' as BatteryChoice })}>小容量 1.4</button>
        </div>
      </div>

      <label className="check">
        <input type="checkbox" checked={settings.autoDock}
          onChange={e => onChange({ autoDock: e.currentTarget.checked })} />
        进入捕获窗自动对接（交会制动）
      </label>
    </div>
  </section>;
}
