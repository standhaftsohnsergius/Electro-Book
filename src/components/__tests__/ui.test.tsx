// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Calculators } from '../Calculators';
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

  it('switches across Calculators tabs including new v2.0 calculators', () => {
    const { root, container: el } = mount(<Calculators />);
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
});
