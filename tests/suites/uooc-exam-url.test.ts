/**
 * UOOC 测验地址识别（用户 2026-12-20 反馈：`/home/exam/<tid>` 的独立考试页提示
 * 「请先打开一个测验。」）。
 *
 * 三种地址形状都要认：
 *   - iframe 里的 `/exam/<tid>`（旧版学习页）
 *   - `/exam/paper?cid=…&tid=…`
 *   - 顶层文档的 `/home/exam/<tid>`（考前说明填完、开始考试后题目直接渲染在顶层）
 */
import { assertEqual, describe, it } from '../harness.ts';
import { isStandaloneQuizPage, preExamNoticeOpen, quizTidOnPage } from '../../src/sites/uooc/ai/index.ts';

function withPage(href: string, frames: readonly string[], fn: () => void): void {
  const g = globalThis as Record<string, unknown>;
  const oldLocation = Object.getOwnPropertyDescriptor(g, 'location');
  const oldDocument = Object.getOwnPropertyDescriptor(g, 'document');
  const u = new URL(href);
  Object.defineProperty(g, 'location', { value: { href, pathname: u.pathname }, configurable: true });
  Object.defineProperty(g, 'document', {
    value: {
      URL: href,
      querySelectorAll: (sel: string) => sel === 'iframe'
        ? frames.map((src) => ({ getAttribute: (name: string) => name === 'src' ? src : null }))
        : [],
    },
    configurable: true,
  });
  try {
    fn();
  } finally {
    if (oldLocation === undefined) delete g['location'];
    else Object.defineProperty(g, 'location', oldLocation);
    if (oldDocument === undefined) delete g['document'];
    else Object.defineProperty(g, 'document', oldDocument);
  }
}

describe('uooc/ai · 测验地址识别', () => {
  it('旧版学习页里的 `/exam/<tid>` iframe 仍能读出 tid，且学习页本身不算独立试卷页', () => {
    withPage('https://www.uooc.net.cn/home/learn/index#/2042342697/1/1/1629578551', ['/exam/983779533'], () => {
      assertEqual(quizTidOnPage(), '983779533', '应从 iframe 的 src 里读出 tid');
      assertEqual(isStandaloneQuizPage(), false, '学习页不是独立试卷页');
    });
  });

  it('顶层 `/exam/<tid>` 与 `/exam/paper?...&tid=...` 照旧可用', () => {
    withPage('https://www.uooc.net.cn/exam/123456', [], () => {
      assertEqual(quizTidOnPage(), '123456');
      assertEqual(isStandaloneQuizPage(), true);
    });
    withPage('https://www.uooc.net.cn/exam/paper?cid=2042342697&tid=736720049', [], () => {
      assertEqual(quizTidOnPage(), '736720049');
      assertEqual(isStandaloneQuizPage(), true);
    });
  });

  it('独立考试页 `/home/exam/<tid>` 能读出 tid，并算独立试卷页（顶层文档）', () => {
    withPage('https://www.uooc.net.cn/home/exam/2131818874', [], () => {
      assertEqual(quizTidOnPage(), '2131818874', '应从 /home/exam/<tid> 读出 tid');
      assertEqual(isStandaloneQuizPage(), true, '独立考试页应按独立试卷页处理');
    });
    withPage('https://www.uooc.net.cn/home/exam/2131818874/?x=1#anchor1', [], () => {
      assertEqual(quizTidOnPage(), '2131818874', '带尾斜杠 / 查询 / hash 也要认');
    });
  });

  it('非测验页、数字不完整的地址不硬凑', () => {
    withPage('https://www.uooc.net.cn/home/learn/index', [], () => {
      assertEqual(quizTidOnPage(), null);
      assertEqual(isStandaloneQuizPage(), false);
    });
    withPage('https://www.uooc.net.cn/home/exam/abc', [], () => {
      assertEqual(quizTidOnPage(), null);
      assertEqual(isStandaloneQuizPage(), false);
    });
  });
});

describe('uooc/ai · 考前说明层识别', () => {
  const g = globalThis as Record<string, unknown>;
  const oldDocument = Object.getOwnPropertyDescriptor(g, 'document');
  it('只有 #commentDialog 被挂进 layui 层时才认为考前说明还开着', () => {
    Object.defineProperty(g, 'document', {
      value: { querySelector: () => ({ closest: (sel: string) => sel === '.layui-layer' ? {} : null }) },
      configurable: true,
    });
    try {
      assertEqual(preExamNoticeOpen(), true);
    } finally {
      if (oldDocument === undefined) delete g['document'];
      else Object.defineProperty(g, 'document', oldDocument);
    }
    Object.defineProperty(g, 'document', {
      value: { querySelector: () => ({ closest: () => null }) },
      configurable: true,
    });
    try {
      assertEqual(preExamNoticeOpen(), false, '页面已开始考试、说明层收起后应为 false');
    } finally {
      if (oldDocument === undefined) delete g['document'];
      else Object.defineProperty(g, 'document', oldDocument);
    }
  });
});
