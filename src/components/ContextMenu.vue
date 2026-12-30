<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<div ref="root"
		class="knorke-contextmenu"
		role="menu"
		:aria-label="name"
		data-knorke-menu="context"
		:data-knorke-menu-target="menu.id === null ? '' : menu.id"
		:data-knorke-menu-at="atAttr"
		:data-knorke-menu-level="level"
		@keydown="onKey"
		@mousedown="onRootDown"
		@contextmenu.prevent>
		<template v-for="(e, i) in items" :key="e.name">
			<div v-if="e.sep" class="knorke-contextmenu__sep" role="separator" data-knorke-menu-sep />
			<button :ref="(el) => setItem(el, i)"
				type="button"
				:role="e.checked === null ? 'menuitem' : 'menuitemcheckbox'"
				class="knorke-contextmenu__item"
				:class="{ 'knorke-contextmenu__item--danger': e.name === 'delete', 'knorke-contextmenu__item--back': e.name === 'export-back' }"
				:tabindex="i === active ? 0 : -1"
				:aria-checked="e.checked === null ? undefined : String(e.checked)"
				:aria-keyshortcuts="e.aria"
				:aria-disabled="e.blocked ? 'true' : undefined"
				:aria-haspopup="e.name === 'export' ? 'menu' : undefined"
				:title="e.title"
				:data-knorke-menu-item="e.name"
				:data-knorke-submenu-back="e.name === 'export-back' ? '' : undefined"
				@focus="active = i"
				@click="(ev) => activate(e.name, ev)">
				<span v-if="e.name === 'export-back'"
					class="knorke-contextmenu__chevron"
					aria-hidden="true">
					<svg viewBox="0 0 24 24"
						width="20"
						height="20"
						focusable="false">
						<path :d="icons.chevronLeft" fill="currentColor" />
					</svg>
				</span>
				<span v-if="checkColumn"
					class="knorke-contextmenu__check"
					aria-hidden="true">
					<svg v-if="e.checked === true"
						viewBox="0 0 24 24"
						width="20"
						height="20"
						focusable="false">
						<path :d="checkPath" fill="currentColor" />
					</svg>
				</span>
				<span class="knorke-contextmenu__label">{{ e.label }}</span>
				<span v-if="e.hint"
					class="knorke-contextmenu__key"
					aria-hidden="true">{{ e.hint }}</span>
				<span v-if="e.name === 'export'"
					class="knorke-contextmenu__chevron"
					aria-hidden="true">
					<svg viewBox="0 0 24 24"
						width="20"
						height="20"
						focusable="false">
						<path :d="icons.chevronRight" fill="currentColor" />
					</svg>
				</span>
			</button>
		</template>
	</div>
</template>

