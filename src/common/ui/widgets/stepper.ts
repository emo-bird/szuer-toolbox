/**
 * 数字步进器：左「−」右「＋」，中间是可输入的数值框。
 *
 * 用户要求（2026-12-20）：整个悬浮窗里的步进器统一成**左右两侧步进按钮**，
 * 左减右加；隐藏 `<input type="number">` 自带的上下小箭头（那个在右侧，又小又难点）。
 *
 * 上下限取输入框自己的 `min` / `max`；步长取 `step`（`step="any"` 或没写时按 1 递增）。
 * 空值时按 `placeholder` 里的数字（取不到再按 min / 0）起跳；点击按钮后会派发 `input`
 * 事件，让宿主页面原有的「改了就算脏」逻辑照常生效。
 */

import { el } from '../../utils/dom.ts';

export interface StepBounds {
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** 输入框为空时，点按钮从哪个数起跳（缺省依次取 min / 0） */
  readonly fallback?: number;
}

/** 纯函数：算下一个步进值并夹到上下限内，返回写回输入框的字符串。 */
export function stepNumber(raw: string, direction: -1 | 1, bounds: StepBounds = {}): string {
  const step = bounds.step !== undefined && Number.isFinite(bounds.step) && bounds.step > 0 ? bounds.step : 1;
  const trimmed = raw.trim();
  const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
  const base = Number.isFinite(parsed) ? parsed : (bounds.fallback ?? bounds.min ?? 0);
  let next = base + direction * step;
  // 先消掉浮点误差（0.1 + 0.2 之类），再夹边界
  next = Math.round(next * 1e6) / 1e6;
  if (bounds.min !== undefined) next = Math.max(bounds.min, next);
  if (bounds.max !== undefined) next = Math.min(bounds.max, next);
  return String(next);
}

function numberAttr(input: HTMLInputElement, name: string): number | undefined {
  const raw = input.getAttribute(name);
  if (raw === null || raw.trim() === '' || raw === 'any') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export interface StepperOptions {
  /** 点按钮改完值之后调用（在 input 事件之后） */
  readonly onStep?: () => void;
}

const syncFns = new WeakMap<HTMLInputElement, () => void>();

/**
 * 代码里改了输入框的 `value`（例如加载配置）后，调用它刷新按钮的禁用状态。
 * 输入框自己触发的 input/change 事件已经会刷新，不需要额外调用。
 */
export function syncStepper(input: HTMLInputElement): void {
  syncFns.get(input)?.();
}

/** 把一个已有的 `<input type="number">` 包成「− [输入框] ＋」，返回外层容器。 */
export function attachStepper(input: HTMLInputElement, options: StepperOptions = {}): HTMLElement {
  const minus = el('button', {
    class: 'sztb-stepper-btn',
    text: '−',
    attrs: { type: 'button', 'aria-label': '减少', title: '减少' },
  });
  const plus = el('button', {
    class: 'sztb-stepper-btn',
    text: '＋',
    attrs: { type: 'button', 'aria-label': '增加', title: '增加' },
  });
  input.classList.add('sztb-stepper-input');
  const wrap = el('div', { class: 'sztb-stepper' }, minus, input, plus);

  function bounds(): StepBounds {
    const placeholder = input.getAttribute('placeholder');
    const placeholderText = placeholder === null ? '' : placeholder.trim();
    const fallback = placeholderText !== '' && Number.isFinite(Number(placeholderText))
      ? Number(placeholderText)
      : undefined;
    return {
      ...(numberAttr(input, 'min') !== undefined ? { min: numberAttr(input, 'min') } : {}),
      ...(numberAttr(input, 'max') !== undefined ? { max: numberAttr(input, 'max') } : {}),
      ...(numberAttr(input, 'step') !== undefined ? { step: numberAttr(input, 'step') } : {}),
      ...(fallback !== undefined ? { fallback } : {}),
    };
  }

  function syncDisabled(): void {
    const currentText = input.value.trim();
    const current = currentText === '' ? Number.NaN : Number(currentText);
    const min = numberAttr(input, 'min');
    const max = numberAttr(input, 'max');
    minus.disabled = input.disabled || (Number.isFinite(current) && min !== undefined && current <= min);
    plus.disabled = input.disabled || (Number.isFinite(current) && max !== undefined && current >= max);
  }

  function bump(direction: -1 | 1): void {
    if (input.disabled) return;
    const b = bounds();
    const next = stepNumber(input.value, direction, b);
    if (next === input.value) {
      syncDisabled();
      return;
    }
    input.value = next;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    options.onStep?.();
    syncDisabled();
  }

  minus.addEventListener('click', () => bump(-1));
  plus.addEventListener('click', () => bump(1));
  input.addEventListener('input', syncDisabled);
  input.addEventListener('change', syncDisabled);
  syncFns.set(input, syncDisabled);
  syncDisabled();
  return wrap;
}
