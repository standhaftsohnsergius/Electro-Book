import { useEffect, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Cpu,
  Home,
  Stethoscope,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Calculators } from './components/Calculators';
import { DiagnosticsSection } from './components/DiagnosticsSection';
import { KnowledgeBase } from './components/KnowledgeBase';
import { ShieldBuilder } from './components/ShieldBuilder';
import { SmartHomeSection } from './components/SmartHomeSection';
import type { AppTab } from './types/electrical';

const VALID_TABS: AppTab[] = ['guide', 'builder', 'calculators', 'smarthome', 'diagnostics'];

function readTabFromHash(): AppTab {
  const hash = window.location.hash.replace(/^#/, '') as AppTab;
  return VALID_TABS.includes(hash) ? hash : 'guide';
}

export function App() {
  const [tab, setTab] = useState<AppTab>(readTabFromHash);
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);

  useEffect(() => {
    const onHashChange = () => setTab(readTabFromHash());
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const switchTab = (next: AppTab) => {
    setTab(next);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, '', `#${next}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      <header className="site-header no-print">
        <div className="header-inner">
          <button type="button" className="brand" onClick={() => switchTab('guide')}>
            <span className="brand-mark" aria-hidden="true">
              <Zap size={22} color="#E07A33" strokeWidth={2.4} />
            </span>
            <span>
              <div className="brand-title">Electro-Book</div>
              <div className="brand-sub">Справочник электрика и конструктор щитов</div>
            </span>
          </button>

          <nav className="main-nav" aria-label="Основная навигация">
            <button
              type="button"
              className={`nav-tab ${tab === 'guide' ? 'active' : ''}`}
              onClick={() => switchTab('guide')}
            >
              <BookOpen size={15} />
              Справочник
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'builder' ? 'active' : ''}`}
              onClick={() => switchTab('builder')}
            >
              <Cpu size={15} />
              Конструктор щита
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'calculators' ? 'active' : ''}`}
              onClick={() => switchTab('calculators')}
            >
              <Calculator size={15} />
              Калькуляторы
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'smarthome' ? 'active' : ''}`}
              onClick={() => switchTab('smarthome')}
            >
              <Home size={15} />
              Умный дом
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'diagnostics' ? 'active' : ''}`}
              onClick={() => switchTab('diagnostics')}
            >
              <Stethoscope size={15} />
              Диагност и чеклисты
            </button>
          </nav>

          <div className="header-actions">
            <span className={`offline-badge ${isOnline ? '' : 'is-offline'}`} title="Приложение работает офлайн (PWA)">
              {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
              {isOnline ? 'Офлайн PWA' : 'Офлайн'}
            </span>
          </div>
        </div>
      </header>

      <main className="main-container">
        {tab === 'guide' && (
          <KnowledgeBase
            onOpenBuilder={() => switchTab('builder')}
            onOpenCalculators={() => switchTab('calculators')}
          />
        )}
        {tab === 'builder' && <ShieldBuilder />}
        {tab === 'calculators' && <Calculators />}
        {tab === 'smarthome' && <SmartHomeSection />}
        {tab === 'diagnostics' && <DiagnosticsSection />}
      </main>

      <footer className="site-footer no-print">
        <div className="footer-inner">
          <div>
            <strong>Electro-Book</strong> · Персональный справочник по ПУЭ-7, ГОСТ 29322-2014 и ГОСТ 33542-2015.
            Всегда отключайте ввод и проверяйте отсутствие напряжения перед работами в щите!
          </div>
          <div>
            <a href="https://github.com/standhaftsohnsergius/Electro-Book" target="_blank" rel="noreferrer">
              GitHub Repository
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