<script setup>
/*
 * Context menu of the canvas (SPEC-M1 §6.6 ContextMenu.vue, §6.8, §6.11,
 * §6.12; stage 4, R19 T4-02/T4-03), opened by the scene's intent
 * contextMenu (right click, macOS Ctrl+click, the context-menu key or
 * Shift+F10 with the canvas focus; mode edit only, never on touch except a
 * finger held on a cell of the one selected table, job 173). (Job 588) The
 * menu of views of a project plan or chronology (menu.spot tl-read or
 * ch-read: its views and exports, contextbar.js READ_SPOTS) opens in every
 * mode and role, by a right click or a held finger.
 *
 * - Place: a sibling of .knorke-canvas in .knorke-board, never inside the
 *   scene container (the canvas's pointer and key logic must not see it).
 * - Position: top left corner at canvas rect + `at`; mirrored at an axis
 *   where it does not fit, then pushed into the viewport (cut down to the
 *   board, which clips) with an 8 px margin (menu.js placeMenu). Before it
 *   is measured, its max-height is set inline from the same bounds less the
 *   margin above and below (border box): in a very low window the whole menu
 *   still fits and scrolls; the CSS limit is the fallback.
 * - Job 230 (redesign): the entries come in the groups of contextbar.js
 *   menuGroups: on items the groups of the context bar's "…" in the same
 *   order (plus the moderators' unlocks, the entries of the point and the
 *   exports before "Delete", which is last and in the error colour); on
 *   the empty canvas "Mouse wheel", the mass unlocks, then "Show grid" and
 *   "Snap to grid". "Paste here", "Add note here", the comment and template
 *   entries, "Select all", "Show everything", the cursors switch and the
 *   count line left it (keys, tools, the top bar and the zoom bar have them).
 * - Entries: contextbar.js menuEntries(selection, id), the same source as
 *   the context bar; unavailable entries are missing. "Paste here" only
 *   where the browser lets a click read the clipboard (canPaste). (M2,
 *   R20) "Unlock" names the locker (contextbar.js unlockLabel); a long
 *   label stays on one line, cut with an ellipsis, the full text in its
 *   title. (M2, R20 Gruppieren) "Group items" and "Ungroup" stay when
 *   blocked (the user's wish, the one exception to "missing, never
 *   disabled"): aria-disabled="true" and the reason as title
 *   (contextbar.js menuBlocked); activating one (click, Enter) emits the
 *   action as usual, the session closes the menu and shows the toast
 *   group-blocked. (Job 044, job 062) "Unlock all" (last in the board
 *   menu), "Unlock all in this frame" (on a frame before "Zoom to
 *   selection"; in the board menu for the frame under the point, before
 *   "Unlock all") and "Unlock all locked by {name}" (on an item someone else
 *   locked, after "Unlock") only while menu.unlockAll / menu.unlockFrame /
 *   menu.unlockBy count something a moderator may unlock (the state when
 *   the session reported the menu): plain entries, no shortcut. Only
 *   "Unlock all locked by {name}" has a title, its full label
 *   (menu.unlockByName is someone's display name, a long one is cut like
 *   "Unlock (locked by …)").
 * - Grid (board menu only, M2, SPEC-M1 §1.2 (R12)): the entry "Show grid"
 *   (menu.grid, the state when the session reported the menu) and, only
 *   while the grid is shown, after it "Snap to grid" (menu.gridSnap), then
 *   (job 147) "Show other people's cursors" (menu.cursors; only the mass
 *   unlocks follow, job 062) are role=menuitemcheckbox with aria-checked
 *   "true"/"false"; their labels stay the same in both states, "Show grid"
 *   and the cursors entry show their single key (G, C). While an entry of the menu has a state
 *   (checked ≠ null), every entry starts with the check column
 *   (aria-hidden, 16 × 16 px), so the labels line up; only the checked one
 *   holds the check mark (inline SVG in currentColor, icons.check). The
 *   menu on items has no such column. (Job 154) Between the grid entries and
 *   the cursors entry, "Mouse wheel: Automatic" / "…: Zoom" / "…: Pan"
 *   (menu.wheel) is a plain role=menuitem without aria-checked and key that
 *   names the stage; activating it switches to the next one.
 * - (Job 173) On a cell of the one selected table (menu.table) the table
 *   entries follow "Send to back": the row and column inserts and deletes
 *   and "Export as CSV" (contextbar.js menuEntries). (Job 182) With a
 *   template right (prop templateRight 'suggest' or 'save') the menu on
 *   items has "Suggest as template …" (admins: "Save as template …") after
 *   "Save as CSV". (Job 189) "Comment" after it on exactly one item of the
 *   five types (selection v2 commentable) and after "Insert template …" in
 *   the board menu (prop canComment); no key.
 * - (Job 639) The exports (contextbar.js menuExports) stand under one entry
 *   "Export" ([data-knorke-menu-item=export], aria-haspopup, a chevron on
 *   the right; "Save as template …" right after it), as "Export ▸" of the
 *   menu "More": activating it (click, tap, Enter, Space, →) emits nothing
 *   and shows in the same list the back entry "Export" ([data-knorke-menu-
 *   item=export-back][data-knorke-submenu-back], a chevron on the left), a
 *   separator and the exports ("As image (PNG)", "As SVG", "As PDF …",
 *   "As BPMN", "As CSV"), the focus on the first export; the back entry or ←
 *   show the root again, the focus on "Export". The root carries
 *   data-knorke-menu-level (root, export); each change of the level places
 *   the menu again at the edge it is anchored with (menu.js keepMenuPlace:
 *   its top, or its bottom when it was mirrored above the point), so the list
 *   never jumps to the other side of the finger; a new intent starts at the root. One export alone stands
 *   in the root itself, "Export as …" (contextbar.js exportRootLabel).
 * - Separators (job 230; the board menu's count line is gone): a
 *   div[role=separator] between two groups, no entry (no button or
 *   tabindex; menuKey never sees it). A press on it, or on the root itself
 *   beside the entries (in both menus: the 4 px padding, the border), keeps
 *   the focus on the
 *   active entry (the root prevents that mousedown, onRootDown); otherwise
 *   the focus would fall to body and Esc and the arrows would no longer
 *   reach the open menu. Not on the root of a menu that can scroll
 *   (menu.js noScrollRange): its scrollbar behaves as before.
 * - Keyboard: WAI-ARIA APG "Menu" with a roving tabindex (menu.js menuKey):
 *   focus on the first entry when it opens, ↓/↑ wrap, Home/End, Enter/Space
 *   activate, Esc and Tab close; these keys never reach the scene
 *   (preventDefault + stopPropagation: its Esc would clear the selection).
 *   Shortcut hints are visible (aria-hidden) and in aria-keyshortcuts.
 * - Closing: Esc, Tab and a pointerdown outside (capture; the event goes on)
 *   emit close with the reason, the board then gives the canvas the focus;
 *   window blur and resize close it as well. Everything else that closes it
 *   (user camera, following, mode, frozen status, selection from another
 *   source, the target gone) is the session's (BoardSession.closeMenu).
 * - Focus on the way out (§6.6 R20, K6): when the menu goes away while the
 *   focus is still inside it, the focus goes to the canvas host without
 *   scrolling, never to body (returnFocus). After Esc, Tab, a click outside
 *   or an entry the focus has already left the menu (focusCanvas, or the
 *   editor of edit-text and note-here): it stays where it is.
 * - Hooks (§6.8): [data-knorke-menu=context] with data-knorke-menu-target
 *   (item id or "") and data-knorke-menu-at ("x,y", whole px), entries
 *   button[role=menuitem][data-knorke-menu-item=<name>] (the check box entries
 *   role=menuitemcheckbox; never data-knorke-action: delete and back are
 *   taken).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { exportRootLabel, menuBlocked, menuExports, menuGroups, menuLabel, menuName, menuShortcut } from './contextbar.js'
import { icons } from './icons.js'
import { intersect, keepMenuPlace, menuKey, menuMaxHeight, noScrollRange, placeMenu } from './menu.js'

const props = defineProps({
	/** {id: string|null, at: [x, y] container px, seq, items, grid, gridSnap, cursors, wheel, unlockAll, unlockFrame, unlockBy, unlockByName, unlockByGuest?, table?} of BoardSession (ui.onContextMenu) */
	menu: { type: Object, required: true },
	/** selection v2 (BoardSession.selectionInfo) */
	selection: { type: Object, default: null },
	/** the canvas host (.knorke-canvas): `at` is relative to its rect */
	host: { type: Object, default: null },
	/** Apple platform: ⌘ hints and Meta+… (util/device.js isApplePlatform) */
	apple: { type: Boolean, default: false },
	/** (job 182) the template right of route 28 ('suggest' | 'save'): save-template on items; null: none */
	templateRight: { type: String, default: null },
})

