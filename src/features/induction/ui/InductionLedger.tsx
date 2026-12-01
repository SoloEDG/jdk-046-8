import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { batteryOf, DEADLINE } from '../model/presets';
import type { TrialSettings } from '../model/presets';
import type { EngineOutput } from '../engine';
import { powerFrameAt } from './InductionTimeline';

interface Props {
  trial: EngineOutput;
  cursor: number;
  settings: TrialSettings;
}

const Row = ({ label, value, accent }: { label: string; value: string; accent?: string }) => (
  <div className="ledger-row"><span>{label}</span><strong style={accent ? { color: accent } : undefined}>{value}</strong></div>
);

export function InductionLedger({ trial, cursor, settings }: Props) {
  const L = trial.ledger;
  const frame = powerFrameAt(trial, cursor);
  const battery = batteryOf(settings.battery);
  const chargePct = Math.min(100, (frame.charge / battery.capacity) * 100);
  return <div className="panel-body ind-ledger">
    <div className="ind-battery">
      <div className="range-field"><span>电池电量 <strong>{round(frame.charge, 2)} / {battery.capacity}</strong></span></div>
      <meter min={0} max={battery.capacity} value={frame.charge} />
    </div>
    <div className="replay-stats">
      <span>入账功率 <strong>{round(frame.chargePower, 2)}</strong></span>
      <span>电动势 <strong>{round(frame.emf, 2)}</strong></span>
      <span>相对速度 <strong>{round(frame.relativeSpeed, 2)}</strong></span>
    </div>
    {L ? <>
      <div className="ledger-table">
        <Row label="最近掠过距离" value={round(L.closestRange, 2)} />
        <Row label="入账电能" value={round(L.energyStored, 3)} accent="#86d7ae" />
        <Row label="焦耳热损耗" value={round(L.energyHeat, 3)} />
        <Row label="限功放弃能量" value={round(L.energyForegone, 3)} accent={L.energyForegone > 0 ? '#e9b868' : undefined} />
        <Row label="相对环系净制动功" value={round(L.netRelativeWork, 3)} />
        <Row label="世界系电磁力功" value={round(L.worldWork, 3)} accent={L.worldWork > 0 ? '#8dc8e0' : undefined} />
        <Row label="世界系 ΔK 实测" value={round(L.worldKineticDelta, 3)} />
        <Row label="参考系搬运功" value={round(L.frameTransportWork, 3)} />
        <Row label="能量恒等式残差" value={L.residual.toExponential(1)} accent="#a3e3c4" />
      </div>
      <p className="ind-note">
        储电只按相对环体运动核对：净制动功 = 入账 + 焦耳热；
        世界力功即使为正（世界动能增加），入账仍只来自相对机械能。
      </p>
    </> : <p className="empty">该轨迹未进入磁环影响区。</p>}
    <div className="ind-verdict">
      {trial.dock
        ? <span className="verdict ok">✓ 于 {formatTime(trial.dock.time)} 抵站（截止 {formatTime(DEADLINE)}），对接前相对速度 {round(trial.dock.relativeSpeed, 2)}</span>
        : <span className="verdict miss">✗ 错过交会：截止 {formatTime(DEADLINE)} 前未完成速度匹配</span>}
    </div>
  </div>;
}
