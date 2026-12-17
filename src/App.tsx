import { useState } from 'react';
import { Sklad2App } from './apps/sklad2/Sklad2App';
import TechSkladApp from './apps/techsklad/TechSkladApp';

export default function App() {
  const [activeApp, setActiveApp] = useState<'app2' | 'app1'>('app2');

  if (activeApp === 'app1') {
    return <TechSkladApp onSwitchToApp2={() => setActiveApp('app2')} />;
  }

  return <Sklad2App onSwitchToApp1={() => setActiveApp('app1')} />;
}