const emit = defineEmits(['action', 'close'])

/** The check box entries and the key of their state in the menu payload. */
const CHECKS = Object.freeze({ grid: 'grid', 'grid-snap': 'gridSnap', cursors: 'cursors', 'ch-even': 'chEven', 'ch-lens': 'chLens', 'ch-log': 'chLog' })

const root = ref(null)
const active = ref(0)
const itemEls = []

/** (job 639) the level shown: 'root' or the submenu 'export' (in the same list) */
const level = ref('root')

/** the menu's state for contextbar.js (menuGroups, menuExports) */
const env = computed(() => ({
	grid: props.menu.grid, gridSnap: props.menu.gridSnap,
	wheel: props.menu.wheel, unlockAll: props.menu.unlockAll, unlockFrame: props.menu.unlockFrame,
	unlockBy: props.menu.unlockBy, unlockByName: props.menu.unlockByName,
	// job 173: a cell of the one selected table ({rows, cols, locked})
	table: props.menu.table ?? null,
	// job 195: a node of the one selected mind map ({root, kids, folded, locked})
	mindmap: props.menu.mindmap ?? null,
	// job 199: a lane of the one selected frame with lanes ({index, count, locked}; job 208: cols, its column)
	lanes: props.menu.lanes ?? null,
	// job 291: the one selected timeline ({locked})
	timeline: props.menu.timeline ?? null,
	// job 509: the one selected chronology ({locked, scale}) or its event ({locked})
	chrono: props.menu.chrono ?? null,
	chEvent: props.menu.chEvent ?? null,
	// job 182: save-template on items with a template right
	templateRight: props.templateRight,
	// job 520: the menu of a spot's "⋮" (row, col, lane, column, node): only that spot's entries
	spot: props.menu.spot ?? null,
	// job 636: the menu's item shows a cut text
	wholeText: props.menu.wholeText === true,
}))
/** (job 230) the groups of the menu (contextbar.js menuGroups); a separator stands between two groups */
const groups = computed(() => menuGroups(props.selection, props.menu.id ?? null, env.value))
/** (job 639) the entries of "Export ▸" (contextbar.js menuExports) */
const exports = computed(() => menuExports(props.selection, props.menu.id ?? null, env.value))
/** (job 639) the groups of the level shown: the submenu is its back entry, then its exports */
const shown = computed(() => level.value === 'export' ? [['export-back'], exports.value] : groups.value)
const items = computed(() => shown.value.flatMap((g, gi) => g.map((name, k) => {
	// Ctrl/⌘+Shift+L locks while something can be locked: no hint at unlock then (M2, R20)
	const s = name === 'unlock' && (props.selection?.lockable ?? 0) > 0 ? null : menuShortcut(name, props.apple)
	// checked: the state of a check box entry (grid, grid-snap, cursors), null for every other entry
	const key = CHECKS[name]
	const checked = key ? props.menu[key] === true : null
	// (job 151) unlockByGuest: that locker is a guest, the label says "(guest)"; (job 154) wheel names its stage
	// job 639: an export standing alone in the root says "Export as …"
	const label = level.value === 'root' && exports.value.length === 1 && name === exports.value[0] ? exportRootLabel(name) : menuLabel(name, props.selection, { unlockByName: props.menu.unlockByName, unlockByGuest: props.menu.unlockByGuest === true, wheel: props.menu.wheel, templateRight: props.templateRight, mindmap: props.menu.mindmap ?? null, timeline: props.menu.timeline ?? null })
	// a blocked group/ungroup (M2, R20): stays, aria-disabled, the reason as its title
	const blocked = menuBlocked(name, props.selection)
	// unlock and unlock-by name the locker (M2, R20; job 062): a long name is cut with an ellipsis, the full text is the title
	return {
		name, label, hint: s ? s.hint : '', aria: s ? s.aria : null, checked, blocked: blocked !== null,
		title: blocked ?? (name === 'unlock' || name === 'unlock-by' ? label : undefined),
		// (job 230) the first entry of every group but the first has a separator before it
		sep: gi > 0 && k === 0,
	}
})))
/** an entry has a state: every entry gets the check column, so the labels line up */
const checkColumn = computed(() => items.value.some((e) => e.checked !== null))
const checkPath = icons.check
const name = computed(() => menuName(props.menu.id ?? null))
const atAttr = computed(() => Math.round(props.menu.at[0]) + ',' + Math.round(props.menu.at[1]))

