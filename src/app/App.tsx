import { useState } from 'react';
import { Fuel, Orbit, RotateCcw, Zap } from 'lucide-react';
import { round } from '../shared/geometry';
import { CargoPanel } from '../features/cargo';
import { FUEL_CAPACITY, PlanPanel } from '../features/maneuvers';
import { OrbitPanel, port, portState } from '../features/orbits';
import { OrdersPanel } from '../features/orders';
import { ReplayPanel, sampleVoyage } from '../features/replay';
import { InductionWorkbench } from '../features/induction/ui/InductionWorkbench';
import { useFreight } from './useFreight';

type View = 'freight' | 'induction';

export function App() {
  const [view, setView] = useState<View>('freight');
  const game = useFreight();
  const { session, flight, cursor, forecast, mass } = game;
  const reviewing = cursor !== null && session.archive;
  const voyage = flight || (reviewing ? session.archive : null);
  const time = flight ? game.clock : (cursor ?? session.time);
  const frame = voyage ? sampleVoyage(voyage, time) : {
    time, ...portState(session.ship.port, time), fuel: session.ship.fuel, mass,
  };
  const trail = voyage ? [...voyage.frames.filter(point => point.time < time), frame] : (forecast?.frames ?? []);
  const state = flight ? '航行中' : reviewing ? '航程回放' : '停泊中';

  return <main className="workspace">
    <header className="top">
      <div className="brand"><Orbit size={30} /><div><span>ORBITAL FREIGHT</span><h1>远星邮航</h1></div></div>
      <div className="view-switch" role="tablist" aria-label="功能切换">
        <button role="tab" aria-selected={view === 'freight'} className={view === 'freight' ? 'tab-on' : ''}
          onClick={() => setView('freight')}><Orbit size={15} /> 货运调度</button>
        <button role="tab" aria-selected={view === 'induction'} className={view === 'induction' ? 'tab-on' : ''}
          onClick={() => setView('induction')}><Zap size={15} /> 磁环取电</button>
      </div>
      <div className="telemetry">
        <div><span>飞船状态</span><strong>{state === '停泊中' ? port(session.ship.port).name : state}</strong></div>
        <div><span>储备燃料</span><strong>{round(frame.fuel)} u</strong></div>
        <div><span>运费收入</span><strong>{session.credits} CR</strong></div>
        <button title="站内补给，耗时 6" disabled={Boolean(flight) || session.ship.fuel >= FUEL_CAPACITY} onClick={game.fuel}><Fuel size={16} /> 补给</button>
        <button aria-label="重开游戏" title="重开游戏" disabled={Boolean(flight)} onClick={game.reset}><RotateCcw size={16} /></button>
      </div>
    </header>
    {view === 'induction'
      ? <InductionWorkbench />
      : <div className="grid">
        <div className="column">
          <OrbitPanel mode={state} time={time} target={voyage?.order.target ?? session.order?.target ?? null}
            ship={frame} trail={trail} forecast={!voyage} />
          <PlanPanel order={session.order} plan={session.plan} forecast={forecast} locked={Boolean(flight)}
            onPlan={game.plan} onSuggest={game.suggest} onLaunch={game.launch} />
        </div>
        <aside className="column">
          <OrdersPanel active={session.order} port={session.ship.port} locked={Boolean(flight)}
            last={session.archive?.result} onAccept={game.accept} onCancel={game.cancel} />
          <CargoPanel ids={session.cargoIds} order={session.order} locked={Boolean(flight)} onToggle={game.cargo} />
          <ReplayPanel voyage={session.archive} cursor={cursor} playing={game.playing} locked={Boolean(flight)}
            onSeek={game.seek} onPlay={game.play} />
        </aside>
      </div>}
  </main>;
}
