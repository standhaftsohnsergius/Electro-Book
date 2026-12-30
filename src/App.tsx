import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Calculator,
  Cpu,
  Home,
  Moon,
  Stethoscope,
  Sun,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { AppTab } from './types/electrical';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ChunkErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
          <h2 style={{ fontSize: '1.15rem', marginBottom: 8 }}>Не удалось загрузить раздел</h2>
          <p style={{ color: 'var(--ink-secondary)', marginBottom: 16, fontSize: '0.9rem' }}>
            Возможно, приложение обновилось или пропало соединение при загрузке модуля.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Обновить страницу
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const KnowledgeBase = lazy(() =>
  import('./components/KnowledgeBase').then((m) => ({ default: m.KnowledgeBase })),
);
const ShieldBuilder = lazy(() =>
  import('./components/ShieldBuilder').then((m) => ({ default: m.ShieldBuilder })),
);
const Calculators = lazy(() =>
  import('./components/Calculators').then((m) => ({ default: m.Calculators })),
);
const SmartHomeSection = lazy(() =>
  import('./components/SmartHomeSection').then((m) => ({ default: m.SmartHomeSection })),
);
const DiagnosticsSection = lazy(() =>
  import('./components/DiagnosticsSection').then((m) => ({ default: m.DiagnosticsSection })),
);

const VALID_TABS: AppTab[] = ['guide', 'builder', 'calculators', 'smarthome', 'diagnostics'];
const THEME_STORAGE_KEY = 'electro-book:theme:v1';

type ThemeMode = 'light' | 'dark';

function readTabFromHash(): AppTab {
  const cleanHash = window.location.hash.replace(/^#/, '').split('?')[0] as AppTab;
  return VALID_TABS.includes(cleanHash) ? cleanHash : 'guide';
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function App() {
  const [tab, setTab] = useState<AppTab>(readTabFromHash);
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0f1722' : '#1e2d3d');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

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
    if (window.location.hash.split('?')[0] !== `#${next}`) {
      window.history.pushState(null, '', `#${next}`);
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
              <span className="brand-title">Electro-Book</span>
              <span className="brand-sub">Справочник электрика и конструктор щитов</span>
            </span>
          </button>

          <nav className="main-nav" aria-label="Основная навигация">
            <button
              type="button"
              className={`nav-tab ${tab === 'guide' ? 'active' : ''}`}
              aria-current={tab === 'guide' ? 'page' : undefined}
              onClick={() => switchTab('guide')}
            >
              <BookOpen size={15} />
              Справочник
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'builder' ? 'active' : ''}`}
              aria-current={tab === 'builder' ? 'page' : undefined}
              onClick={() => switchTab('builder')}
            >
              <Cpu size={15} />
              Конструктор щита
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'calculators' ? 'active' : ''}`}
              aria-current={tab === 'calculators' ? 'page' : undefined}
              onClick={() => switchTab('calculators')}
            >
              <Calculator size={15} />
              Калькуляторы
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'smarthome' ? 'active' : ''}`}
              aria-current={tab === 'smarthome' ? 'page' : undefined}
              onClick={() => switchTab('smarthome')}
            >
              <Home size={15} />
              Умный дом
            </button>
            <button
              type="button"
              className={`nav-tab ${tab === 'diagnostics' ? 'active' : ''}`}
              aria-current={tab === 'diagnostics' ? 'page' : undefined}
              onClick={() => switchTab('diagnostics')}
            >
              <Stethoscope size={15} />
              Диагност и чеклисты
            </button>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-icon btn-sm"
              aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему (Щитовая)'}
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема «Щитовая»'}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <span className={`offline-badge ${isOnline ? '' : 'is-offline'}`} title="Приложение работает офлайн (PWA)">
              {isOnline ? <Wifi size={13} /> : <WifiOff size={13} />}
              {isOnline ? 'Офлайн PWA' : 'Офлайн'}
            </span>
          </div>
        </div>
      </header>

      <main className="main-container">
        <ChunkErrorBoundary>
          <Suspense
            fallback={
              <div className="card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--ink-muted)' }}>
                Загрузка раздела...
              </div>
            }
          >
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
          </Suspense>
        </ChunkErrorBoundary>
      </main>

      <footer className="site-footer no-print">
        <div className="footer-inner">
          <div>
            <strong>Electro-Book v2.0</strong> · Персональный справочник по ПУЭ-7, ГОСТ 29322-2014 и ГОСТ 33542-2015.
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
