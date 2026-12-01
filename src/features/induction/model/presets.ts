import type { PortId } from '../../../shared/document';
import { scale, sub } from '../../../shared/geometry';
import { portState } from '../../orbits/lib/ephemeris';
import { DEFAULT_BATTERY } from './circuit';
import type { BatterySpec, LoadLevel } from './circuit';
import type { HarvesterConfig } from './ledger';
import type { EngineInput } from '../engine';

export const RING_PORT: PortId = 'ember';
export const TRIAL_MASS = 12;
export const T_LAUNCH = 30;
export const COAST = 30;
export const T_MEET = T_LAUNCH + COAST;
export const DEADLINE = T_MEET + 10;

export const SMALL_BATTERY: BatterySpec = {
  capacity: 1.4, maxChargePower: 0.25, coilResistance: 1.1, internalResistance: 0.9,
};

export type BatteryChoice = 'standard' | 'compact';
export const batteryOf = (choice: BatteryChoice): BatterySpec =>
  choice === 'compact' ? SMALL_BATTERY : DEFAULT_BATTERY;

export interface TrialSettings {
  load: LoadLevel;
  fixedAxis: number | null;
  battery: BatteryChoice;
  autoDock: boolean;
}

export type PresetId = 'routeA' | 'routeB' | 'limitFull';

export const PRESETS: Record<PresetId, { name: string; hint: string; settings: TrialSettings }> = {
  routeA: {
    name: '路线 A · 适度取电按期抵站',
    hint: 'q=2 + 自动对接，带足电并在截止前交会',
    settings: { load: 2, fixedAxis: null, battery: 'standard', autoDock: true },
  },
  routeB: {
    name: '路线 B · 强取电错过交会',
    hint: 'q=5、关闭对接，纯靠磁环刹车，发电更多却高速掠过',
    settings: { load: 5, fixedAxis: null, battery: 'standard', autoDock: false },
  },
  limitFull: {
    name: '路线 C · 限功与储满断开',
    hint: '小容量电池强取电，回放依次出现 入账→限功→储满断开',
    settings: { load: 5, fixedAxis: null, battery: 'compact', autoDock: false },
  },
};

/** 按设置构造与命令行运行器完全一致的引擎输入。 */
export function buildEngineInput(settings: TrialSettings): EngineInput {
  const src = portState('dawn', T_LAUNCH);
  const aim = portState(RING_PORT, T_MEET);
  const transfer = scale(sub(aim.position, src.position), 1 / COAST);
  const config: HarvesterConfig = {
    ringPort: RING_PORT,
    load: settings.load,
    fixedAxis: settings.fixedAxis,
    initialCharge: 0,
  };
  return {
    config,
    mass: TRIAL_MASS,
    start: T_LAUNCH,
    end: DEADLINE,
    initialPosition: { ...src.position },
    initialVelocity: { ...src.velocity },
    burns: [{ time: T_LAUNCH, delta: sub(transfer, src.velocity) }],
    battery: batteryOf(settings.battery),
    docking: { captureRadius: 6, captureSpeed: 2.8, autoMatch: settings.autoDock },
    step: 1,
    substeps: 10,
  };
}