/**
 * @param {HTMLElement|null} el entry button
 * @param {number} i its index
 */
function setItem(el, i) {
	itemEls[i] = el
}

/** @param {number} i entry to focus (roving tabindex) */
function focusItem(i) {
	active.value = i
	itemEls[i]?.focus?.({ preventScroll: true })
}

/**
 * Puts the menu at canvas rect + `at` (menu.js placeMenu), relative to its
 * offset parent. First its max-height (inline, border box) is set from the
 * bounds (viewport ∩ board, less the margin above and below; '' when they
 * are no finite numbers: the CSS limit applies), only then is it measured,
 * so a menu taller than the bounds shrinks to them and scrolls. No :style
 * binding on the root: Vue would overwrite the value.
 */
function place(prev = null) {
	const el = root.value
	if (!el || typeof window === 'undefined') {
		return
	}
	const vw = document.documentElement?.clientWidth || window.innerWidth
	const vh = document.documentElement?.clientHeight || window.innerHeight
	const viewport = { left: 0, top: 0, right: vw, bottom: vh }
	const parent = el.offsetParent ?? el.parentElement
	const pr = parent?.getBoundingClientRect?.() ?? viewport
	const canvas = props.host?.getBoundingClientRect?.() ?? pr
	const bounds = intersect(viewport, pr)
	const maxH = menuMaxHeight(bounds)
	el.style.maxHeight = maxH === null ? '' : maxH + 'px'
	const size = { width: el.offsetWidth, height: el.offsetHeight }
	// (job 639) a change of the level keeps the anchored edge (menu.js keepMenuPlace), no mirroring
	const p = prev
		? keepMenuPlace({ prev, size, anchorY: canvas.top + props.menu.at[1], bounds })
		: placeMenu({ canvas, at: props.menu.at, size, bounds })
	el.style.left = Math.round(p.x - pr.left) + 'px'
	el.style.top = Math.round(p.y - pr.top) + 'px'
}

