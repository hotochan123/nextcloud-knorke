/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 648: a tool switched by its letter (a key with the canvas
 * focus and nothing selected, scene/InputController.js) never switches
 * unnoticed: a short notice "Tool: Shape (S)" (toast hook tool; it hides the
 * previous one) and the tool's button lights up briefly (Toolbar.vue, prop
 * flash: the object returned here).
 */
import { t } from '../util/l10n.js'
import { shortcut } from '../util/shortcuts.js'
import { showInfo } from '../util/toast.js'
import { toolLabel } from './labels.js'

/** How long (ms) the notice of a tool letter stays. */
export const TOOL_NOTICE_MS = 2500

/**
 * @param {string} tool the tool the letter switched to
 * @param {boolean} apple Apple platform (util/device.js isApplePlatform)
 * @param {{n: number, toast: ?object}|null} [last] what the previous call returned
 * @param {Function} [info] the toast (util/toast.js showInfo)
 * @return {{tool: string, n: number, toast: ?object}} the flash of the toolbar (n counts the switches)
 */
export function toolKeyNotice(tool, apple, last = null, info = showInfo) {
	last?.toast?.hideToast?.()
	const hint = shortcut(tool, apple)?.hint ?? ''
	const toast = info(t('knorke', 'Tool: {tool} ({shortcut})', { tool: toolLabel(tool), shortcut: hint }), { hook: 'tool', timeout: TOOL_NOTICE_MS })
	return { tool, n: (last?.n ?? 0) + 1, toast }
}
