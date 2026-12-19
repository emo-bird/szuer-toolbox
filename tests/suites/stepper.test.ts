/**
 * 数字步进器（左减右加）的纯计算：上下限、步长、空值回退、浮点误差。
 */
import { assertEqual, describe, it } from '../harness.ts';
import { stepNumber } from '../../src/common/ui/widgets/stepper.ts';

describe('common/ui/widgets/stepper · stepNumber', () => {
  it('默认步长 1：加 / 减', () => {
    assertEqual(stepNumber('3', 1), '4');
    assertEqual(stepNumber('3', -1), '2');
  });

  it('按 step 递增，并可指定上下限', () => {
    assertEqual(stepNumber('5000', 1, { step: 1000 }), '6000');
    assertEqual(stepNumber('5000', -1, { step: 1000 }), '4000');
    assertEqual(stepNumber('8', 1, { step: 1, min: 1, max: 8 }), '8', '到上限不再增加');
    assertEqual(stepNumber('1', -1, { step: 1, min: 1, max: 8 }), '1', '到下限不再减少');
  });

  it('输入框为空时按 fallback / min / 0 起跳', () => {
    assertEqual(stepNumber('', 1, { min: 0, max: 8, step: 1 }), '1');
    assertEqual(stepNumber('', 1, { step: 1000, fallback: 5000 }), '6000');
    assertEqual(stepNumber('', -1, { step: 1, min: 1, max: 8 }), '1', '空值减 1 后被下限夹住');
  });

  it('非数字按回退值计算，小数不产生 0.30000000000000004', () => {
    assertEqual(stepNumber('abc', 1, { fallback: 2 }), '3');
    assertEqual(stepNumber('0.2', 1, { step: 0.1 }), '0.3');
  });
});