/** Opened or moved by a new intent: place it, focus the first entry. */
function show() {
	place()
	focusItem(0)
}

/**
 * @param {string} entry entry name
 * @param {Event} [ev] activating event
 */
function activate(entry, ev) {
	// job 639: "Export ▸" and its back entry change the level, they reach no one
	if (entry === 'export') {
		openLevel('export')
		return
	}
	if (entry === 'export-back') {
		openLevel('root')
		return
	}
	emit('action', entry, ev ?? null)
}

/**
 * (Job 639) Shows a level in the open menu, placed again (its size
 * changes) at the edge it is anchored with (keepMenuPlace, never mirrored):
 * the submenu with the focus on its first export, the root with the focus on "Export".
 *
 * @param {'root'|'export'} g the level
 */
async function openLevel(g) {
	const r = root.value?.getBoundingClientRect?.()
	const prev = r && [r.left, r.top, r.height].every((v) => Number.isFinite(v)) ? { x: r.left, y: r.top, height: r.height } : null
	level.value = g
	await nextTick()
	place(prev)
	const i = g === 'export' ? 1 : items.value.findIndex((e) => e.name === 'export')
	focusItem(Math.max(0, i))
}

/** @param {KeyboardEvent} e keydown inside the menu */
function onKey(e) {
	// job 639: → opens "Export ▸", ← goes back from it
	const cur = items.value[active.value]
	if ((e.key === 'ArrowRight' && cur?.name === 'export') || (e.key === 'ArrowLeft' && level.value === 'export')) {
		e.preventDefault()
		e.stopPropagation()
		openLevel(e.key === 'ArrowRight' ? 'export' : 'root')
		return
	}
	const r = menuKey(e, active.value, items.value.length)
	if (!r.handled) {
		return
	}
	e.preventDefault()
	e.stopPropagation()
	if (r.close) {
		emit('close', r.close)
	} else if (r.activate) {
		const it = items.value[r.index]
		if (it) {
			activate(it.name, e)
		}
	} else if (r.index !== undefined) {
		focusItem(r.index)
	}
}

const onDown = (e) => {
	if (root.value && e?.target && !root.value.contains(e.target)) {
		emit('close', 'outside')
	}
}

/**
 * A mousedown beside the entries would move the focus to body (neither the
 * root nor a separator is focusable): keep it on the active entry by
 * preventing the default action
 * (a) on a separator (job 230; before it the board menu's count line),
 * (b) on the root itself (its padding, its border), but only while the
 *     menu has nothing to scroll (menu.js
 *     noScrollRange): a prevented mousedown on a scrollbar can stop its
 *     thumb from being dragged, and an overlay scrollbar lies over the
 *     padding, so the root of a menu that can scroll behaves as before.
 * Entries and their children behave as before. Any button; never
 * stopPropagation. mousedown, not pointerdown: only its default action
 * moves the focus (also a pen's compatibility event).
 *
 * @param {MouseEvent} e mousedown inside the menu
 */
function onRootDown(e) {
	const t = e?.target
	if (!t) {
		return
	}
	const el = root.value
	if ((el && t === el && noScrollRange(el)) || t.closest?.('[data-knorke-menu-sep]')) {
		e.preventDefault()
	}
}
const onBlur = () => emit('close', 'blur')
const onResize = () => emit('close', 'resize')

/**
 * The menu goes away (before its entries leave the DOM): a focus still
 * inside it goes to the canvas host without scrolling, so single keys keep
 * working and the focus never falls back to body (§6.6 R20, K6). A focus
 * outside the menu stays where it is.
 *
 * @return {boolean} the host got the focus
 */
function returnFocus() {
	const el = root.value
	const a = typeof document === 'undefined' ? null : document.activeElement
	if (!el || !a || !el.contains(a) || typeof props.host?.focus !== 'function') {
		return false
	}
	try {
		props.host.focus({ preventScroll: true })
	} catch (e) {
		// focus can fail in a detached document
		return false
	}
	return true
}

// a new intent moves the open menu to the new place (§6.6); (job 639) it starts at the root
watch(() => props.menu.seq, () => {
	level.value = 'root'
	nextTick(show)
})

onMounted(() => {
	document.addEventListener('pointerdown', onDown, true)
	window.addEventListener('blur', onBlur)
	window.addEventListener('resize', onResize)
	show()
})

onBeforeUnmount(() => {
	returnFocus()
	document.removeEventListener('pointerdown', onDown, true)
	window.removeEventListener('blur', onBlur)
	window.removeEventListener('resize', onResize)
})
</script>
