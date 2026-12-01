import { useEffect, useMemo, useRef, useState } from 'react';
import { simulateInduction } from '../engine';
import type { EngineOutput } from '../engine';
import { DEADLINE, T_LAUNCH, buildEngineInput } from '../model/presets';
import type { TrialSettings } from '../model/presets';

/** 运行取电试航并维护回放光标；设置变化即重算（与命令行运行器共用引擎）。 */
export function useInductionTrial() {
  const [settings, setSettings] = useState<TrialSettings>({
    load: 2, fixedAxis: null, battery: 'standard', autoDock: true,
  });
  const [cursor, setCursor] = useState<number>(T_LAUNCH);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);

  const trial: EngineOutput = useMemo(() => simulateInduction(buildEngineInput(settings)), [settings]);
  const endTime = trial.dock?.time ?? DEADLINE;

  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const tick = (now: number) => {
      const dt = (now - previous) * 0.02;
      previous = now;
      setCursor(value => {
        const next = value + dt;
        if (next >= endTime) { setPlaying(false); return endTime; }
        return next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, endTime]);

  const update = (patch: Partial<TrialSettings>) => {
    setPlaying(false);
    setCursor(T_LAUNCH);
    setSettings(current => ({ ...current, ...patch }));
  };

  const togglePlay = () => {
    if (cursor >= endTime) setCursor(T_LAUNCH);
    setPlaying(value => !value);
  };

  return { settings, setSettings: update, trial, cursor, setCursor, playing, togglePlay, startTime: T_LAUNCH, endTime };
}
