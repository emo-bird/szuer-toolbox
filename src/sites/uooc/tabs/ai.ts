/**
 * UOOC 的【AI 作答】标签页。
 *
 * 2026-12-20 用户要求：「模型配置」编辑器整体迁到【全局设置】标签页，
 * 本页原位置改成一个**下拉框**选择用哪个方案；【作答策略】仍留在本页。
 * 选中的方案不可用（缺接口地址 / 模型 ID）时：震动悬浮窗、滚动到本页的模型配置位置并高亮提醒。
 */

import { el } from '../../../common/utils/dom.ts';
import { renderSiteSettings } from '../../../common/ui/widgets/settings-form.ts';
import type { TabContext, TabRegistration } from '../../types.ts';
import { isQuizRunning, isStandaloneQuizPage, preExamNoticeOpen, quizTidOnPage, runQuizAnswer, stopQuizAnswer, subscribeQuizRun } from '../ai/index.ts';
import { validateLlmEndpoint } from '../ai/llm.ts';
import { monitorState, QUIZ_PHASE_TEXT, subscribeMonitor } from '../ai/monitor.ts';
import { mountRunnerSettings } from '../ai/runner-settings.ts';
import {
  AI_MODEL_CONFIG_ANCHOR, INVALID_MODEL_CONFIG_MESSAGE, aiProfileEditorDirty, revealInvalidModelConfig,
  subscribeAiProfileViews, syncAiProfileViews,
} from '../ai/model-config.ts';
import { GROUP, SITE_ID, activeAiProfile, aiConfig, aiProfiles, selectAiProfile } from '../settings.ts';
import type { AiProfile } from '../settings.ts';

function button(text: string, click: (event: MouseEvent) => void, primary = false): HTMLButtonElement {
  return el('button', {
    class: 'sztb-btn',
    text,
    attrs: { type: 'button', ...(primary ? { 'data-variant': 'primary' } : {}) },
    on: { click },
  });
}

function hint(text = '', live = false): HTMLDivElement {
  return el('div', { class: 'sztb-field-desc', text, attrs: live ? { role: 'status' } : {} });
}

function profileUsable(profile: AiProfile): boolean {
  return validateLlmEndpoint(profile.baseUrl).url !== undefined && profile.model.trim() !== '';
}

export const UOOC_AI_TAB: TabRegistration = {
  id: `${SITE_ID}:ai`,
  title: 'AI 作答',
  order: 210,
  mount(root: HTMLElement, ctx: TabContext): () => void {
    let disposed = false;
    const status = hint('', true);

    // ---- 模型配置（只剩一个下拉框；编辑器在【全局设置】） ----
    const profileSelect = el('select', {
      class: 'sztb-select',
      attrs: { id: 'sztb-ai-active-profile', 'aria-label': '选择模型配置' },
    });
    const configStatus = hint('', true);
    const configSection = el('section', { class: 'sztb-field', attrs: { id: AI_MODEL_CONFIG_ANCHOR } },
      el('div', { class: 'sztb-group-title', text: '模型配置' }),
      profileSelect,
      hint('在【全局设置】标签页中新建、编辑或删除模型配置。'),
      configStatus,
    );

    function refreshProfiles(): void {
      const profiles = aiProfiles();
      const active = activeAiProfile();
      profileSelect.replaceChildren(...profiles.map((item) => el('option', {
        text: profileUsable(item) ? item.name : `${item.name}（已失效）`,
        attrs: { value: item.id },
      })));
      profileSelect.value = active.id;
      const usable = aiConfig() !== null;
      profileSelect.setAttribute('aria-invalid', String(!usable));
      configStatus.dataset['kind'] = usable ? 'ok' : 'error';
      configStatus.textContent = usable ? '' : INVALID_MODEL_CONFIG_MESSAGE;
    }

    profileSelect.addEventListener('change', () => {
      if (aiProfileEditorDirty()) {
        profileSelect.value = activeAiProfile().id;
        configStatus.dataset['kind'] = 'error';
        configStatus.textContent = '请先到【全局设置】保存或取消当前模型配置修改。';
        return;
      }
      try {
        selectAiProfile(profileSelect.value);
        syncAiProfileViews();
        refreshProfiles();
        if (aiConfig() === null) revealInvalidModelConfig(ctx.host);
      } catch {
        profileSelect.value = activeAiProfile().id;
        configStatus.dataset['kind'] = 'error';
        configStatus.textContent = '无法切换模型配置，请检查脚本管理器的存储设置。';
      }
    });

    function start(mode?: 'draft'): void {
      const tid = quizTidOnPage();
      if (tid === null) {
        status.textContent = '请先打开一个测验。';
        return;
      }
      if (mode !== 'draft' && aiProfileEditorDirty()) {
        status.textContent = '请先到【全局设置】保存或取消当前模型配置修改。';
        return;
      }
      if (mode !== 'draft' && aiConfig() === null) {
        status.textContent = INVALID_MODEL_CONFIG_MESSAGE;
        revealInvalidModelConfig(ctx.host);
        return;
      }
      if (mode !== 'draft' && preExamNoticeOpen()) {
        status.textContent = '请先在页面上填写【考前说明】并点击【开始考试】，再回来点【开始作答】。';
        return;
      }
      if (mode !== 'draft' && isStandaloneQuizPage()) ctx.host.activateTab('uooc:monitor');
      void runQuizAnswer(tid, ctx.host, undefined, mode);
    }

    const runBtn = button('开始作答', () => start(), true);
    const restoreBtn = button('恢复草稿', () => start('draft'));
    const stopBtn = button('停止 AI', stopQuizAnswer);
    const reviewBtn = button('查看逐题审核', () => ctx.host.activateTab('uooc:monitor'));
    root.append(el('section', { class: 'sztb-field' },
      el('div', { class: 'sztb-group-title', text: '当前测验' }),
      hint('完成回填后可检查答案，提交前需要确认。'),
      el('div', { class: 'sztb-toolbar' }, runBtn, restoreBtn, stopBtn, reviewBtn),
      status,
    ));
    root.append(renderSiteSettings(SITE_ID, null, ctx, { onlyGroups: [GROUP.AI] }));
    root.append(configSection);
    mountRunnerSettings(root);

    const offViews = subscribeAiProfileViews(() => {
      if (!disposed) refreshProfiles();
    });

    const sync = (): void => {
      const running = isQuizRunning();
      runBtn.disabled = running;
      restoreBtn.disabled = running;
      stopBtn.disabled = !running;
      const quiz = monitorState().quiz;
      status.textContent = quiz === null
        ? (running ? '正在等待试卷加载并读取题目…' : '请在测验页面启动 AI 作答。')
        : `${QUIZ_PHASE_TEXT[quiz.phase]} · 已处理 ${quiz.done}/${quiz.total} 题${quiz.message ? ` · ${quiz.message}` : ''}`;
    };
    refreshProfiles();
    sync();
    const offRun = subscribeQuizRun(sync);
    const offProgress = subscribeMonitor(sync);
    return () => {
      disposed = true;
      offViews();
      offRun();
      offProgress();
    };
  },
};
