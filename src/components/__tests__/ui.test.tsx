// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Calculators } from '../Calculators';
import { KnowledgeBase } from '../KnowledgeBase';
import { ShieldBuilder } from '../ShieldBuilder';

// Enable React 19 act() warning suppression in jsdom
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement | null = null;

function mount(element: React.ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return { root, container };
}

afterEach(() => {
  if (container) {
    container.remove();
    container = null;
  }
  localStorage.clear();
});

describe('UI component & accessibility checks', () => {
  it('renders ShieldBuilder with ZERO nested interactive buttons and working sub-views', () => {
    const { root, container: el } = mount(<ShieldBuilder />);
    const nested = el.querySelectorAll('button button, [role="button"] button, button [role="button"]');
    expect(nested.length).toBe(0);

    // Switch to Single-Line Diagram
    const sldBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Однолинейная схема'),
    );
    expect(sldBtn).toBeDefined();
    act(() => {
      sldBtn!.click();
    });
    expect(el.querySelector('svg[role="img"]')).not.toBeNull();

    // Switch to Door Schedule
    const schedBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Табличка на дверцу'),
    );
    expect(schedBtn).toBeDefined();
    act(() => {
      schedBtn!.click();
    });
    expect(el.querySelectorAll('.door-schedule-table tbody tr').length).toBeGreaterThan(5);

    act(() => {
      root.unmount();
    });
  });

  it('supports Undo/Redo after changing shield name', () => {
    const { root, container: el } = mount(<ShieldBuilder />);
    const nameInput = el.querySelector('#shield-name') as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    const originalName = nameInput.value;

    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      nativeSetter.call(nameInput, 'Тестовый щит');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect((el.querySelector('#shield-name') as HTMLInputElement).value).toBe('Тестовый щит');

    const undoBtn = el.querySelector('button[aria-label="Отменить действие"]') as HTMLButtonElement;
    expect(undoBtn.disabled).toBe(false);
    act(() => {
      undoBtn.click();
    });
    expect((el.querySelector('#shield-name') as HTMLInputElement).value).toBe(originalName);

    const redoBtn = el.querySelector('button[aria-label="Повторить действие"]') as HTMLButtonElement;
    expect(redoBtn.disabled).toBe(false);
    act(() => {
      redoBtn.click();
    });
    expect((el.querySelector('#shield-name') as HTMLInputElement).value).toBe('Тестовый щит');

    act(() => {
      root.unmount();
    });
  });

  it('switches across Calculators tabs including new v2.0 calculators and shows guide + symbol legend', () => {
    const { root, container: el } = mount(<Calculators />);
    expect(el.textContent).toContain('Как работать с калькуляторами');
    expect(el.textContent).toContain('ΔU');
    expect(el.textContent).toContain('cos φ');
    const tabLabels = ['Резерв / АВР', 'Тёплый пол', 'EV-зарядка', 'Стабилизатор', 'Ток КЗ (B/C/D)', 'Гофра и Свет'];
    for (const label of tabLabels) {
      const btn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
      expect(btn, `Tab ${label} missing`).toBeDefined();
      act(() => {
        btn!.click();
      });
      expect(el.textContent?.length).toBeGreaterThan(200);
    }

    act(() => {
      root.unmount();
    });
  });

  it('selects neighboring DIN modules even when clicking label or footer tags and shows role help + note + legend', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // Verify usage guide and compact legend render
    expect(el.textContent).toContain('Как пользоваться конструктором DIN-щитов');
    expect(el.textContent).toContain('Легенда терминов и сокращений');

    const findModule = (label: string) =>
      Array.from(el.querySelectorAll('.din-module')).find((d) =>
        d.querySelector('.din-label-text')?.textContent?.trim() === label,
      )!;

    // 1. Select РН фаза L2
    const vr2 = findModule('РН фаза L2');
    expect(vr2).toBeDefined();
    act(() => {
      (vr2.querySelector('.din-label-text') as HTMLElement).click();
    });
    expect(el.querySelector('.inspector-panel h3')?.textContent).toBe('РН фаза L2');
    expect(el.querySelector('.inspector-role-box')?.textContent).toContain('Реле напряжения');

    // 2. Click bottom label of neighboring ЭМ 3Ф (HA)
    const meter = findModule('ЭМ 3Ф (HA)');
    expect(meter).toBeDefined();
    act(() => {
      (meter.querySelector('.din-label-text') as HTMLElement).click();
    });
    expect(el.querySelector('.inspector-panel h3')?.textContent).toBe('ЭМ 3Ф (HA)');
    expect(el.querySelector('.inspector-role-box')?.textContent).toContain('Энергомонитор');
    expect((el.querySelector('#mod-note') as HTMLTextAreaElement).value).toContain('Shelly');

    // 3. Click footer tag of Кросс-модуль 4×7
    const cross = findModule('Кросс-модуль 4×7');
    expect(cross).toBeDefined();
    act(() => {
      (cross.querySelector('.din-footer-tags') as HTMLElement).click();
    });
    expect(el.querySelector('.inspector-panel h3')?.textContent).toBe('Кросс-модуль 4×7');
    expect(el.querySelector('.inspector-role-box')?.textContent).toContain('Распределительный блок');

    // Confirm zero nested buttons still holds
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('renders comprehensive earthing guide with all 5 systems and apartment-without-PE warnings & SVG', () => {
    const { root, container: el } = mount(
      <KnowledgeBase onOpenBuilder={() => undefined} onOpenCalculators={() => undefined} />,
    );

    const earthingNav = Array.from(el.querySelectorAll('.kb-nav-item')).find((b) =>
      b.textContent?.includes('Заземление: дом и квартира'),
    ) as HTMLButtonElement;
    expect(earthingNav).toBeDefined();
    act(() => {
      earthingNav.click();
    });

    // All 5 earthing systems in comparison table
    for (const code of ['TN-C', 'TN-C-S', 'TN-S', 'TT', 'IT']) {
      expect(el.textContent).toContain(code);
    }

    // Old apartment without PE scenario (default active)
    expect(el.textContent).toContain('перемычка N → PE');
    expect(el.textContent).toContain('земля на трубы');
    expect(el.querySelector('svg[role="img"]')).not.toBeNull();

    // Switch through remaining scenario tabs
    for (const tab of ['Частный дом: новая ВЛ', 'Дача / старая ВЛ', 'Квартира: новостройка']) {
      const btn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes(tab));
      expect(btn).toBeDefined();
      act(() => {
        btn!.click();
      });
      expect(el.querySelector('svg[role="img"]')).not.toBeNull();
    }

    // Visual Earthing Atlas: verify all 5 tabs, SVGs, and key GOST/PUE markers
    const atlasTabs: [string, string][] = [
      ['1. Деление PEN (TN-C-S)', 'РБП-95'],
      ['2. Подключение TT', 'Rа × IΔn ≤ 50 В'],
      ['3. Контур в грунте', '0,7–0,8 м'],
      ['4. СУП дома и ДСУП ванной', 'КУП'],
      ['5. Проверка и настройка Rз', 'ИС-10'],
    ];
    for (const [tabLabel, expectedMarker] of atlasTabs) {
      const tabBtn = Array.from(el.querySelectorAll('button[role="tab"]')).find((b) =>
        b.textContent?.includes(tabLabel),
      ) as HTMLButtonElement | undefined;
      expect(tabBtn, `Missing atlas tab ${tabLabel}`).toBeDefined();
      act(() => {
        tabBtn!.click();
      });
      expect(tabBtn!.getAttribute('aria-selected')).toBe('true');
      expect(el.textContent).toContain(expectedMarker);
      expect(el.querySelectorAll('svg[role="img"]').length).toBeGreaterThanOrEqual(2);
    }
    expect(el.querySelectorAll('.earthing-target-card').length).toBe(5);
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    // Cross-link from earthing jumps straight into the new УЗИП / Грозозащита chapter
    const openSpdBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Открыть полный раздел «УЗИП / Грозозащита»'),
    ) as HTMLButtonElement | undefined;
    expect(openSpdBtn).toBeDefined();
    act(() => {
      openSpdBtn!.click();
    });
    expect(el.textContent).toContain('ГОСТ IEC 61643-11-2013');

    act(() => {
      root.unmount();
    });
  });

  it('renders dedicated SPD (УЗИП/ОПН) chapter, matches typo search "изип", and switches all 4 scenarios and 4 SVG diagrams', () => {
    const { root, container: el } = mount(
      <KnowledgeBase onOpenBuilder={() => undefined} onOpenCalculators={() => undefined} />,
    );

    // Typo-tolerant search: "изип" should match the УЗИП / Грозозащита chapter
    const searchInput = el.querySelector('input[type="search"]') as HTMLInputElement;
    expect(searchInput).not.toBeNull();
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      nativeSetter.call(searchInput, 'изип');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const matchedNav = Array.from(el.querySelectorAll('.kb-nav-item')).find((b) =>
      b.textContent?.includes('УЗИП / Грозозащита'),
    ) as HTMLButtonElement | undefined;
    expect(matchedNav).toBeDefined();

    // Clear search and click chapter explicitly
    act(() => {
      nativeSetter.call(searchInput, '');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const spdNav = Array.from(el.querySelectorAll('.kb-nav-item')).find((b) =>
      b.textContent?.includes('УЗИП / Грозозащита'),
    ) as HTMLButtonElement;
    act(() => {
      spdNav.click();
    });

    // Verify all 4 scenario tabs
    const scenarios: [string, string][] = [
      ['Дом: СИП / ВЛ (TN-C-S)', 'Обязательно T1+T2'],
      ['Дача / старая ВЛ (TT)', 'СТРОГО схема 3+1'],
      ['Дом: кабель под землёй', 'Обычно хватает T2'],
      ['Квартира (новостройка vs старый фонд)', 'УЗИП ЗАПРЕЩЁН'],
    ];
    for (const [label, expected] of scenarios) {
      const btn = Array.from(el.querySelectorAll('button[role="tab"]')).find((b) =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement | undefined;
      expect(btn, `Missing SPD scenario tab ${label}`).toBeDefined();
      act(() => {
        btn!.click();
      });
      expect(btn!.getAttribute('aria-selected')).toBe('true');
      expect(el.textContent).toContain(expected);
    }

    // Verify all 4 visual atlas SVG tabs and GOST markers
    const atlasTabs: [string, string][] = [
      ['1. Каскад T1 → T2 → T3', '10/350 мкс'],
      ['2. Схемы 4+0 vs 3+1 (TT)', '3+1'],
      ['3. Предохранители gG: приоритет', 'gG'],
      ['4. Правило ≤0,5 м (V-схема)', '0,5 м'],
    ];
    for (const [label, expected] of atlasTabs) {
      const btn = Array.from(el.querySelectorAll('button[role="tab"]')).find((b) =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement | undefined;
      expect(btn, `Missing SPD atlas tab ${label}`).toBeDefined();
      act(() => {
        btn!.click();
      });
      expect(btn!.getAttribute('aria-selected')).toBe('true');
      expect(el.textContent).toContain(expected);
      expect(el.querySelector('svg[role="img"]')).not.toBeNull();
    }

    // Key normative references & zero nested buttons
    expect(el.textContent).toContain('ГОСТ IEC 61643-11-2013');
    expect(el.textContent).toContain('ГОСТ Р 50571.4.44-2019');
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    // Cross-link back to earthing works
    const backBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Вернуться к разделу «Заземление'),
    ) as HTMLButtonElement | undefined;
    expect(backBtn).toBeDefined();
    act(() => {
      backBtn!.click();
    });
    expect(el.textContent).toContain('перемычка N → PE');

    act(() => {
      root.unmount();
    });
  });

  it('opens and closes ShareShieldModal via Escape and backdrop click, and keeps mobile bar free of nested buttons', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // Mobile quick-control bar should be present when a module is selected (default has first module selected or click one)
    const firstMod = el.querySelector('.din-module .din-label-text') as HTMLElement | null;
    expect(firstMod).not.toBeNull();
    act(() => {
      firstMod!.click();
    });
    expect(el.querySelector('.mobile-selected-bar')).not.toBeNull();
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    const openShareModal = () => {
      const shareBtn = Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('QR / Ссылка'),
      );
      expect(shareBtn).toBeDefined();
      act(() => {
        shareBtn!.click();
      });
    };

    // 1. Open and close via Escape
    openShareModal();
    expect(el.querySelector('.modal-backdrop')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(el.querySelector('.modal-backdrop')).toBeNull();

    // 2. Open and close via backdrop click (clicking inside card should keep it open)
    openShareModal();
    const card = el.querySelector('.modal-card') as HTMLElement;
    expect(card).not.toBeNull();
    act(() => {
      card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(el.querySelector('.modal-backdrop')).not.toBeNull();

    const backdrop = el.querySelector('.modal-backdrop') as HTMLElement;
    act(() => {
      backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(el.querySelector('.modal-backdrop')).toBeNull();

    act(() => {
      root.unmount();
    });
  });

  it('adds a 2P MCB from the palette, displays 2P · L+N badge, exposes pole selector, and keeps zero nested buttons', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    const add2pBtn = Array.from(el.querySelectorAll('.palette-item')).find((b) =>
      b.textContent?.includes('Автомат 2P (АВ)'),
    ) as HTMLButtonElement;
    expect(add2pBtn).toBeDefined();

    act(() => {
      add2pBtn.click();
    });

    // Newly added 2P MCB should be selected and show 2P · L+N on the DIN rail
    const selected = el.querySelector('.din-module.selected');
    expect(selected).not.toBeNull();
    expect(selected?.textContent).toContain('2P · L+N');
    expect(selected?.querySelector('.din-lever.wide-2p')).not.toBeNull();

    // Inspector exposes explicit pole selector
    const polesSelect = el.querySelector('#mcb-poles') as HTMLSelectElement;
    expect(polesSelect).not.toBeNull();
    expect(polesSelect.value).toBe('2');

    // Switch to 1P and confirm subtag disappears & lever narrows
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      nativeSetter.call(polesSelect, '1');
      polesSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(el.querySelector('.din-module.selected')?.textContent).not.toContain('2P · L+N');
    expect(el.querySelector('.din-module.selected .din-lever.wide-2p')).toBeNull();

    // Switch to 3P and confirm phase syncs to 3P and 3P subtag renders
    act(() => {
      nativeSetter.call(polesSelect, '3');
      polesSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(el.querySelector('.din-module.selected')?.textContent).toContain('3P · 3L');
    expect(el.querySelector('.din-module.selected .din-lever.wide-3p')).not.toBeNull();

    // Confirm zero nested buttons
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('adds 3P and 4P MCBs in 3-phase shields and disables them in 1-phase shields', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    const getBtn = (label: string) =>
      Array.from(el.querySelectorAll('.palette-item')).find((b) =>
        b.textContent?.includes(label),
      ) as HTMLButtonElement;

    const btn3p = getBtn('Автомат 3P (АВ)');
    const btn4p = getBtn('Автомат 4P (АВ)');
    expect(btn3p).toBeDefined();
    expect(btn4p).toBeDefined();
    expect(btn3p.disabled).toBe(false);
    expect(btn4p.disabled).toBe(false);

    act(() => {
      btn3p.click();
    });
    expect(el.querySelector('.din-module.selected')?.textContent).toContain('3P · 3L');

    act(() => {
      btn4p.click();
    });
    expect(el.querySelector('.din-module.selected')?.textContent).toContain('4P · 3L+N');

    // Switch shield to 1-phase and confirm 3P/4P buttons are disabled
    const phasesSelect = el.querySelector('#shield-phases') as HTMLSelectElement;
    if (phasesSelect) {
      const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
      act(() => {
        nativeSetter.call(phasesSelect, '1');
        phasesSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(getBtn('Автомат 3P (АВ)').disabled).toBe(true);
      expect(getBtn('Автомат 4P (АВ)').disabled).toBe(true);
    }

    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);
    act(() => {
      root.unmount();
    });
  });

  it('opens cleanly in realistic DIN-rail mode, toggles opt-in Проводка option with classic busbars, clipPath ghost layer, Соединения tab, live sim, TEST button, and Trainer with zero nested buttons', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // 1. Default load is clean realistic panel (wiringMode === false)
    expect(el.querySelector('.busbar-pe')).not.toBeNull();
    expect(el.querySelector('.busbar-n')).not.toBeNull();
    expect(el.querySelector('.wiring-drawer-card')).toBeNull();
    expect(el.querySelectorAll('.din-term-pin').length).toBe(0);
    expect(el.querySelector('.din-wires-front')).toBeNull();

    // 2. Confirm strictly ONE "Проводка" toggle button (in the status bar, NOT in .pill-bar)
    expect(
      Array.from(el.querySelectorAll('.pill-bar .pill-btn')).some((b) =>
        b.textContent?.includes('Проводка'),
      ),
    ).toBe(false);
    const wiringToggles = el.querySelectorAll('[data-testid="toggle-rail-wiring"]');
    expect(wiringToggles.length).toBe(1);
    const otherWiringBtns = Array.from(el.querySelectorAll('button')).filter(
      (b) => b.dataset.testid !== 'toggle-rail-wiring' && b.textContent?.trim() === 'Проводка',
    );
    expect(otherWiringBtns.length).toBe(0);
    const wiringToggle = wiringToggles[0] as HTMLButtonElement;
    act(() => {
      wiringToggle.click();
    });

    expect(el.querySelector('.wiring-drawer-card')).not.toBeNull();
    expect(el.querySelector('.busbar-pe')).not.toBeNull();
    expect(el.querySelector('.busbar-n')).not.toBeNull();
    expect(el.querySelectorAll('.busbar-screw-pin').length).toBeGreaterThan(3);

    // 3. Run Auto-wiring and verify clipPath + SVG mask text-shield behind-device Ghost Path layer
    const autoBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Авторазводка по схеме'),
    ) as HTMLButtonElement;
    expect(autoBtn).toBeDefined();
    act(() => {
      autoBtn.click();
    });

    expect(el.querySelectorAll('.din-term-pin').length).toBeGreaterThan(10);
    expect(el.querySelector('.din-wires-back')).not.toBeNull();
    expect(el.querySelector('.din-wires-front clipPath')).not.toBeNull();
    expect(el.querySelector('.din-wires-front mask')).not.toBeNull();
    expect(el.querySelector('.din-ghost-layer')).not.toBeNull();
    expect(el.querySelectorAll('.din-wire-stub-hit').length).toBeGreaterThan(5);

    // 4. Switch Inspector to "Соединения" tab (validation, quick-connect, wire list)
    const connTab = Array.from(el.querySelectorAll('.inspector-tab-switch button')).find((b) =>
      b.textContent?.includes('Соединения'),
    ) as HTMLButtonElement;
    expect(connTab).toBeDefined();
    act(() => {
      connTab.click();
    });
    expect(el.textContent).toContain('критических ошибок нет');
    expect(el.querySelector('#quick-from')).not.toBeNull();
    expect(el.querySelector('#quick-to')).not.toBeNull();

    // Select a wire and edit its section in .wire-inspector-card
    const wirePick = el.querySelector('.inspector-panel .wiring-list-pick') as HTMLButtonElement | null;
    expect(wirePick).not.toBeNull();
    act(() => {
      wirePick!.click();
    });
    expect(el.querySelector('.wire-inspector-card')).not.toBeNull();
    const secSel = el.querySelector('#rail-wire-section') as HTMLSelectElement;
    expect(secSel).not.toBeNull();
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      nativeSetter.call(secSel, '10');
      secSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(secSel.value).toBe('10');

    // 5. Activate Live Current simulator and test RCD TEST button
    const simBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Живой ток'),
    ) as HTMLButtonElement;
    expect(simBtn).toBeDefined();
    act(() => {
      simBtn.click();
    });
    expect(el.querySelector('.sim-control-strip')).not.toBeNull();

    const testBtn = el.querySelector('button.din-test-btn') as HTMLButtonElement | null;
    expect(testBtn).not.toBeNull();
    act(() => {
      testBtn!.click();
    });
    expect(el.textContent).toContain('Кнопка TEST');

    // 6. Open Trainer mode and return to user shield
    const trainerBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Тренажёр'),
    ) as HTMLButtonElement;
    expect(trainerBtn).toBeDefined();
    act(() => {
      trainerBtn.click();
    });
    expect(el.querySelector('.challenge-bar')).not.toBeNull();

    const exitBtn = Array.from(el.querySelectorAll('.challenge-bar button')).find((b) =>
      b.textContent?.includes('Вернуться к моему щиту'),
    ) as HTMLButtonElement;
    expect(exitBtn).toBeDefined();
    act(() => {
      exitBtn.click();
    });
    expect(el.querySelector('.challenge-bar')).toBeNull();

    // 7. Toggle "Проводка" OFF again -> clean realistic panel returns
    act(() => {
      wiringToggle.click();
    });
    expect(el.querySelector('.wiring-drawer-card')).toBeNull();
    expect(el.querySelector('.din-wires-front')).toBeNull();
    expect(el.querySelector('.busbar-pe')).not.toBeNull();

    // Confirm zero nested interactive buttons across all states
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('renders physically separated isolated N-busbars, selects PE/N/incomer with PUE descriptions, jumps to parent RCD, and has zero nested buttons', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // 1. Default 3-phase preset renders N0 + 4 isolated RCD N-busbar cells separated by insulator divider
    expect(el.querySelectorAll('.busbar-n-cell').length).toBe(5);
    expect(el.querySelector('.busbar-n-divider')).not.toBeNull();

    // 2. Selecting PE busbar displays its PUE description in inspector
    const peBtn = el.querySelector('.busbar-pe .busbar-select-btn') as HTMLButtonElement;
    expect(peBtn).not.toBeNull();
    act(() => {
      peBtn.click();
    });
    expect(el.querySelector('.bus-inspector-card h3')?.textContent).toContain('Шина PE');
    expect(el.querySelector('.bus-inspector-card')?.textContent).toContain('ПУЭ');

    // 3. Selecting isolated RCD N2 busbar displays isolation warning, protected lines, and RCD jump button
    const n2Btn = Array.from(el.querySelectorAll('.busbar-n-cell .busbar-select-btn')).find((b) =>
      b.getAttribute('aria-label')?.includes('N2'),
    ) as HTMLButtonElement;
    expect(n2Btn).toBeDefined();
    act(() => {
      n2Btn.click();
    });
    const inspectorText = el.querySelector('.bus-inspector-card')?.textContent ?? '';
    expect(inspectorText).toContain('Шина N2');
    expect(inspectorText).toContain('изолирован');
    expect(inspectorText).toContain('ПУЭ п. 7.1.73');
    expect(inspectorText).toContain('Линии под этой шиной');

    // Jump to parent RCD selects that RCD module in the inspector
    const jumpBtn = Array.from(el.querySelectorAll('.bus-inspector-card button')).find((b) =>
      b.textContent?.includes('Перейти к УЗО'),
    ) as HTMLButtonElement;
    expect(jumpBtn).toBeDefined();
    act(() => {
      jumpBtn.click();
    });
    expect(el.querySelector('.bus-inspector-card')).toBeNull();
    expect(el.querySelector('.inspector-panel h3')?.textContent).toContain('УЗО');

    // 4. Enable wiring mode and verify incomer busbar is selectable with its description
    const wiringToggle = el.querySelector('[data-testid="toggle-rail-wiring"]') as HTMLButtonElement;
    act(() => {
      wiringToggle.click();
    });
    const incBtn = el.querySelector('.busbar-incomer .busbar-select-btn') as HTMLButtonElement;
    expect(incBtn).not.toBeNull();
    act(() => {
      incBtn.click();
    });
    expect(el.querySelector('.bus-inspector-card h3')?.textContent).toContain('Вводная линия');

    // Zero nested interactive buttons anywhere
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('transfers RCD neutrals into a 4xN cross-module from N0 inspector, hides N1..N4 top bars, updates slot map & size, and keeps zero nested buttons', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // Open N0 busbar inspector
    const n0Btn = el.querySelector('.busbar-n-cell.is-main .busbar-select-btn') as HTMLButtonElement;
    expect(n0Btn).not.toBeNull();
    act(() => {
      n0Btn.click();
    });
    expect(el.querySelector('.bus-inspector-card')?.textContent).toContain('кросс-модуль 4×N');

    const moveBtn = Array.from(el.querySelectorAll('.bus-inspector-card button')).find((b) =>
      b.textContent?.includes('Перенести нули УЗО в кросс-модуль 4×N'),
    ) as HTMLButtonElement;
    expect(moveBtn).toBeDefined();
    act(() => {
      moveBtn.click();
    });

    // Top N-busbar tray should now show ONLY N0 (all 4 group RCDs moved to 4xN cross-module)
    expect(el.querySelectorAll('.busbar-n-cell').length).toBe(1);
    expect(el.querySelector('.busbar-n-cell .busbar-n-code')?.textContent).toBe('N0');

    // Inspector should now show the new 4xN neutral cross-module with N1..N4 slot map and selectors
    const inspectorText = el.querySelector('.inspector-panel')?.textContent ?? '';
    expect(inspectorText).toContain('Кросс нулей 4×7');
    expect(inspectorText).toContain('N1');
    expect(inspectorText).toContain('N4');
    const holesSelect = el.querySelector('#cross-holes') as HTMLSelectElement;
    expect(holesSelect).not.toBeNull();
    expect(holesSelect.value).toBe('7');

    // Upgrade size 4×7 → 4×11
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!;
    act(() => {
      nativeSetter.call(holesSelect, '11');
      holesSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(el.querySelector('.inspector-panel h3')?.textContent).toContain('4×11');

    // Confirm zero nested interactive buttons
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('performs Undo and Redo in one click each, isolates Trainer mode from localStorage, and escapes SLD cleanly', () => {
    const { root, container: el } = mount(<ShieldBuilder />);

    // 1. Toggle wiring ON and auto-wire (creates 1 undoable change)
    const wiringToggle = el.querySelector('[data-testid="toggle-rail-wiring"]') as HTMLButtonElement;
    act(() => {
      wiringToggle.click();
    });
    const autoBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Авторазводка по схеме'),
    ) as HTMLButtonElement;
    act(() => {
      autoBtn.click();
    });
    expect(el.textContent).toContain('КЗ и ошибок нет ✓');
    const savedBeforeTrainer = localStorage.getItem('electro-book:active-shield:v2');
    expect(savedBeforeTrainer).not.toBeNull();

    // 2. Single-click Undo removes the auto-wiring; single-click Redo restores it
    const undoBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.toLowerCase().includes('отменить') || b.getAttribute('title')?.toLowerCase().includes('отменить'),
    ) as HTMLButtonElement | undefined;
    const redoBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.getAttribute('aria-label')?.toLowerCase().includes('повторить') || b.getAttribute('title')?.toLowerCase().includes('повторить'),
    ) as HTMLButtonElement | undefined;
    expect(undoBtn).toBeDefined();
    expect(redoBtn).toBeDefined();

    act(() => {
      undoBtn!.click();
    });
    expect(el.textContent).toContain('Соединений: 0');

    act(() => {
      redoBtn!.click();
    });
    expect(el.textContent).toContain('КЗ и ошибок нет ✓');

    // 3. Trainer mode disables auto-wire and does NOT overwrite active shield in localStorage
    const trainerBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Тренажёр'),
    ) as HTMLButtonElement;
    act(() => {
      trainerBtn.click();
    });
    const trainerAutoBtn = Array.from(el.querySelectorAll('.wiring-drawer-card button')).find((b) =>
      b.textContent?.includes('Авторазводка по схеме'),
    ) as HTMLButtonElement;
    expect(trainerAutoBtn.disabled).toBe(true);
    expect(localStorage.getItem('electro-book:active-shield:v2')).toBe(savedBeforeTrainer);

    const exitBtn = Array.from(el.querySelectorAll('.challenge-bar button')).find((b) =>
      b.textContent?.includes('Вернуться к моему щиту'),
    ) as HTMLButtonElement;
    act(() => {
      exitBtn.click();
    });

    // 4. SingleLineDiagram must not contain double-escaped &quot; in rendered text
    const sldBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Однолинейная схема'),
    ) as HTMLButtonElement;
    act(() => {
      sldBtn.click();
    });
    const sldSvg = el.querySelector('svg.sld-svg');
    expect(sldSvg).not.toBeNull();
    expect(sldSvg!.textContent).not.toContain('&quot;');
    expect(sldSvg!.textContent).not.toContain('&amp;');

    // Zero nested buttons
    expect(el.querySelectorAll('button button, [role="button"] button, button [role="button"]').length).toBe(0);

    act(() => {
      root.unmount();
    });
  });

  it('offers TN-S earthing option, renders SPD status window without toggle lever, and clears KB search on cross-link', async () => {
    const { KnowledgeBase } = await import('../KnowledgeBase');
    const { root, container: el } = mount(<ShieldBuilder />);

    // 1. #shield-earthing contains TN-S option
    const earthingSel = el.querySelector('#shield-earthing') as HTMLSelectElement | null;
    expect(earthingSel).not.toBeNull();
    expect(Array.from(earthingSel!.options).some((o) => o.value === 'TN-S')).toBe(true);

    // 2. Load pole shield preset -> SPD has .din-spd-indicator and NO .din-lever
    const poleBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Щит на трубостойке') || b.textContent?.includes('Щит учёта'),
    ) as HTMLButtonElement | undefined;
    expect(poleBtn).toBeDefined();
    act(() => {
      poleBtn!.click();
    });
    const spdIndicator = el.querySelector('.din-spd-indicator');
    expect(spdIndicator).not.toBeNull();
    const spdModule = spdIndicator!.closest('.din-module');
    expect(spdModule).not.toBeNull();
    expect(spdModule!.querySelector('.din-lever')).toBeNull();

    act(() => {
      root.unmount();
    });

    // 3. Searching "изип" in KnowledgeBase and clicking cross-link to Заземление clears search query
    const { root: kbRoot, container: kbEl } = mount(
      <KnowledgeBase onOpenBuilder={() => {}} onOpenCalculators={() => {}} />,
    );
    const searchInput = kbEl.querySelector('input[type="search"], input[placeholder*="Поиск"]') as HTMLInputElement | null;
    expect(searchInput).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(searchInput!, 'изип');
      searchInput!.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(searchInput!.value).toBe('изип');
    const earthingLink = Array.from(kbEl.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Вернуться к разделу «Заземление: TN-C-S, TT и контур»'),
    ) as HTMLButtonElement | undefined;
    expect(earthingLink).toBeDefined();
    act(() => {
      earthingLink!.click();
    });
    expect(searchInput!.value).toBe('');
    act(() => {
      kbRoot.unmount();
    });
  });
});
