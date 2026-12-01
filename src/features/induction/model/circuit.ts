/**
 * 取电电路与蓄电池模型。
 * 取电档位 q 越大 → 等效负载电阻越小 → 电流/制动力越强 → 入账电量越多（储满前）。
 */

export interface BatterySpec {
  capacity: number;
  /** 最大充电功率，超出部分触发限功 */
  maxChargePower: number;
  /** 线圈内阻 */
  coilResistance: number;
  /** 蓄电池等效内阻（含整流损耗） */
  internalResistance: number;
}

export const DEFAULT_BATTERY: BatterySpec = {
  capacity: 30,
  maxChargePower: 3.4,
  coilResistance: 1.1,
  internalResistance: 0.9,
};

/** 操作员可调的取电档位（0 = 断开），映射为负载电阻。 */
export const LOAD_LEVELS = [0, 1, 2, 3, 4, 5] as const;
export type LoadLevel = (typeof LOAD_LEVELS)[number];

export const loadResistance = (level: LoadLevel): number => {
  if (level === 0) return Infinity;
  return 12 / level; // q=1 → 12Ω … q=5 → 2.4Ω
};

export type InductionStatus = 'idle' | 'open' | 'charging' | 'limited' | 'full';

export interface CircuitStep {
  status: InductionStatus;
  emf: number;
  current: number;
  /** 机械制动功率（相对环系，恒非负） */
  mechanicalPower: number;
  /** 实际入账电池功率 */
  chargePower: number;
  /** 线圈+内阻焦耳热 */
  heatPower: number;
  /** 限功时主动放弃的制动功率（电流被钳制，未转化为任何电能量） */
  foregonePower: number;
  headroom: number;
}

export interface CircuitParams {
  battery: BatterySpec;
  load: LoadLevel;
}

/**
 * 单步电路求解。能量恒等式（未限功时严格成立）：
 *   机械功率 = I²R负载(入账) + I²R内阻(焦耳热)
 * 储满即整路断开（I=0、无制动、无入账）；入账功率超限时按充电上限钳制电流。
 */
export function solveCircuit(
  emf: number,
  stored: number,
  params: CircuitParams,
): CircuitStep {
  const { battery, load } = params;
  const zero = {
    emf, current: 0, mechanicalPower: 0, chargePower: 0,
    heatPower: 0, foregonePower: 0, headroom: Math.max(0, battery.capacity - stored),
  };
  if (load === 0) return { ...zero, status: 'open' };

  const Rload = loadResistance(load);
  const Rtotal = Rload + battery.coilResistance + battery.internalResistance;
  const headroom = Math.max(0, battery.capacity - stored);
  if (headroom <= 1e-9) return { ...zero, status: 'full' };

  const wantedCurrent = emf / Rtotal;
  // I²R_load 即入账功率；先看是否超过充电功率上限
  const maxCurrentByCharger = Math.sqrt(battery.maxChargePower / Rload);
  const limited = Math.abs(wantedCurrent) > maxCurrentByCharger;
  const current = limited ? Math.sign(wantedCurrent) * maxCurrentByCharger : wantedCurrent;

  // 电阻耗散恒等式：机械功率 = emf·I = I²R_total = I²R_load(入账) + I²R内阻(焦耳热)
  const mechanicalPower = current * current * Rtotal;
  const chargePower = current * current * Rload;
  const heatPower = current * current * (battery.coilResistance + battery.internalResistance);
  // 限功放弃：钳制前本可提取、但因充电上限被甩掉的机械功率
  const foregonePower = Math.max(0, emf * wantedCurrent - mechanicalPower);
  return {
    emf,
    current,
    mechanicalPower,
    chargePower,
    heatPower,
    foregonePower,
    status: limited ? 'limited' : 'charging',
    headroom,
  };
}
