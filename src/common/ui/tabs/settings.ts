/**
 * 公共标签页「全局设置」。
 *
 * ⚠️ 标题是**全局设置**（用户 m00593 拍板改名）而不是「设置」：站点自己也有一个叫
 * 【设置】的标签页（如本科选课），两个都叫「设置」时并排在标签栏里根本分不清谁是谁。
 * id `common:settings` 不变 —— 改 id 会让老用户的记忆键与文档一起作废，得不偿失。
 *
 * 渲染**没有自己设置标签页**的站点的功能开关与配置项。
 * 站点若自己注册了 `<siteId>:settings` 标签页（见 sites/registry.ts 的约定），
 * 这里就不重复列。2026-12-20 用户要求：不再显示「设置已移到它自己的标签页」这类指引文案。
 *
 * 站点也可以注册**附加区块**（`registerGlobalSettingsSection`）来把公共配置搬进本页：
 * 目前 UOOC 的「模型配置」编辑器走这条路（站点 → common 的依赖方向不变）。
 *
 * ⚠️ 站点自身**不注册标签页来做设置**时，一律把 `toggles` / `values` 声明出来就够了，
 * 由本页或站点标签页统一渲染。风险门禁只有一处实现（core/settings + widgets/settings-form）。
 */

import { clear } from '../../utils/dom.ts';
import { scoped } from '../../core/log.ts';
import { renderDisplayPreferences } from '../display.ts';
import { registeredSiteIds } from '../../core/settings.ts';
import {
  renderSiteSettings,
  siteHasSettings,
  emptyHint,
} from '../widgets/settings-form.ts';
import type { TabContext, TabRegistration } from '../../../sites/types.ts';

const log = scoped('ui/settings');

/** 站点名映射由 main 装配时注入（settings 模块不反向依赖 registry） */
let siteNameOf: (siteId: string) => string = (id) => id;

/** 「该站点有没有自己的设置标签页」同样由 main 注入 */
let ownsSettingsTabOf: (siteId: string) => boolean = () => false;

export function setSiteNameResolver(fn: (siteId: string) => string): void {
  siteNameOf = fn;
}

export function setOwnSettingsTabResolver(fn: (siteId: string) => boolean): void {
  ownsSettingsTabOf = fn;
}

/** 由站点注册进「全局设置」的额外区块（例如 UOOC 的模型配置编辑器） */
export interface GlobalSettingsSection {
  readonly id: string;
  mount(root: HTMLElement, ctx: TabContext): void | (() => void);
}

const extraSections = new Map<string, GlobalSettingsSection>();

/** 注册一个附加区块；同 id 重复注册会覆盖（便于热重载/测试重复装配） */
export function registerGlobalSettingsSection(section: GlobalSettingsSection): void {
  extraSections.set(section.id, section);
}

function renderTab(root: HTMLElement, ctx: TabContext): () => void {
  clear(root);
  root.appendChild(renderDisplayPreferences(root));

  const disposers: Array<() => void> = [];
  for (const section of extraSections.values()) {
    try {
      const dispose = section.mount(root, ctx);
      if (typeof dispose === 'function') disposers.push(dispose);
    } catch (err) {
      log.error(`全局设置附加区块 ${section.id} 挂载失败`, err);
    }
  }

  const sites = registeredSiteIds().filter((id) => siteHasSettings(id));
  if (sites.length === 0) {
    root.appendChild(emptyHint('当前没有已注册的功能开关'));
  } else {
    for (const siteId of sites) {
      if (ownsSettingsTabOf(siteId)) continue;
      root.appendChild(renderSiteSettings(siteId, siteNameOf(siteId), ctx));
    }
  }

  return () => {
    for (const dispose of disposers) {
      try {
        dispose();
      } catch (err) {
        log.warn('全局设置附加区块卸载时抛错', err);
      }
    }
  };
}

export const settingsTab: TabRegistration = {
  id: 'common:settings',
  title: '全局设置',
  order: 10,
  mount(root, ctx) {
    return renderTab(root, ctx);
  },
};
