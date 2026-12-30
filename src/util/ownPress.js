/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Factory job 783: a view that opens at a finger's lift. The browser sends the
 * tap's mousedown and click only after the lift, to whatever lies under the
 * finger by then: the view that just opened. ownPress() lets a view take only
 * presses that began in it; it goes by where the press began, never by time,
 * so a slow phone is no different and the first own tap works at once.
 */
/**
 * @return {{down: function(): void, click: function(MouseEvent): void}} for the view's root, capture phase: down
 *   takes pointerdown, click takes mousedown and click and stops them until a press began in the view; a click
 *   without a pointer (detail 0: keyboard, screen reader) always passes
 */
export function ownPress() {
	let own = false
	return {
		down() {
			own = true
		},
		click(e) {
			if (own || (e.type === 'click' && e.detail === 0)) return
			e.preventDefault()
			e.stopPropagation()
		},
	}
}
