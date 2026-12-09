/**
 * Long screenshot for the DSH conversation: pick chat rows, paint them into one
 * tall PNG, then save it into the session working directory through this
 * bundle's Host half, download it, or copy it to the clipboard.
 *
 * Rendering is a small DOM-to-canvas painter: every glyph is painted with the
 * row's own computed font and color, so the output stays crisp at full size and
 * no cross-origin resource can taint the canvas.
 */
window.__ModuleLoader__.load({
  id: 'dsh-longshot',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')

    const h = React.createElement
    const { useCallback, useEffect, useRef, useState, useSyncExternalStore } = React

    const SAVE_ENDPOINT = '/api/dsh-longshot/save'
    const STYLE_ID = 'dsh-longshot-styles'
    const SELECTED_ATTR = 'data-dsh-longshot-selected'
    const INDEX_ATTR = 'data-dsh-longshot-index'
    const MODE_ATTR = 'data-dsh-longshot-mode'
    const EXCLUDE_ATTR = 'data-dsh-longshot-exclude'
    const MAX_SIDE = 16384
    const MAX_PIXELS = 80 * 1000 * 1000
    const MIN_WIDTH = 320
    const PADDING = 32
    const ROW_GAP = 12

    const LOCALE = {
      zh: {
        button: '长截图',
        exit: '退出选择',
        tip: '点选要截取的对话内容',
        selected: (n) => `已选 ${n} 条`,
        selectAll: '全选',
        clear: '清空',
        generate: '生成截图',
        generatingShort: '生成中…',
        none: '先点选至少一条对话内容',
        failed: '生成截图失败：',
        previewTitle: '长截图预览',
        size: (w, e) => `${w} × ${e} 像素`,
        save: '保存到工作目录',
        saving: '正在保存…',
        saved: (path) => `已保存到 ${path}`,
        saveAs: '另存为',
        saveAsWeb: '下载',
        savedAs: (path) => `已另存为 ${path}`,
        downloaded: '已开始下载',
        saveAsFailed: '另存为失败：',
        download: '下载',
        copy: '复制到剪贴板',
        copied: '已复制到剪贴板',
        copyFailed: '复制失败，请改用「另存为」',
        close: '关闭',
        emptyRows: '所选内容目前不可见（可能被折叠），请展开后重试',
        saveFailed: '保存失败：',
        headerNote: '对话长截图',
        rows: (n) => `${n} 条对话内容`,
        scaled: '所选内容过长，已按高度上限缩放输出',
        settingsTitle: '长截图',
        settingsIntro: '选择生成截图时使用的配色。插件界面文字跟随 DSH 当前语言。',
        themeLabel: '截图配色',
        themeAuto: '跟随 DSH 主题',
        themeLight: '浅色',
        themeDark: '深色',
        themeHint: '保存后，下次生成的截图会使用该配色；「跟随 DSH 主题」会读取截图时的界面主题。',
        themePreview: '预览',
        settingsReadonly: '当前设置为只读，无法在此修改。',
        settingsSaving: '正在保存…',
        settingsSaved: '已保存',
        settingsFailed: '保存失败，请重试',
        saveErrors: {
          'body-too-large': '截图数据过大，Host 无法接收',
          'invalid-json': '保存请求格式不正确',
          'empty-data': '截图数据为空',
          'invalid-encoding': '截图数据编码不正确',
          'too-large': '截图超过 25 MB 上限，无法保存',
          'not-png': '截图数据不是有效的 PNG',
          'bad-request': '保存请求内容不正确',
          'unsupported-media': '只支持保存 PNG 截图',
          'bad-filename': '文件名不合法',
          'no-directory': '无法确定会话的工作目录',
          'internal': 'Host 保存失败',
        },
      },
      en: {
        button: 'Long screenshot',
        exit: 'Exit selection',
        tip: 'Click the conversation content to capture',
        selected: (n) => `${n} selected`,
        selectAll: 'Select all',
        clear: 'Clear',
        generate: 'Generate image',
        generatingShort: 'Generating…',
        none: 'Select at least one row first',
        failed: 'Could not generate the image: ',
        previewTitle: 'Long screenshot preview',
        size: (w, e) => `${w} × ${e} px`,
        save: 'Save to working directory',
        saving: 'Saving…',
        saved: (path) => `Saved to ${path}`,
        saveAs: 'Save as',
        saveAsWeb: 'Download',
        savedAs: (path) => `Saved as ${path}`,
        downloaded: 'Download started',
        saveAsFailed: 'Could not save the file: ',
        download: 'Download',
        copy: 'Copy to clipboard',
        copied: 'Copied to clipboard',
        copyFailed: 'Copy failed; use “Save as” instead',
        close: 'Close',
        emptyRows: 'The selected rows are not visible right now (maybe collapsed); expand them and retry',
        saveFailed: 'Save failed: ',
        headerNote: 'Conversation long screenshot',
        rows: (n) => `${n} selected rows`,
        scaled: 'The selection is very tall; the output was scaled to the height limit',
        settingsTitle: 'Long screenshot',
        settingsIntro: 'Choose the palette used when a screenshot is generated. Plugin UI text follows the current DSH language.',
        themeLabel: 'Screenshot palette',
        themeAuto: 'Follow DSH theme',
        themeLight: 'Light',
        themeDark: 'Dark',
        themeHint: 'The next generated screenshot uses this palette; “Follow DSH theme” reads the interface theme when the screenshot is taken.',
        themePreview: 'Preview',
        settingsReadonly: 'Settings are read-only in this deployment.',
        settingsSaving: 'Saving…',
        settingsSaved: 'Saved',
        settingsFailed: 'Save failed, please retry',
        saveErrors: {
          'body-too-large': 'The screenshot is too large for the Host to receive',
          'invalid-json': 'The save request was malformed',
          'empty-data': 'The screenshot data is empty',
          'invalid-encoding': 'The screenshot data encoding is invalid',
          'too-large': 'The screenshot exceeds the 25 MB limit',
          'not-png': 'The screenshot data is not a valid PNG',
          'bad-request': 'The save request is invalid',
          'unsupported-media': 'Only PNG screenshots can be saved',
          'bad-filename': 'The filename is not allowed',
          'no-directory': 'Could not resolve the session working directory',
          'internal': 'The Host could not save the file',
        },
      },
      ja: {
        button: '長いスクリーンショット',
        exit: '選択を終了',
        tip: 'キャプチャする会話をクリック',
        selected: (n) => `${n} 件選択`,
        selectAll: 'すべて選択',
        clear: 'クリア',
        generate: '画像を生成',
        generatingShort: '生成中…',
        none: '先に会話を 1 件以上選択してください',
        failed: '画像を生成できませんでした：',
        previewTitle: '長いスクリーンショットのプレビュー',
        size: (w, e) => `${w} × ${e} px`,
        save: '作業ディレクトリに保存',
        saving: '保存中…',
        saved: (path) => `${path} に保存しました`,
        saveAs: '名前を付けて保存',
        saveAsWeb: 'ダウンロード',
        savedAs: (path) => `${path} として保存しました`,
        downloaded: 'ダウンロードを開始しました',
        saveAsFailed: '保存できませんでした：',
        download: 'ダウンロード',
        copy: 'クリップボードにコピー',
        copied: 'クリップボードにコピーしました',
        copyFailed: 'コピーに失敗しました。「名前を付けて保存」を使用してください',
        close: '閉じる',
        emptyRows: '選択した内容は現在表示されていません（折りたたまれている可能性があります）。展開して再試行してください',
        saveFailed: '保存に失敗しました：',
        headerNote: '会話の長いスクリーンショット',
        rows: (n) => `${n} 件の会話内容`,
        scaled: '選択内容が長すぎるため、高さ上限に合わせて縮小しました',
        settingsTitle: '長いスクリーンショット',
        settingsIntro: 'スクリーンショット生成時の配色を選択します。プラグイン UI の文言は DSH の現在の言語に従います。',
        themeLabel: 'スクリーンショットの配色',
        themeAuto: 'DSH テーマに従う',
        themeLight: 'ライト',
        themeDark: 'ダーク',
        themeHint: '保存後、次に生成するスクリーンショットに適用されます。「DSH テーマに従う」は撮影時の界面テーマを読み取ります。',
        themePreview: 'プレビュー',
        settingsReadonly: 'この環境では設定は読み取り専用です。',
        settingsSaving: '保存中…',
        settingsSaved: '保存しました',
        settingsFailed: '保存に失敗しました。再試行してください',
        saveErrors: {
          'body-too-large': 'スクリーンショットが大きすぎて Host が受信できません',
          'invalid-json': '保存リクエストの形式が正しくありません',
          'empty-data': 'スクリーンショットのデータが空です',
          'invalid-encoding': 'スクリーンショットのデータ形式が正しくありません',
          'too-large': 'スクリーンショットが 25 MB の上限を超えています',
          'not-png': 'スクリーンショットのデータが有効な PNG ではありません',
          'bad-request': '保存リクエストの内容が正しくありません',
          'unsupported-media': '保存できるのは PNG のスクリーンショットのみです',
          'bad-filename': 'ファイル名が許可されていません',
          'no-directory': 'セッションの作業ディレクトリを特定できません',
          'internal': 'Host が保存できませんでした',
        },
      },
    }

    const CAMERA_PATH = [
      'M9 4.5h6l1.6 2H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2.4L9 4.5Z',
      'M12 9.2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    ]

    function CameraIcon({ size }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      }, CAMERA_PATH.map((d, index) => h('path', { key: index, d })))
    }

    const CSS = `
.dsh-longshot-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: var(--dsh-content-font-size-secondary, 13px);
  color: var(--dsw-alias-label-secondary);
}
.dsh-longshot-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  white-space: nowrap;
}
.dsh-longshot-button:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, color-mix(in oklab, currentColor 10%, transparent));
}
.dsh-longshot-button:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active, color-mix(in oklab, currentColor 16%, transparent));
}
.dsh-longshot-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-longshot-button[data-tone="primary"] {
  background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary));
  color: var(--dsw-alias-label-primary-foreground, #ffffff);
  font-weight: 500;
}
.dsh-longshot-button[data-tone="primary"]:hover:not(:disabled) {
  background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary));
}
.dsh-longshot-button:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

/* The composer dock seats this entry beside the built-in statistic pills, so
   the idle button reads like one: tertiary label, 12px type, a 14px icon and
   a 1×8 pill that only tints on hover. */
.dsh-longshot-bar > .dsh-longshot-button {
  height: auto;
  gap: 6px;
  padding: 1px 8px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
  font-variant-numeric: tabular-nums;
}
.dsh-longshot-bar > .dsh-longshot-button:hover:not(:disabled),
.dsh-longshot-bar > .dsh-longshot-button:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, color-mix(in oklab, currentColor 10%, transparent));
  color: var(--dsw-alias-label-secondary);
}

[${MODE_ATTR}="on"] [data-chat-flow-key] {
  position: relative;
  padding: 6px 10px;
  margin: 2px 0;
  border-radius: var(--dsw-radius-md, 12px);
  outline: 1px dashed color-mix(in oklab, var(--dsw-alias-brand-primary) 55%, transparent);
  outline-offset: -1px;
  cursor: pointer;
}
@media (hover: hover) {
  [${MODE_ATTR}="on"] [data-chat-flow-key]:hover {
    background: color-mix(in oklab, var(--dsw-alias-brand-primary) 7%, transparent);
  }
}
[${MODE_ATTR}="on"] [data-chat-flow-key][${SELECTED_ATTR}] {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
  background: color-mix(in oklab, var(--dsw-alias-brand-primary) 10%, transparent);
}
[${MODE_ATTR}="on"] [data-chat-flow-key][${SELECTED_ATTR}]::after {
  content: attr(${INDEX_ATTR});
  position: absolute;
  top: -6px;
  right: -6px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary);
  color: #fff;
  font-size: 11px;
  line-height: 1;
  font-weight: 600;
  pointer-events: none;
  box-shadow: 0 0 0 2px var(--dsw-alias-bg-base, #fff);
}

.dsh-longshot-overlay {
  position: fixed;
  left: 50%;
  bottom: 104px;
  z-index: 40;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: min(760px, calc(100vw - 32px));
  padding: 8px 10px 8px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 8px 28px rgb(0 0 0 / 18%);
  font-size: 13px;
}
.dsh-longshot-overlay-tip {
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.dsh-longshot-overlay-count {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.dsh-longshot-overlay-error {
  max-width: 240px;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 1.3;
}

.dsh-longshot-dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px;
  background: var(--dsw-alias-bg-mask-1, rgb(0 0 0 / 42%));
  backdrop-filter: var(--dsw-mask-blur, blur(2px));
}
.dsh-longshot-dialog {
  display: flex;
  flex-direction: column;
  gap: 20px;
  box-sizing: border-box;
  width: min(720px, 100%);
  max-height: 100%;
  padding: 0 0 24px;
  overflow: hidden;
  border: 0;
  border-radius: var(--dsw-radius-panel, 28px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, 0 24px 64px rgb(0 0 0 / 28%));
  animation: dsh-longshot-dialog-enter var(--ds-transition-duration, 0.2s) var(--ds-ease-in-out, ease);
}
@keyframes dsh-longshot-dialog-enter {
  from { opacity: 0 }
  to { opacity: 1 }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-longshot-dialog { animation: none }
}
.dsh-longshot-dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 22px 14px 12px 24px;
}
.dsh-longshot-dialog-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-longshot-dialog-meta {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-longshot-dialog-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1 1 auto;
  margin: 0 24px;
  overflow: auto;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg, 16px);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-longshot-preview {
  display: block;
  width: 100%;
  height: auto;
}
.dsh-longshot-status {
  padding: 8px 20px 0;
  font-size: 12px;
  word-break: break-all;
}
.dsh-longshot-status[data-tone="ok"] { color: var(--dsw-alias-state-success-primary); }
.dsh-longshot-status[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-longshot-dialog-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 24px;
}
.dsh-longshot-dialog-actions .dsh-longshot-button {
  height: 36px;
  padding: 0 14px;
  border-radius: var(--dsw-radius-md, 12px);
  font-size: 14px;
  line-height: 22px;
}

/* Settings section: the same card rhythm the shipped settings pages use. */
.dsh-longshot-settings {
  display: grid;
  gap: 20px;
  max-width: 680px;
}
.dsh-longshot-settings-head {
  display: grid;
  gap: 6px;
}
.dsh-longshot-settings-title {
  margin: 0;
  font-size: 20px;
  line-height: 1.3;
}
.dsh-longshot-settings-intro {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 1.6;
}
.dsh-longshot-settings-card {
  display: grid;
  gap: 14px;
  padding: 18px 20px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-lg, 16px);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-longshot-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.dsh-longshot-settings-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dsh-longshot-settings-hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.6;
}
.dsh-longshot-settings-preview {
  display: flex;
  align-items: center;
  gap: 14px;
}
.dsh-longshot-preview-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  width: 168px;
  height: 52px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md, 12px);
  overflow: hidden;
}
.dsh-longshot-preview-chip[data-palette="light"] {
  background: #ffffff;
  border-color: rgba(15, 17, 21, 0.14);
}
.dsh-longshot-preview-chip[data-palette="dark"] {
  background: #151517;
  border-color: rgba(255, 255, 255, 0.18);
}
.dsh-longshot-preview-chip-dot {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  border-radius: 999px;
}
.dsh-longshot-preview-chip-line {
  flex: 1 1 auto;
  height: 6px;
  border-radius: 999px;
}
.dsh-longshot-preview-chip-line.is-short {
  flex: 0 1 46px;
}
.dsh-longshot-preview-chip[data-palette="light"] .dsh-longshot-preview-chip-dot {
  background: #2f6fb3;
}
.dsh-longshot-preview-chip[data-palette="light"] .dsh-longshot-preview-chip-line {
  background: #d5dae2;
}
.dsh-longshot-preview-chip[data-palette="dark"] .dsh-longshot-preview-chip-dot {
  background: #6ea8e8;
}
.dsh-longshot-preview-chip[data-palette="dark"] .dsh-longshot-preview-chip-line {
  background: #3a3f48;
}
.dsh-longshot-segmented {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-longshot-segment {
  height: 30px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}
.dsh-longshot-segment:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary);
}
.dsh-longshot-segment[data-active] {
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 1px 2px rgb(0 0 0 / 12%);
  font-weight: 500;
}
.dsh-longshot-segment:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-longshot-segment:disabled {
  cursor: default;
  opacity: 0.5;
}
`

    // --------------------------------------------------------------------- //
    // Conversation rows
    // --------------------------------------------------------------------- //

    function isRowSelectable(row) {
      if (row.getAttribute('data-chat-flow-kind') === 'turn-tail') return false
      if (row.hasAttribute('hidden')) return false
      return row.getBoundingClientRect().height >= 2
    }

    function collectRows(scope) {
      if (!(scope instanceof Element)) return []
      return [...scope.querySelectorAll('[data-chat-flow-key]')]
        .filter((node) => node instanceof HTMLElement && isRowSelectable(node))
    }

    /** Selected rows in document order: the order the capture preserves. */
    function selectedRows(scope) {
      if (!(scope instanceof Element)) return []
      return [...scope.querySelectorAll('[data-chat-flow-key]')]
        .filter((row) => row.hasAttribute(SELECTED_ATTR))
    }

    /**
     * Bounding box of a row. Layout-less rows (display: contents) report an
     * empty rect, so their element children are unioned instead.
     */
    function measureRow(row) {
      const rect = row.getBoundingClientRect()
      if (rect.width >= 2 && rect.height >= 2) return rect
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (const child of row.children) {
        const box = child.getBoundingClientRect()
        if (box.width <= 0 && box.height <= 0) continue
        left = Math.min(left, box.left)
        top = Math.min(top, box.top)
        right = Math.max(right, box.right)
        bottom = Math.max(bottom, box.bottom)
      }
      if (!Number.isFinite(left)) return rect
      return {
        left, top, right, bottom,
        width: right - left,
        height: bottom - top,
        x: left, y: top,
      }
    }

    function isInteractiveTarget(target) {
      return target instanceof Element
        && target.closest('button, a, input, select, textarea, summary, [contenteditable="true"]') !== null
    }

    function findConversationScope(from) {
      const anchor = from instanceof Element ? from : document.body
      return anchor.closest('[data-slot="conversation.chat.flow"]')
        ?? document.querySelector('[data-slot="conversation.chat.flow"]')
        ?? anchor.closest('.column')
        ?? document.querySelector('.column')
    }

    // --------------------------------------------------------------------- //
    // Color and geometry helpers
    // --------------------------------------------------------------------- //

    function parseColor(value) {
      if (typeof value !== 'string') return null
      const text = value.trim()
      if (text === '' || text === 'transparent') return null
      const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(text)
      if (rgb !== null) {
        const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? Number.parseFloat(rgb[4]) / 100 : Number.parseFloat(rgb[4])
        if (!Number.isFinite(alpha) || alpha <= 0) return null
        return {
          css: `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${Math.min(alpha, 1)})`,
          alpha: Math.min(alpha, 1),
          rgb: [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])],
        }
      }
      return { css: text, alpha: 1, rgb: null }
    }

    function isDarkColor(background) {
      const parsed = parseColor(background)
      if (parsed === null || parsed.rgb === null) return false
      const [r, g, b] = parsed.rgb
      return (r * 0.299 + g * 0.587 + b * 0.114) < 140
    }

    function px(value) {
      const parsed = Number.parseFloat(value ?? '')
      return Number.isFinite(parsed) ? parsed : 0
    }

    function isVisible(style) {
      if (style.display === 'none') return false
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return false
      if (Number.parseFloat(style.opacity) === 0) return false
      return true
    }

    function clipOf(style, rect) {
      const clipsX = style.overflowX !== 'visible'
      const clipsY = style.overflowY !== 'visible'
      if (!clipsX && !clipsY) return null
      const box = {
        left: clipsX ? rect.left : -Infinity,
        right: clipsX ? rect.right : Infinity,
        top: clipsY ? rect.top : -Infinity,
        bottom: clipsY ? rect.bottom : Infinity,
      }
      if (box.left === -Infinity && box.top === -Infinity) return null
      return box
    }

    function intersectClip(clip, rect) {
      if (clip === null) return rect
      const left = Math.max(clip.left, rect.left)
      const top = Math.max(clip.top, rect.top)
      const right = Math.min(clip.right, rect.right)
      const bottom = Math.min(clip.bottom, rect.bottom)
      if (right <= left || bottom <= top) return null
      return { left, top, right, bottom }
    }

    function fontOf(style) {
      const fontStyle = style.fontStyle === 'normal' ? '' : `${style.fontStyle} `
      const weight = style.fontWeight === 'normal' ? '' : `${style.fontWeight} `
      const size = style.fontSize || '14px'
      const family = style.fontFamily || 'sans-serif'
      return `${fontStyle}${weight}${size} ${family}`
    }

    function finiteRect(rect) {
      return rect.width > 0 && rect.height > 0 && Number.isFinite(rect.left) && Number.isFinite(rect.top)
    }

    function clientRectsOfText(node) {
      const range = document.createRange()
      range.selectNodeContents(node)
      // Per-run boxes of a single preformatted line can be empty; keep only the
      // boxes that actually cover glyphs.
      return [...range.getClientRects()].filter((rect) => finiteRect(rect) && rect.width > 0 && rect.height > 0)
    }

    // --------------------------------------------------------------------- //
    // Text layout
    // --------------------------------------------------------------------- //

    function isCjk(character) {
      const code = character.codePointAt(0) ?? 0
      return (code >= 0x2e80 && code <= 0x9fff)
        || (code >= 0xac00 && code <= 0xd7af)
        || (code >= 0xf900 && code <= 0xfaff)
        || (code >= 0xff00 && code <= 0xffef)
        || code === 0x3000
    }

    function tokensOf(text) {
      const tokens = []
      let buffer = ''
      for (const character of text) {
        if (/\s/u.test(character)) {
          if (buffer !== '') { tokens.push(buffer); buffer = '' }
          tokens.push(character)
        } else if (isCjk(character)) {
          if (buffer !== '') { tokens.push(buffer); buffer = '' }
          tokens.push(character)
        } else {
          buffer += character
        }
      }
      if (buffer !== '') tokens.push(buffer)
      return tokens
    }

    /**
     * Break one text node into the lines the canvas can draw at `width`.
     * @param {CanvasRenderingContext2D} context paint target
     * @param {string} text node text
     * @param {number} width usable width in CSS pixels
     * @param {number} letterSpacing extra advance per character
     * @returns {string[]} the lines, without their trailing spaces
     */
    let measureSpan = null
    function domMeasure(font, letterSpacing, text) {
      if (!document.body) return 0
      if (measureSpan === null) {
        measureSpan = document.createElement('span')
        measureSpan.setAttribute('aria-hidden', 'true')
        measureSpan.setAttribute('style', 'position:absolute;left:-100000px;top:0;visibility:hidden;white-space:pre;contain:layout style;')
        document.body.appendChild(measureSpan)
      }
      measureSpan.style.font = font
      measureSpan.style.letterSpacing = `${letterSpacing}px`
      measureSpan.textContent = text
      const width = measureSpan.getBoundingClientRect().width
      return width
    }

    function wrapText(text, width, font, letterSpacing) {
      if (text === '') return []
      const tokens = tokensOf(text)
      const lines = []
      let line = ''
      let pending = ''
      for (const token of tokens) {
        if (/^\s+$/u.test(token)) { pending += ' '; continue }
        const candidate = line + pending + token
        if (line !== '' && domMeasure(font, letterSpacing, candidate) > width) {
          lines.push(line)
          line = token
          pending = ''
          continue
        }
        line = candidate
        pending = ''
      }
      if (pending !== '') line += pending
      if (line !== '') lines.push(line)
      return lines
    }

    /** With an empty `separator` every character is a candidate break. */
    function wrapByCharacter(text, width, font, letterSpacing) {
      const lines = []
      let line = ''
      for (const character of text) {
        const candidate = line + character
        if (line !== '' && domMeasure(font, letterSpacing, candidate) > width) {
          lines.push(line)
          line = character
          continue
        }
        line = candidate
      }
      if (line !== '') lines.push(line)
      return lines
    }

    // --------------------------------------------------------------------- //
    // Painter
    // --------------------------------------------------------------------- //

    /**
     * Paint the conversation rows into a PNG.
     * @param {object} options
     * @param {HTMLElement} options.scope transcript column
     * @param {string[]} options.keys selected row keys in click order
     * @param {object} options.strings locale strings
     * @param {string} options.stamp filename stamp
     * @returns {Promise<object>} blob, pixel size, filename and row count
     */
    async function renderLongScreenshot(options) {
      const { scope, keys, strings, stamp, palette } = options
      const byKey = new Map([...scope.querySelectorAll('[data-chat-flow-key]')]
        .map((row) => [row.getAttribute('data-chat-flow-key'), row]))
      const rows = keys.map((key) => byKey.get(key)).filter((row) => row !== undefined)
      if (rows.length === 0) throw new Error(strings.emptyRows)
      const bodyStyle = window.getComputedStyle(document.body)
      // The capture is exactly as wide as the rendered transcript: a narrower
      // canvas would clip every line the live layout already wrapped wider.
      const rowWidth = Math.round(Math.max(...rows.map((row) => measureRow(row).width)))
      const width = Math.max(rowWidth, MIN_WIDTH)
      const dark = palette === 'dark'
        || (palette !== 'light' && (isDarkColor(bodyStyle.backgroundColor) || document.body.hasAttribute('data-ds-dark-theme')))
      // Colors read from the live DOM belong to the live scheme; when the
      // requested palette is the other one, flip them as they are painted.
      const liveDark = isDarkColor(bodyStyle.backgroundColor) || document.body.hasAttribute('data-ds-dark-theme')
      const adapt = createColorAdapter(liveDark, dark)
      const surface = dark ? '#151517' : '#ffffff'
      const strong = dark ? '#f2f4f7' : '#16181d'
      const muted = dark ? 'rgba(255,255,255,0.64)' : 'rgba(15,17,21,0.56)'
      const divider = dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,17,21,0.10)'
      const fontFamily = bodyStyle.fontFamily || 'sans-serif'

      // Row snapshots are measured once, before any painting starts.
      const snapshots = rows.map((row) => ({
        row,
        rect: measureRow(row),
        clips: [],
        texts: [],
        images: [],
      }))
      // A turn tail hosts the per-turn action icons beside feature content
      // (changed files and other tail slots). The icons are hidden while the
      // snapshot is taken so only that content is captured.
      const hidden = []
      for (const row of rows) {
        if (row.getAttribute('data-chat-flow-kind') !== 'turn-tail') continue
        for (const node of row.querySelectorAll('[data-clock]')) {
          node.setAttribute(EXCLUDE_ATTR, '')
          hidden.push(node)
        }
      }
      try {
        for (const snapshot of snapshots) {
          collectPaintItems(snapshot, snapshot.row, null, false)
        }
      } finally {
        for (const node of hidden) node.removeAttribute(EXCLUDE_ATTR)
      }
      // Rows whose only content was the hidden action bar contribute nothing.
      for (let index = snapshots.length - 1; index >= 0; index--) {
        const snapshot = snapshots[index]
        if (snapshot.texts.length === 0 && snapshot.images.length === 0 && snapshot.clips.length === 0) {
          snapshots.splice(index, 1)
        }
      }
      if (snapshots.length === 0) throw new Error(strings.emptyRows)
      const title = strings.headerNote
      const headerHeight = 76
      const footerHeight = 52
      const contentHeight = snapshots.reduce((total, snapshot) => total + snapshot.rect.height, 0)
        + ROW_GAP * Math.max(snapshots.length - 1, 0)
      const bodyHeight = Math.ceil(PADDING * 2 + headerHeight + contentHeight + footerHeight)
      const totalWidth = width + PADDING * 2

      // Paint at the display's pixel ratio so every length — corner radius,
      // border, glyph — keeps the same relative size as on screen. The pixel
      // budget can still cap the ratio for very long transcripts.
      const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2)
      let scale = ratio
      if (bodyHeight * scale > MAX_SIDE) scale = MAX_SIDE / bodyHeight
      if (totalWidth * scale > MAX_SIDE) scale = MAX_SIDE / totalWidth
      if (totalWidth * bodyHeight * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (totalWidth * bodyHeight))
      scale = Math.min(Math.max(scale, 0.05), 2)

      await prepareSvgImages(snapshots, scale)

      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(totalWidth * scale))
      canvas.height = Math.max(1, Math.round(bodyHeight * scale))
      const context = canvas.getContext('2d')
      if (context === null) throw new Error('canvas unavailable')
      context.scale(scale, scale)
      context.textBaseline = 'middle'

      context.fillStyle = surface
      context.fillRect(0, 0, totalWidth, bodyHeight)

      // Header.
      context.fillStyle = strong
      context.font = `600 18px ${fontFamily}`
      context.textAlign = 'left'
      context.fillText(title, PADDING, PADDING + 10)
      context.fillStyle = muted
      context.font = `400 12px ${fontFamily}`
      context.fillText(strings.rows(rows.length), PADDING, PADDING + 34)
      context.strokeStyle = divider
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(PADDING, PADDING + headerHeight - 14)
      context.lineTo(totalWidth - PADDING, PADDING + headerHeight - 14)
      context.stroke()

      let cursor = PADDING + headerHeight
      for (const [index, snapshot] of snapshots.entries()) {
        const offsetX = PADDING - snapshot.rect.left
        const offsetY = cursor - snapshot.rect.top
        const rowClip = { left: snapshot.rect.left, top: snapshot.rect.top, right: snapshot.rect.right, bottom: snapshot.rect.bottom }
        paintRow(context, snapshot, offsetX, offsetY, rowClip, adapt)
        cursor += snapshot.rect.height
        if (index < snapshots.length - 1) cursor += ROW_GAP
      }

      // Footer.
      context.fillStyle = muted
      context.font = `400 11px ${fontFamily}`
      context.fillText(`${title} · ${new Date().toLocaleString()}`, PADDING, bodyHeight - PADDING + 6)

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((value) => (value === null ? reject(new Error('PNG encoding failed')) : resolve(value)), 'image/png')
      })

      return {
        blob,
        width: canvas.width,
        height: canvas.height,
        filename: `dsh-conversation-${stamp}.png`,
        rows: snapshots.length,
        scaled: scale < ratio - 0.01,
      }
    }

    // --------------------------------------------------------------------- //
    // Palette adaptation
    // --------------------------------------------------------------------- //

    let samplingCanvas = null
    let samplingContext = null
    const colorSamples = new Map()

    /** Resolve any CSS color to sRGB bytes through a 1x1 canvas. */
    function sampleColor(value) {
      const cached = colorSamples.get(value)
      if (cached !== undefined) return cached
      if (samplingContext === null) {
        samplingCanvas = document.createElement('canvas')
        samplingCanvas.width = 1
        samplingCanvas.height = 1
        samplingContext = samplingCanvas.getContext('2d', { willReadFrequently: true })
      }
      let sample = null
      if (samplingContext !== null) {
        try {
          samplingContext.clearRect(0, 0, 1, 1)
          samplingContext.fillStyle = '#000000'
          samplingContext.fillStyle = value
          samplingContext.fillRect(0, 0, 1, 1)
          const data = samplingContext.getImageData(0, 0, 1, 1).data
          sample = { r: data[0], g: data[1], b: data[2], a: data[3] / 255 }
        } catch {
          sample = null
        }
      }
      colorSamples.set(value, sample)
      return sample
    }

    /**
     * Flip a color's lightness so a palette captured from the live theme can be
     * repainted in the opposite scheme: neutral grays swap directly, saturated
     * accents keep their hue and swap lightness.
     */
    function invertedColor(value) {
      const sample = sampleColor(value)
      if (sample === null || sample.a === 0) return value
      const { r, g, b, a } = sample
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      const chroma = max - min
      const l = (max + min) / 510
      if (chroma < 24) {
        const gray = 255 - Math.round((r + g + b) / 3)
        return `rgba(${gray}, ${gray}, ${gray}, ${a})`
      }
      const d = chroma / 255
      const s = Math.min(d / Math.max(1 - Math.abs(2 * l - 1), 1e-6), 1)
      let h
      if (max === r) h = ((g - b) / chroma) % 6
      else if (max === g) h = (b - r) / chroma + 2
      else h = (r - g) / chroma + 4
      h = (h * 60 + 360) % 360
      const target = 1 - l
      const c = (1 - Math.abs(2 * target - 1)) * s
      const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
      const m = target - c / 2
      const channel = (v) => Math.round(Math.min(Math.max((v + m) * 255, 0), 255))
      let rgb
      if (h < 60) rgb = [c, x, 0]
      else if (h < 120) rgb = [x, c, 0]
      else if (h < 180) rgb = [0, c, x]
      else if (h < 240) rgb = [0, x, c]
      else if (h < 300) rgb = [x, 0, c]
      else rgb = [c, 0, x]
      return `rgba(${channel(rgb[0])}, ${channel(rgb[1])}, ${channel(rgb[2])}, ${a})`
    }

    /** Identity when the capture palette matches the live theme. */
    function createColorAdapter(liveDark, targetDark) {
      if (liveDark === targetDark) return (value) => value
      return (value) => invertedColor(value)
    }

    function paintRow(context, snapshot, offsetX, offsetY, rowClip, adapt) {
      for (const item of snapshot.clips) {
        if (item.kind !== 'box') continue
        paintBox(context, item, offsetX, offsetY, rowClip, adapt)
      }
      for (const item of snapshot.images) {
        paintImage(context, item, offsetX, offsetY, rowClip)
      }
      for (const item of snapshot.texts) {
        paintText(context, item, offsetX, offsetY, rowClip, adapt)
      }
    }

    function paintBox(context, item, offsetX, offsetY, rowClip, adapt) {
      const rect = intersectClip(rowClip, item.rect)
      if (rect === null) return
      const x = rect.left + offsetX
      const y = rect.top + offsetY
      const w = rect.right - rect.left
      const h = rect.bottom - rect.top
      context.save()
      roundedPath(context, x, y, w, h, item.radii)
      context.clip()
      if (item.background !== null) {
        context.fillStyle = adapt(item.background)
        context.fillRect(x, y, w, h)
      }
      paintBorders(context, item, x, y, w, h, adapt)
      paintHairlines(context, item, x, y, w, h, adapt)
      context.restore()
    }

    /** Path for a box honouring its per-corner radii. */
    function roundedPath(context, x, y, w, h, radii) {
      const limit = Math.min(w, h) / 2
      const corner = (value) => Math.min(Math.max(Number.isFinite(value) ? value : 0, 0), limit)
      const tl = corner(radii?.tl)
      const tr = corner(radii?.tr)
      const br = corner(radii?.br)
      const bl = corner(radii?.bl)
      context.beginPath()
      context.moveTo(x + tl, y)
      context.lineTo(x + w - tr, y)
      context.arcTo(x + w, y, x + w, y + tr, tr)
      context.lineTo(x + w, y + h - br)
      context.arcTo(x + w, y + h, x + w - br, y + h, br)
      context.lineTo(x + bl, y + h)
      context.arcTo(x, y + h, x, y + h - bl, bl)
      context.lineTo(x, y + tl)
      context.arcTo(x, y, x + tl, y, tl)
      context.closePath()
    }

    /**
     * Paint 1px box-shadow hairlines. DSH uses them for separators and card
     * outlines, and they are otherwise invisible to a computed-style read.
     */
    function paintHairlines(context, item, x, y, w, h, adapt) {
      for (const shadow of item.hairlines ?? []) {
        if (shadow.kind === 'edge') {
          context.fillStyle = adapt(shadow.color)
          if (shadow.side === 'top') context.fillRect(x, y, w, shadow.width)
          else if (shadow.side === 'bottom') context.fillRect(x, y + h - shadow.width, w, shadow.width)
          else if (shadow.side === 'left') context.fillRect(x, y, shadow.width, h)
          else context.fillRect(x + w - shadow.width, y, shadow.width, h)
          continue
        }
        context.strokeStyle = adapt(shadow.color)
        context.lineWidth = shadow.width
        context.beginPath()
        roundedPath(context, x + shadow.width / 2, y + shadow.width / 2, w - shadow.width, h - shadow.width, item.radii)
        context.stroke()
      }
    }

    function paintBorders(context, item, x, y, w, h, adapt) {
      const { borders, radii } = item
      // One radius drives the corner arcs; per-corner values only affect fills.
      const radius = Math.max(radii?.tl ?? 0, radii?.tr ?? 0, radii?.br ?? 0, radii?.bl ?? 0)
      const sides = [
        ['Top', x, y, x + w, y],
        ['Right', x + w, y, x + w, y + h],
        ['Bottom', x, y + h, x + w, y + h],
        ['Left', x, y, x, y + h],
      ]
      for (const [side, x1, y1, x2, y2] of sides) {
        const width = borders[side].width
        if (width <= 0 || borders[side].color === null) continue
        context.strokeStyle = adapt(borders[side].color)
        context.lineWidth = width
        context.beginPath()
        if (side === 'Top') { context.moveTo(x1, y1 + width / 2); context.lineTo(x2, y2 + width / 2) }
        if (side === 'Bottom') { context.moveTo(x1, y1 - width / 2); context.lineTo(x2, y2 - width / 2) }
        if (side === 'Left') { context.moveTo(x1 + width / 2, y1); context.lineTo(x2 + width / 2, y2) }
        if (side === 'Right') { context.moveTo(x1 - width / 2, y1); context.lineTo(x2 - width / 2, y2) }
        context.stroke()
        if (Math.max(radii?.tl ?? 0, radii?.tr ?? 0, radii?.br ?? 0, radii?.bl ?? 0) > 1) {
          context.beginPath()
          if (side === 'Top') {
            context.moveTo(x + width / 2, y + radius)
            context.quadraticCurveTo(x + width / 2, y + width / 2, x + radius, y + width / 2)
            context.moveTo(x + w - radius, y + width / 2)
            context.quadraticCurveTo(x + w - width / 2, y + width / 2, x + w - width / 2, y + radius)
          }
          if (side === 'Bottom') {
            context.moveTo(x + width / 2, y + h - radius)
            context.quadraticCurveTo(x + width / 2, y + h - width / 2, x + radius, y + h - width / 2)
            context.moveTo(x + w - radius, y + h - width / 2)
            context.quadraticCurveTo(x + w - width / 2, y + h - width / 2, x + w - width / 2, y + h - radius)
          }
          context.stroke()
        }
      }
    }

    /**
     * Copy the SVG's computed paint into markup, so an icon keeps its color
     * when it is rasterized on its own (currentColor and CSS classes do not
     * travel with the element).
     */
    function inlineSvgStyles(source, clone) {
      if (source.namespaceURI !== 'http://www.w3.org/2000/svg' || clone.namespaceURI !== 'http://www.w3.org/2000/svg') return
      const computed = window.getComputedStyle(source)
      const color = computed.getPropertyValue('color')
      if (color !== '') clone.style.setProperty('color', color)
      for (const name of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity', 'opacity']) {
        const value = computed.getPropertyValue(name)
        if (value !== '') clone.setAttribute(name, value)
      }
      const sourceChildren = source.children
      const cloneChildren = clone.children
      for (let index = 0; index < sourceChildren.length; index++) {
        inlineSvgStyles(sourceChildren[index], cloneChildren[index])
      }
    }

    /** Rasterize one inline SVG icon into an image the painter can draw. */
    function svgToImage(node, rect, scale) {
      const clone = node.cloneNode(true)
      inlineSvgStyles(node, clone)
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      // Rasterize at the output pixel density: the painter draws the icon into
      // its CSS-pixel box, which the canvas transform multiplies by the scale.
      const density = Number.isFinite(scale) && scale > 0 ? scale : 1
      clone.setAttribute('width', String(Math.max(1, Math.round(rect.width * density))))
      clone.setAttribute('height', String(Math.max(1, Math.round(rect.height * density))))
      const markup = new XMLSerializer().serializeToString(clone)
      const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
      return new Promise((resolve, reject) => {
        const image = new Image()
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error('SVG icon failed to decode'))
        image.src = url
      })
    }

    /** Prepare every captured SVG icon before the synchronous paint pass. */
    async function prepareSvgImages(snapshots, scale) {
      const items = snapshots.flatMap((snapshot) => snapshot.images.filter((item) => item.kind === 'svg'))
      await Promise.all(items.map(async (item) => {
        try {
          item.image = await svgToImage(item.node, item.rect, scale)
        } catch {
          item.image = null
        }
      }))
    }

    function paintImage(context, item, offsetX, offsetY, rowClip) {
      const rect = intersectClip(rowClip, item.rect)
      if (rect === null) return
      const visible = item.clip === null ? rect : intersectClip(item.clip, rect)
      if (visible === null) return
      const x = item.rect.left + offsetX
      const y = item.rect.top + offsetY
      const w = item.rect.width
      const h = item.rect.height
      const source = item.kind === 'svg' ? item.image : item.node
      context.save()
      context.beginPath()
      context.rect(visible.left + offsetX, visible.top + offsetY, visible.right - visible.left, visible.bottom - visible.top)
      context.clip()
      if (source !== null && source !== undefined) {
        try {
          context.drawImage(source, x, y, w, h)
        } catch {
          context.fillStyle = item.placeholder ?? 'rgba(127,127,127,0.25)'
          context.fillRect(x, y, w, h)
        }
      }
      context.restore()
    }

    function paintText(context, item, offsetX, offsetY, rowClip, adapt) {
      const clip = item.clip === null ? rowClip : intersectClip(rowClip, item.clip)
      if (clip === null) return
      const style = item.style
      context.save()
      context.beginPath()
      context.rect(clip.left + offsetX, clip.top + offsetY, clip.right - clip.left, clip.bottom - clip.top)
      context.clip()
      context.font = item.font
      context.fillStyle = adapt(style.color)
      context.textAlign = 'left'
      const lines = item.lines
      const align = style.textAlign
      for (const line of lines) {
        if (line.text.trim() === '') continue
        const textWidth = context.measureText(line.text).width
        let x = line.left + offsetX
        if (align === 'center') x = line.left + (line.width - textWidth) / 2 + offsetX
        else if (align === 'right' || align === 'end') x = line.left + line.width - textWidth + offsetX
        const y = line.top + line.height / 2 + offsetY
        context.fillText(line.text, x, y)
        if (style.textDecorationLine.includes('underline')) {
          context.fillRect(x, y + line.height * 0.32, textWidth, Math.max(1, px(style.fontSize) / 14))
        }
      }
      context.restore()
    }

    /**
     * Walk one row and record the boxes, images and text lines to paint.
     * @param {object} snapshot accumulator for the row
     * @param {Node} node current DOM node
     * @param {object|null} clip inherited clip rectangle
     * @param {boolean} inPre whether an ancestor established preformatted text
     */
    function collectPaintItems(snapshot, node, clip, inPre) {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.nodeValue ?? ''
        if (text.trim() === '') return
        const parent = node.parentElement
        if (parent === null) return
        const style = window.getComputedStyle(parent)
        if (!isVisible(style) || style.color === 'rgba(0, 0, 0, 0)') return
        const rects = clientRectsOfText(node)
        if (rects.length === 0) return
        const mode = style.whiteSpace.startsWith('pre') ? style.whiteSpace : 'normal'
        const width = mode === 'pre'
          ? availableWidthOf(parent, style, rects[0].width)
          : Math.max(availableWidthOf(parent, style, rects[0].width), rects[0].width)
        snapshot.texts.push({
          style,
          font: fontOf(style),
          clip,
          lines: layoutTextLines(node, text, rects, style, { mode, width }),
        })
        return
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return
      const element = node
      // Elements marked excluded (e.g. a turn tail's action icons) keep their
      // layout but are left out of the capture.
      if (element.hasAttribute(EXCLUDE_ATTR)) return
      if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE' || element.tagName === 'LINK') return
      const style = window.getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden') return
      const rect = element.getBoundingClientRect()
      if (element.tagName === 'IMG') {
        if (finiteRect(rect)) snapshot.images.push({ kind: 'image', node: element, rect, clip })
        return
      }
      if (element.tagName === 'CANVAS' && finiteRect(rect)) {
        snapshot.images.push({ kind: 'image', node: element, rect, clip })
        return
      }
      if (element.tagName === 'SVG' || element.tagName === 'svg') {
        // Icons are SVG; drawing the live element paints a placeholder block,
        // so each one is rasterized from its own markup with resolved colors.
        if (finiteRect(rect)) snapshot.images.push({ kind: 'svg', node: element, rect, clip })
        return
      }
      // Layout-less wrappers (display: contents) carry children but no box, so
      // they must neither paint nor establish a clip.
      if (!finiteRect(rect)) {
        for (const child of element.childNodes) collectPaintItems(snapshot, child, clip, inPre)
        return
      }
      const background = parseColor(style.backgroundColor)
      const borders = bordersOf(style)
      const hasBorder = Object.values(borders).some((side) => side.width > 0 && side.color !== null)
      if ((background !== null || hasBorder) && style.display !== 'inline') {
        snapshot.clips.push({
          kind: 'box',
          rect,
          clip,
          background: background === null ? null : background.css,
          borders,
          radii: {
            tl: px(style.borderTopLeftRadius),
            tr: px(style.borderTopRightRadius),
            br: px(style.borderBottomRightRadius),
            bl: px(style.borderBottomLeftRadius),
          },
          hairlines: hairlinesOf(style.boxShadow),
        })
      }
      const ownClip = clipOf(style, rect)
      const nextClip = ownClip === null ? clip : (clip === null ? ownClip : intersectClip(clip, ownClip) ?? clip)
      const preformatted = inPre || style.whiteSpace.startsWith('pre')
      const listMarker = listMarkerOf(element, style)
      if (listMarker !== null) snapshot.texts.push(listMarker)
      for (const child of element.childNodes) collectPaintItems(snapshot, child, nextClip, preformatted)
    }

    function bordersOf(style) {
      const side = (name) => {
        const parsed = parseColor(style.getPropertyValue(`border-${name}-color`))
        return {
          width: px(style.getPropertyValue(`border-${name}-width`)),
          color: parsed === null || style.getPropertyValue(`border-${name}-style`) === 'none' ? null : parsed.css,
        }
      }
      return { Top: side('top'), Right: side('right'), Bottom: side('bottom'), Left: side('left') }
    }

    /** Split a shadow list on top-level commas (rgba(...) keeps its own commas). */
    function splitShadows(value) {
      const parts = []
      let depth = 0
      let start = 0
      for (let index = 0; index < value.length; index++) {
        const character = value[index]
        if (character === '(') depth++
        else if (character === ')') depth = Math.max(depth - 1, 0)
        else if (character === ',' && depth === 0) {
          parts.push(value.slice(start, index).trim())
          start = index + 1
        }
      }
      parts.push(value.slice(start).trim())
      return parts.filter((part) => part !== '')
    }

    /**
     * Keep only the hairline shadows DSH uses for separators and outlines:
     * `inset 0 -1px 0 <color>`, `0 0 0 1px <color>`, and their variants. Soft
     * shadows are dropped because they cannot be painted faithfully.
     */
    function hairlinesOf(value) {
      if (typeof value !== 'string' || value === '' || value === 'none') return []
      const pattern = /^(inset\s+)?(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?(?:\s+(-?[\d.]+)px)?\s+(.+)$/i
      const hairlines = []
      for (const part of splitShadows(value)) {
        const match = pattern.exec(part)
        if (match === null) continue
        const inset = match[1] !== undefined
        const x = Number(match[2])
        const y = Number(match[3])
        const blur = match[4] === undefined ? 0 : Number(match[4])
        const spread = match[5] === undefined ? 0 : Number(match[5])
        const color = match[6].trim()
        if (!Number.isFinite(x) || !Number.isFinite(y) || blur > 2 || spread > 3) continue
        const width = Math.max(spread, 1)
        if (x === 0 && y !== 0 && spread === 0 && blur === 0) {
          hairlines.push({ kind: 'edge', side: y < 0 ? 'bottom' : 'top', width, color })
          continue
        }
        if (y === 0 && x !== 0 && spread === 0 && blur === 0) {
          hairlines.push({ kind: 'edge', side: x < 0 ? 'right' : 'left', width, color })
          continue
        }
        if (x === 0 && y === 0) {
          hairlines.push({ kind: 'outline', width: inset ? Math.max(width, 1) : Math.max(width, 1), color })
        }
      }
      return hairlines
    }

    function listMarkerOf(element, style) {
      const parent = element.parentElement
      if (parent === null) return null
      if (element.tagName !== 'LI') return null
      const listStyle = window.getComputedStyle(parent).listStyleType
      if (listStyle === 'none' || style.listStyleType === 'none') return null
      const rect = element.getBoundingClientRect()
      if (!finiteRect(rect)) return null
      const ordered = listStyle !== 'disc' && listStyle !== 'circle' && listStyle !== 'square'
      const index = [...parent.children].filter((child) => child.tagName === 'LI').indexOf(element) + 1
      const text = ordered ? `${index}.` : '•'
      const size = px(style.fontSize)
      const lineHeight = px(style.lineHeight) || size * 1.5
      const width = size * 1.4
      return {
        style,
        font: fontOf(style),
        clip: null,
        lines: [{
          text,
          left: rect.left - width,
          top: rect.top,
          width,
          height: lineHeight,
        }],
      }
    }

    function layoutTextLines(node, text, rects, style, options) {
      const font = fontOf(style)
      const letterSpacing = px(style.letterSpacing)
      const lines = []
      const first = rects[0]
      const mode = options.mode
      const available = Math.max(options.width, 1)
      // A non-wrapping `pre` block reports the full content width through its
      // own line box; use it so one source line is never split.
      const preWidth = Math.max(first.width, available)
      if (mode === 'pre' || mode === 'pre-wrap' || mode === 'pre-line') {
        // Preformatted content keeps its own line breaks: split at them first,
        // then only split what overflows (never for a non-wrapping `pre` line).
        const output = []
        for (const segment of text.replace(/\r\n?/gu, '\n').split('\n')) {
          if (segment.trim() === '') { output.push(''); continue }
          if (mode === 'pre') {
            output.push(...wrapByCharacter(segment, preWidth, font, letterSpacing))
            continue
          }
          const inner = mode === 'pre-line' ? segment.replace(/[ \t]+/gu, ' ') : segment
          output.push(...wrapText(inner, available, font, letterSpacing))
        }
        const step = px(style.lineHeight) > 0 ? px(style.lineHeight) : (px(style.fontSize) || 14) * 1.5
        return output.map((lineText, index) => ({
          text: lineText,
          left: first.left,
          top: first.top + step * index,
          width: available,
          height: step,
        }))
      }
      if (rects.length === 1) {
        if (text.trim() === '') return []
        lines.push({ text: text.trimEnd(), left: first.left, top: first.top, width: first.width, height: first.height })
        return lines
      }
      // Each client rect is one rendered line; fit the text into its width.
      const widest = Math.max(...rects.map((rect) => rect.width), 1)
      const step = first.height > 0 ? first.height : (px(style.fontSize) || 14) * 1.5
      let remaining = text
      let lineIndex = 0
      while (remaining !== '' && lineIndex < 400) {
        const rect = rects[Math.min(lineIndex, rects.length - 1)]
        const isLastRect = lineIndex >= rects.length - 1
        const width = isLastRect ? widest : Math.max(rect.width, 1)
        if (domMeasure(font, letterSpacing, remaining) <= width) {
          lines.push({ text: remaining.trimEnd(), left: rect.left, top: rect.top, width, height: step })
          break
        }
        const pieces = wrapText(remaining, width, font, letterSpacing)
        const head = pieces[0] ?? remaining
        lines.push({ text: head.trimEnd(), left: rect.left, top: rect.top, width, height: step })
        remaining = remaining.slice(head.length)
        lineIndex++
      }
      return lines
    }

    /** The width a text node can use before wrapping, from its containing box. */
    function availableWidthOf(parent, style, fallback) {
      const box = parent.getBoundingClientRect()
      const padding = px(style.paddingLeft) + px(style.paddingRight)
      const border = px(style.borderLeftWidth) + px(style.borderRightWidth)
      const width = box.width - padding - border
      if (Number.isFinite(width) && width > 8) return width
      return Math.max(fallback - padding - border, 8)
    }

    function blobToBase64(blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          const result = typeof reader.result === 'string' ? reader.result : ''
          const comma = result.indexOf(',')
          resolve(comma >= 0 ? result.slice(comma + 1) : result)
        }
        reader.onerror = () => reject(reader.error ?? new Error('read failed'))
        reader.readAsDataURL(blob)
      })
    }

    /** Localize one Host save failure by its stable error code. */
    function saveErrorText(strings, result) {
      const code = typeof result?.code === 'string' ? result.code : ''
      return strings.saveErrors?.[code] ?? (typeof result?.message === 'string' ? result.message : '')
    }

    function triggerDownload(blob, filename) {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => { URL.revokeObjectURL(url) }, 2000)
    }

    function nowStamp(date) {
      const pad = (value) => String(value).padStart(2, '0')
      return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
    }

    // --------------------------------------------------------------------- //
    // React surface
    // --------------------------------------------------------------------- //

    /** The Desktop shell's native save bridge, when this page runs inside it. */
    function desktopFileSave() {
      const bridge = window.dshDesktop
      const actions = bridge?.fileActions
      if (typeof actions?.save !== 'function') return null
      return (request) => actions.save(request)
    }

    function PreviewDialog({ strings, shot, onClose }) {
      const [status, setStatus] = useState(null)
      const [busy, setBusy] = useState(false)
      const primaryRef = useRef(null)
      const sessionIdRef = useRef(shot.sessionId)
      const closeTimer = useRef(null)
      const nativeSave = desktopFileSave()

      useEffect(() => {
        primaryRef.current?.focus()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          if (closeTimer.current !== null) {
            clearTimeout(closeTimer.current)
            closeTimer.current = null
          }
        }
      }, [onClose])

      /** Show one success line, then close the preview shortly after it. */
      const succeedAndClose = useCallback((text) => {
        setStatus({ tone: 'ok', text })
        if (closeTimer.current !== null) clearTimeout(closeTimer.current)
        closeTimer.current = setTimeout(() => {
          closeTimer.current = null
          onClose()
        }, 900)
      }, [onClose])

      const save = useCallback(async () => {
        setBusy(true)
        setStatus(null)
        try {
          const data = await blobToBase64(shot.blob)
          const response = await fetch(SAVE_ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              sessionId: sessionIdRef.current,
              filename: shot.filename,
              mediaType: 'image/png',
              data,
            }),
          })
          const result = await response.json().catch(() => ({}))
          if (!response.ok || result.ok !== true) {
            throw new Error(saveErrorText(strings, result) || `HTTP ${response.status}`)
          }
          const savedPath = result.path || result.name || shot.filename
          succeedAndClose(strings.saved(savedPath))
        } catch (error) {
          setStatus({ tone: 'error', text: strings.saveFailed + String(error instanceof Error ? error.message : error) })
        } finally {
          setBusy(false)
        }
      }, [shot, strings, succeedAndClose])

      const saveAs = useCallback(async () => {
        if (nativeSave === null) {
          triggerDownload(shot.blob, shot.filename)
          succeedAndClose(strings.downloaded)
          return
        }
        setBusy(true)
        setStatus(null)
        const url = URL.createObjectURL(shot.blob)
        try {
          const result = await nativeSave({
            url,
            mode: 'saveAs',
            name: shot.filename,
            mediaType: 'image/png',
          })
          if (result?.status === 'saved') {
            succeedAndClose(strings.savedAs(String(result.path ?? shot.filename)))
          } else if (result?.status !== 'cancelled') {
            setStatus({ tone: 'error', text: strings.saveAsFailed + String(result?.status ?? 'unknown') })
          }
        } catch (error) {
          setStatus({ tone: 'error', text: strings.saveAsFailed + String(error instanceof Error ? error.message : error) })
        } finally {
          URL.revokeObjectURL(url)
          setBusy(false)
        }
      }, [nativeSave, shot, strings, succeedAndClose])

      const copy = useCallback(async () => {
        try {
          if (navigator.clipboard === undefined || typeof ClipboardItem === 'undefined') throw new Error('unsupported')
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': shot.blob })])
          succeedAndClose(strings.copied)
        } catch {
          setStatus({ tone: 'error', text: strings.copyFailed })
        }
      }, [shot, strings, succeedAndClose])

      const download = useCallback(() => { triggerDownload(shot.blob, shot.filename) }, [shot])

      return createPortal(h('div', {
        className: 'dsh-longshot-dialog-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
      }, h('div', {
        className: 'dsh-longshot-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': strings.previewTitle,
      },
      h('div', { className: 'dsh-longshot-dialog-head' },
        h('span', { className: 'dsh-longshot-dialog-title' }, strings.previewTitle),
        h('span', { className: 'dsh-longshot-dialog-meta' }, strings.size(shot.width, shot.height)),
      ),
      h('div', { className: 'dsh-longshot-dialog-body' },
        h('img', { className: 'dsh-longshot-preview', src: shot.url, alt: strings.previewTitle }),
      ),
      status === null ? null : h('div', { className: 'dsh-longshot-status', 'data-tone': status.tone, role: 'status' }, status.text),
      h('div', { className: 'dsh-longshot-dialog-actions' },
        h('button', { type: 'button', className: 'dsh-longshot-button', onClick: onClose }, strings.close),
        h('button', { type: 'button', className: 'dsh-longshot-button', disabled: busy, onClick: save },
          busy ? strings.saving : strings.save),
        nativeSave !== null
          ? h('button', { type: 'button', className: 'dsh-longshot-button', 'data-tone': 'primary', disabled: busy, onClick: saveAs },
            strings.saveAs)
          : h('button', { type: 'button', className: 'dsh-longshot-button', 'data-tone': 'primary', disabled: busy, onClick: download },
            strings.saveAsWeb),
        h('button', {
          type: 'button', className: 'dsh-longshot-button', 'data-tone': 'primary',
          disabled: busy, onClick: copy, ref: primaryRef,
        }, strings.copy),
      ),
      )), document.body)
    }

    function languageIdOf(locale) {
      return String(locale.getLocale()?.active ?? 'en').toLowerCase()
    }
    function languageOf(locale) {
      const active = languageIdOf(locale)
      if (active.startsWith('zh')) return 'zh'
      if (active.startsWith('ja')) return 'ja'
      return 'en'
    }

    function stringsFor(locale) {
      return LOCALE[languageOf(locale)]
    }

    /**
     * Keep a render crash inside this plugin: without a boundary the slot
     * machinery removes the whole entry (button and dialog alike), which reads
     * as "everything disappeared".
     */
    class ToolbarBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error) {
        console.error('[dsh-longshot] render failed:', error)
        // Let the toolbar drop the state that crashed it (for example a broken
        // preview), so the entry returns once the reader dismisses the notice.
        if (typeof this.props.onError === 'function') this.props.onError(error)
      }

      render() {
        if (this.state.error !== null) {
          const message = this.state.error instanceof Error ? this.state.error.message : String(this.state.error)
          return h('div', { className: 'dsh-longshot-bar' },
            h('span', { className: 'dsh-longshot-overlay-error', role: 'status' },
              (this.props.strings?.failed ?? 'dsh-longshot: ') + message),
            h('button', {
              type: 'button',
              className: 'dsh-longshot-button',
              onClick: () => this.setState({ error: null }),
            }, this.props.strings?.close ?? 'Close'),
          )
        }
        return this.props.children
      }
    }

    function Toolbar({ sessionId, locale, preferences }) {
      useSyncExternalStore(
        (listener) => locale.subscribe(listener),
        () => languageIdOf(locale),
      )
      const strings = stringsFor(locale)
      const palette = useSyncExternalStore(
        (listener) => preferences.subscribe(listener),
        () => preferences.get(),
      )
      const [mode, setMode] = useState(false)
      const [count, setCount] = useState(0)
      const [working, setWorking] = useState(false)
      const [shot, setShot] = useState(null)
      const [error, setError] = useState(null)
      const rootRef = useRef(null)
      const disposeRef = useRef(null)
      const scopeRef = useRef(null)

      const clearSelection = useCallback((scope) => {
        if (!(scope instanceof Element)) return
        scope.querySelectorAll(`[${SELECTED_ATTR}]`).forEach((row) => {
          row.removeAttribute(SELECTED_ATTR)
          row.removeAttribute(INDEX_ATTR)
        })
      }, [])

      const leave = useCallback(() => {
        if (disposeRef.current !== null) {
          disposeRef.current()
          disposeRef.current = null
        }
        const scope = scopeRef.current
        if (scope instanceof Element) {
          scope.removeAttribute(MODE_ATTR)
          clearSelection(scope)
        }
        setMode(false)
        setCount(0)
        setError(null)
      }, [clearSelection])

      useEffect(() => () => { if (disposeRef.current !== null) disposeRef.current() }, [])

      const enter = useCallback(() => {
        const scope = findConversationScope(rootRef.current)
        if (!(scope instanceof Element)) return
        scopeRef.current = scope
        scope.setAttribute(MODE_ATTR, 'on')
        clearSelection(scope)
        const onClick = (event) => {
          const target = event.target
          if (!(target instanceof Element)) return
          if (isInteractiveTarget(target)) return
          const row = target.closest('[data-chat-flow-key]')
          if (row === null || !(row instanceof HTMLElement) || !scope.contains(row)) return
          event.preventDefault()
          event.stopPropagation()
          if (row.hasAttribute(SELECTED_ATTR)) {
            row.removeAttribute(SELECTED_ATTR)
            row.removeAttribute(INDEX_ATTR)
          } else {
            row.setAttribute(SELECTED_ATTR, '')
          }
          // Badges follow the document order, which is the order the capture
          // uses, so the numbers on screen match the image.
          const pickedRows = selectedRows(scope)
          pickedRows.forEach((other, position) => other.setAttribute(INDEX_ATTR, String(position + 1)))
          setCount(pickedRows.length)
        }
        document.addEventListener('click', onClick, true)
        disposeRef.current = () => { document.removeEventListener('click', onClick, true) }
        setMode(true)
        setCount(0)
        setError(null)
      }, [clearSelection])

      const selectAll = useCallback(() => {
        const scope = scopeRef.current
        if (!(scope instanceof Element)) return
        collectRows(scope).forEach((row) => row.setAttribute(SELECTED_ATTR, ''))
        selectedRows(scope).forEach((row, index) => row.setAttribute(INDEX_ATTR, String(index + 1)))
        setCount(scope.querySelectorAll(`[${SELECTED_ATTR}]`).length)
      }, [])

      const clear = useCallback(() => {
        clearSelection(scopeRef.current)
        setCount(0)
      }, [clearSelection])

      const run = useCallback(async () => {
        const scope = scopeRef.current
        if (!(scope instanceof Element)) return
        const picked = [...scope.querySelectorAll(`[${SELECTED_ATTR}]`)]
        if (picked.length === 0) {
          setError(strings.none)
          return
        }
        setWorking(true)
        setError(null)
        try {
          // Document order, not click order: the image must read like the
          // conversation, so the sequence matches what the transcript shows.
          const keys = selectedRows(scope)
            .map((row) => row.getAttribute('data-chat-flow-key'))
            .filter((key) => typeof key === 'string' && key !== '')
          // Clear the selection chrome before measuring/painting: its padding
          // and tint live on the rows and would otherwise be captured. Mode
          // stays on so a generation failure is still reported in the toolbar.
          scope.removeAttribute(MODE_ATTR)
          clearSelection(scope)
          const result = await renderLongScreenshot({
            scope,
            keys,
            strings,
            palette,
            stamp: nowStamp(new Date()),
          })
          const url = URL.createObjectURL(result.blob)
          setShot({ ...result, url, sessionId })
          leave()
        } catch (failure) {
          setError(strings.failed + String(failure instanceof Error ? failure.message : failure))
        } finally {
          setWorking(false)
        }
      }, [leave, palette, sessionId, strings])

      return h(ToolbarBoundary, { strings, onError: () => { setShot(null) } },
        h('div', { className: 'dsh-longshot-bar', ref: rootRef },
          mode
            ? h('span', { className: 'dsh-longshot-overlay', role: 'toolbar', 'aria-label': strings.button },
              h('span', { className: 'dsh-longshot-overlay-tip' }, strings.tip),
              h('span', { className: 'dsh-longshot-overlay-count' }, strings.selected(count)),
              h('button', { type: 'button', className: 'dsh-longshot-button', onClick: selectAll }, strings.selectAll),
              h('button', { type: 'button', className: 'dsh-longshot-button', onClick: clear, disabled: count === 0 }, strings.clear),
              h('button', { type: 'button', className: 'dsh-longshot-button', onClick: leave }, strings.exit),
              h('button', {
                type: 'button', className: 'dsh-longshot-button', 'data-tone': 'primary',
                disabled: working || count === 0, onClick: run,
              }, working ? strings.generatingShort : strings.generate),
              error === null ? null : h('span', { className: 'dsh-longshot-overlay-error', role: 'status' }, error),
            )
            : h('button', { type: 'button', className: 'dsh-longshot-button', onClick: enter, title: strings.button },
              h(CameraIcon, { size: 14 }),
              h('span', null, strings.button),
            ),
          shot === null ? null : h(PreviewDialog, {
            strings,
            shot,
            onClose: () => {
              URL.revokeObjectURL(shot.url)
              setShot(null)
            },
          }),
        ),
      )
    }

    // --------------------------------------------------------------------- //
    // Settings section: screenshot palette
    // --------------------------------------------------------------------- //

    const SETTINGS_OPTIONS = ['auto', 'light', 'dark']

    function SettingsSection({ preferences, locale }) {
      useSyncExternalStore(
        (listener) => locale.subscribe(listener),
        () => languageIdOf(locale),
      )
      const strings = stringsFor(locale)
      const current = useSyncExternalStore(
        (listener) => preferences.subscribe(listener),
        () => preferences.get(),
      )
      const [status, setStatus] = useState(null)

      const choose = useCallback((next) => {
        preferences.set(next)
        setStatus(strings.settingsSaved)
      }, [preferences, strings])

      const labelFor = (value) => value === 'auto'
        ? strings.themeAuto
        : value === 'light' ? strings.themeLight : strings.themeDark
      const resolved = current === 'light' || current === 'dark'
        ? current
        : isDarkColor(window.getComputedStyle(document.body).backgroundColor) ? 'dark' : 'light'

      return h('section', { className: 'dsh-longshot-settings' },
        h('header', { className: 'dsh-longshot-settings-head' },
          h('h2', { className: 'dsh-longshot-settings-title' }, strings.settingsTitle),
          h('p', { className: 'dsh-longshot-settings-intro' }, strings.settingsIntro),
        ),
        h('div', { className: 'dsh-longshot-settings-card' },
          h('div', { className: 'dsh-longshot-settings-row' },
            h('span', { className: 'dsh-longshot-settings-label' }, strings.themeLabel),
            h('div', { className: 'dsh-longshot-segmented', role: 'radiogroup', 'aria-label': strings.themeLabel },
              SETTINGS_OPTIONS.map((value) => h('button', {
                key: value,
                type: 'button',
                role: 'radio',
                'aria-checked': current === value ? 'true' : 'false',
                className: 'dsh-longshot-segment',
                'data-active': current === value ? '' : undefined,
                onClick: () => choose(value),
              }, labelFor(value))),
            ),
          ),
          h('p', { className: 'dsh-longshot-settings-hint' }, strings.themeHint),
          h('div', { className: 'dsh-longshot-settings-preview' },
            h('span', { className: 'dsh-longshot-settings-label' }, strings.themePreview),
            h('span', {
              className: 'dsh-longshot-preview-chip',
              'data-palette': resolved,
              'aria-hidden': 'true',
            }, h('span', { className: 'dsh-longshot-preview-chip-dot' }),
              h('span', { className: 'dsh-longshot-preview-chip-line' }),
              h('span', { className: 'dsh-longshot-preview-chip-line is-short' })),
          ),
          status === null
            ? null
            : h('p', { className: 'dsh-longshot-settings-hint', role: 'status' }, status),
        ),
      )
    }

    function installStyles() {
      const existing = document.getElementById(STYLE_ID)
      if (existing !== null) existing.remove()
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = CSS
      document.head.appendChild(style)
      return () => { style.remove() }
    }

    /**
     * Screenshot palette preference. The plugin owns no Host configuration
     * schema, so the value lives in this profile's browser storage and is
     * read by both the composer button and the settings section.
     */
    const PREFERENCE_KEY = 'dsh-longshot.preference'
    const PREFERENCE_VALUES = ['auto', 'light', 'dark']

    function createPreferenceStore() {
      let current = readPreference()
      const listeners = new Set()
      const store = {
        get: () => current,
        set: (next) => {
          if (!PREFERENCE_VALUES.includes(next) || next === current) return
          current = next
          writePreference(next)
          for (const listener of [...listeners]) listener()
        },
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
      return store
    }

    function readPreference() {
      try {
        const stored = window.localStorage.getItem(PREFERENCE_KEY)
        return PREFERENCE_VALUES.includes(stored) ? stored : 'auto'
      } catch {
        return 'auto'
      }
    }

    function writePreference(value) {
      try {
        window.localStorage.setItem(PREFERENCE_KEY, value)
      } catch {
        // Storage may be unavailable under a hardened origin; the choice stays in memory.
      }
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const preferences = createPreferenceStore()
        ctx.effect(() => installStyles(), 'dsh-longshot: styles')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'dsh-longshot',
          order: 20,
        }, (props) => h(Toolbar, { sessionId: props.sessionId, locale: ctx.locale, preferences })))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-longshot',
          order: 30,
          label: () => (languageOf(ctx.locale) === 'zh' ? '长截图' : 'Long screenshot'),
          inject: () => ({ preferences, locale: ctx.locale }),
        }, SettingsSection))
      },
    }
  },
})
