import { Pause, Play, Rewind } from 'lucide-react';
import { formatTime } from '../../../shared/time';
import type { EngineOutput } from '../engine';
import { STATUS_COLORS } from './InductionCanvas';
import { STATUS_LABEL } from '../model/ledger';
import type { InductionStatus } from '../model/circuit';

interface Props {
  trial: EngineOutput;
  cursor: number;
  startTime: number;
  endTime: number;
  playing: boolean;
  onSeek: (t: number) => void;
  onTogglePlay: () => void;
}

export function powerFrameAt(trial: EngineOutput, time: number) {
  const index = trial.power.findIndex(p => p.time >= time);
  if (index === -1) return trial.power.at(-1)!;
  return trial.power[index];
}

export function InductionTimeline({ trial, cursor, startTime, endTime, playing, onSeek, onTogglePlay }: Props) {
  const frame = powerFrameAt(trial, cursor);
  const span = endTime - startTime || 1;
  return <div className="ind-timeline">
    <div className="replay-controls">
      <button title="跳至起航" aria-label="跳至起航" onClick={() => onSeek(startTime)}><Rewind size={15} /></button>
      <button title={playing ? '暂停' : '播放'} aria-label={playing ? '暂停' : '播放'} onClick={onTogglePlay}>
        {playing ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <span className="numeric">{formatTime(cursor)}</span>
      <span className="ind-status-chip" style={{ borderColor: STATUS_COLORS[frame.status], color: STATUS_COLORS[frame.status] }}>
        {STATUS_LABEL[frame.status]}
      </span>
    </div>
    <input type="range" min={startTime} max={endTime} step={0.1} value={cursor}
      aria-label="回放进度" onChange={e => onSeek(e.currentTarget.valueAsNumber)} />
    <div className="ind-span-track">
      {trial.ledger?.spans.map((s, i) => (
        <div key={i} className="ind-span" title={`${STATUS_LABEL[s.status]} ${formatTime(s.start)}–${formatTime(s.end)}`}
          style={{
            left: `${((s.start - startTime) / span) * 100}%`,
            width: `${((s.end - s.start) / span) * 100}%`,
            background: STATUS_COLORS[s.status as InductionStatus],
          }} />
      ))}
    </div>
    <div className="ind-legend">
      {(['charging', 'limited', 'full'] as InductionStatus[]).map(s => (
        <span key={s}><i style={{ background: STATUS_COLORS[s] }} />{STATUS_LABEL[s]}</span>
      ))}
    </div>
  </div>;
}
