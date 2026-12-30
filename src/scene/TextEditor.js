/**
 * SPDX-FileCopyrightText: 2026 hotochan123
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
/*
 * Text editor overlay (SPEC-M0 §6.3): a <textarea> over the note (or over a
 * frame's title band) with the same font, line height and padding × scale,
 * horizontally centred for notes. (Job 774) Vertically the text stands where
 * the item draws it (layout valign); the Konva text is hidden meanwhile.
 *
 * Commits: intermediate states as intent {type:'text', final:false} at most
 * once per second; ending the editor commits with final:true. There is no
 * cancel in M0: blur, Esc, a click beside it and Ctrl/⌘+Enter all END WITH A
 * COMMIT (Enter also ends a frame title, which is one line). flush() (R4, T5)
 * sends the not yet committed text at once as an intermediate commit and
 * leaves the editor open (reload, close, tab hidden: no blur fires).
 *
 * Notice mode (setNotice, after a lost text lease or a rejected text op): the
 * notice is shown above the editor, the textarea gets
 * data-knorke-editor-state="locked", intermediate commits stop, and ending the
 * editor discards without an intent (the user was told to copy the text).
 * Lifting the notice (setNotice(null), a take-over) resumes the commits with
 * whatever was typed or rescued meanwhile.
 *
 * Editor kinds (SPEC-M1 §6.3, R2): note, title (frame), shape, text,
 * label (connector label, round 1b: centred at the route's labelAt, at most
 * limits.maxLabel characters), (job 188) padTitle (the title of a note pad,
 * one line, job 263: bold and left on its binding, at most limits.maxTitle); the
 * textarea carries
 * data-knorke-editor-kind=<kind>. [S] sets position, size, font size, line
 * height and alignment inline (!important, like M0, against Nextcloud's
 * global textarea styles); background, border, shadow, outline and color are
 * set inline WITHOUT priority as defaults, so [C] can style each kind in
 * knorke.css (with !important) over the attribute.
 *
 * Keys: Esc, Ctrl/⌘+Enter (and Enter in a title or a connector label;
 * Shift+Enter breaks the line there; job 188: Enter and Shift+Enter in a
 * pad's title, which stays one line) end with a commit and give the focus
 * back to the canvas. (R2) Series entry: Tab in a NOTE editor ends
 * like a final commit with next:'right' (the session creates the next note
 * to the right and opens its editor); Shift+Tab, and Tab in the other kinds,
 * commit and return the focus to the canvas (as M0, where Tab blurred).
 *
 * Cells (job 173): the kind cell edits one cell of a table
 * (data-knorke-cell=<col>.<row>, path data.cells.<col>.<row>, bold in the
 * header row); its text intents carry `cell`. Tab and Shift+Tab end it like
 * a click beside it and report move 1 / −1 to onClose (the scene opens the
 * next or previous cell); Enter breaks the line (job 522: Shift+Enter).
 *
 * Cells (job 174), only without a notice (with one, keys and paste act as
 * before, so rescued text is never lost): an arrow key without Shift,
 * Ctrl/⌘ or Alt, outside an IME composition, with the caret at the start
 * (← ↑) or at the end (→ ↓) of the text and a cell there (opts.neighbour)
 * ends the editor like Tab (preventDefault) and reports move 'left',
 * 'right', 'up' or 'down'; at the table's edge the key acts in the text.
 * (Job 185) ↑ and ↓ need no more than the caret (no selection) in the
 * first or last line of the text as the editor shows it, wrapping at the
 * cell's width included (a hidden mirror measures it; without a layout only
 * "\n" counts); ← and → still need the very start or end.
 * A paste whose clipboard holds a grid (model/table.js clipGrid: a tab in
 * text/plain or a table in text/html, which is only searched) is taken
 * over: one cell goes in at the caret as if typed (replacing the
 * selection, within maxLength); a larger grid ends the editor like Esc and
 * reports it as paste to onClose (the scene hands it to the session). A
 * paste without a grid is left to the browser. onClose gets notice: true
 * when the editor ended under a notice.
 *
 * Nodes (job 195): the kind node edits one node of a mind map
 * (data-knorke-node=<key>, path data.texts.<pot>.<key>, the root bold); its
 * text intents carry the key as cell, like a table's cell. Enter ends it
 * like a click beside it and reports add 'sibling' to onClose, Tab add
 * 'child' (the scene asks the session for the new node and its editor);
 * Shift+Enter breaks the line, Shift+Tab ends it like Esc; under a notice
 * Enter and Tab only end it.
 *
 * Job 522: Enter in a cell (without Shift, Ctrl/⌘ or Alt, no notice) ends it
 * like Tab and reports move 'enter' (the scene opens the cell below, or the
 * session a new last row); Shift+Enter breaks the line. In a lane's (or a
 * column's) name, Enter reports add 'next' and Tab move 1 (Shift+Tab −1).
 *
 * Lanes (job 199): the kind lane edits the name of one lane of a frame
 * (data-knorke-lane=<key>, path data.lanes.<key>.t) over the lane's head;
 * its text intents carry the key as cell. It wraps like the drawn name but
 * stays one line: Enter and Shift+Enter end it, like a pad's title.
 *
 * Markdown (job 279): in the kinds of RICH_KINDS (note, shape, text, cell)
 * format(what) puts or takes away ** * ~~ around the selection or toggles
 * "- " on its lines (the context bar's B, I, S and list button), and
 * Ctrl/⌘+B and Ctrl/⌘+I do bold and italic. The textarea shows the marks.
 *
 * Test hook: textarea[data-knorke-editor][data-knorke-editor-kind]. Text
 * only via value/textContent.
 */
import { setStyles } from './CursorLayer.js'
import { clipGrid } from '../model/table.js'
import { toggleList, toggleMarks } from '../model/richText.js'
import { FONT_FAMILY, FRAME_TITLE_COLOR, LINE_HEIGHT, SELECTION_COLOR, TEXT_COLOR } from '../model/tokens.js'

/** Intermediate commits at most this often. */
export const COMMIT_INTERVAL_MS = 1000

/** Editor kinds (registry `editor`), the values of data-knorke-editor-kind. */
export const EDITOR_KINDS = Object.freeze(['note', 'title', 'shape', 'text', 'label', 'cell', 'padTitle', 'node', 'lane'])

/** (job 279) Editor kinds whose text understands Markdown: they get B, I, S, the list button and Ctrl/⌘+B/I. */
export const RICH_KINDS = Object.freeze(['note', 'shape', 'text', 'cell'])

/** (Job 640) The gap a growing editor keeps to the bottom of the overlay (px). */
const GROW_MARGIN = 8
/** (Job 640, round 3) The edge (3 : 1 on white) and soft shadow of a growing editor. */
const GROW_SHADOW = '0 0 0 1px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.2)'
/** (Job 640, round 5/6) The width a covering editor has from opening to closing, room allowing (px). */
export const GROW_WIDE = 480

/**
 * (Job 640, rounds 3–7) How far the board moves for a growing editor (container px, > 0: up, < 0: down, 0: stays).
 * When it opens with its top above `floor` (under a bar at the top: at its full width it reaches across the card's
 * neighbours, round 7) the board moves down until its top is at `floor`. Else, when it opens or its text grows,
 * it moves up by what reaches below `limit`, at most until its top is at `least`.
 *
 * @param {{top: number, need: number, prev: (number|null), limit: number, least: number, floor?: number}} g the
 *   editor's top, the height of its text, that height at the last layout (null: it opens now), the lowest px it may
 *   reach, the highest px its top may move up to, the highest px its top may stay at when it opens
 * @return {number} the shift (container px)
 */
export function growShift({ top, need, prev, limit, least, floor = -Infinity }) {
	if (prev === null && top < floor - 0.5) return top - floor
	if (prev !== null && need <= prev) return 0
	const dy = Math.min(top + need - limit, top - least)
	return dy > 0.5 ? dy : 0
}

/**
 * (Job 655) How far the board moves sideways when a covering editor opens on a card at the left or right edge
 * (container px, > 0: the board moves left, < 0: right, 0: stays): until the card lies inside the span between the
 * side bars, so the editor, centred on the card and kept inside the span, covers all of it. A card wider than the
 * span is centred in it.
 *
 * @param {{left: number, right: number, span: number[]}} g the card's left and right edge, the span [a, b] the editor
 *   may take
 * @return {number} the shift (container px)
 */
export function growShiftX({ left, right, span }) {
	const [a, b] = span
	let dx = 0
	if (right - left > b - a) dx = (left + right) / 2 - (a + b) / 2
	else if (left < a) dx = left - a
	else if (right > b) dx = right - b
	return Math.abs(dx) > 0.5 ? dx : 0
}
/** (Job 640, round 5) The height of the hint that more text follows below a scrolling growing editor (px). */
const MORE_H = 28

/** (job 174) The arrow keys of a cell editor and the direction each one moves. */
const CELL_ARROWS = Object.freeze({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' })

/** (job 185) The computed text styles of the textarea its line mirror takes over. */
const MIRROR_STYLES = Object.freeze(['font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing',
	'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'white-space', 'overflow-wrap', 'word-break', 'tab-size'])

export class TextEditor {
	#root
	#o
	#ta = null
	#noticeEl = null
	#id = null
	#path = null
	#kind = 'note'
	/** (job 173) the cell of a table the editor writes in, else null */
	#cell = null
	#before = ''
	#notice = null
	#dirty = false
	/** last value handed out as an intent (the model value at opening until then) */
	#sent = ''
	#committed = false
	#lastCommit = -Infinity
	#timer = null
	#closing = false
	#layoutSig = ''
	/** (job 640) the least height of a growing editor (layout grow), else null */
	#growMin = null
	/** (job 640) the top of a growing editor in the overlay (px) */
	#growTop = 0
	/** (job 640, round 3) the lowest px of the overlay a growing editor may reach (layout growLimit), else null */
	#growLimit = null
	/** (job 640, round 5) the editor's box as laid out (x, w, r) and the span it takes its width in (layout growSpan) */
	#growX = 0
	#growW = 0
	#growR = 0
	#growSpan = null
	/** (job 640, round 5) the box of the growing editor as fitted: {x, y, w, h} (overlay px), else null */
	#grownBox = null
	/** (job 640, round 5) the hint that more text follows below (a scrolling growing editor), else null */
	#moreEl = null
	/** (job 774) where the text stands vertically in the box: {pad, h, valign} (layout valign), null: at the top */
	#vAlign = null
	/** (job 774) the box as it is seen (overlay px) */
	#box = null
	#ground = '#ffffff'
	#ink = TEXT_COLOR
	/** (job 640, round 5) what may stay hidden below without the hint: the bottom padding and half a line (px) */
	#moreTol = 2

	/**
	 * @param {HTMLElement} root overlay element
	 * @param {object} opts callbacks
	 * @param {(i:object) => void} opts.onIntent text intents
	 * @param {(id:string, info:{byKey:boolean}) => void} opts.onClose editor closed (after the final
	 *   intent, if any); byKey: ended by Esc, Enter or Tab (the scene focuses the canvas)
	 * @param {() => void} [opts.onInput] text changed (scene re-layouts the font size)
	 * @param {(id:string, cell:string, dir:string) => (string|null)} [opts.neighbour] (job 174) the cell beside a
	 *   cell in a direction ('left', 'right', 'up', 'down'), null at the table's edge
	 * @param {() => number} [opts.now] clock
	 * @param {(fn:Function, ms:number) => any} [opts.setTimer] timer
	 * @param {(h:any) => void} [opts.clearTimer] timer
	 */
	constructor(root, opts) {
		this.#root = root
		this.#o = {
			onInput: () => {},
			neighbour: () => null,
			now: () => performance.now(),
			setTimer: (fn, ms) => setTimeout(fn, ms),
			clearTimer: (h) => clearTimeout(h),
			...opts,
		}
	}

	/** @return {string|null} id of the item being edited */
	get id() {
		return this.#id
	}

	/** @return {string} current text in the editor ('' when closed) */
	get value() {
		return this.#ta ? this.#ta.value : ''
	}

	/** @return {string|null} notice shown, if any */
	get notice() {
		return this.#notice
	}

	/** @return {{x: number, y: number, w: number, h: number}|null} (job 774) the open editor's box as it is seen (overlay px), also when turned */
	get box() {
		return this.#ta ? this.#box : null
	}

	/** @return {number} (job 640) the height of the open editor's text incl. its padding (scrollHeight), 0 when closed */
	get contentHeight() {
		const h = this.#ta?.scrollHeight
		return Number.isFinite(h) ? h : 0
	}

	/** @return {{x: number, y: number, w: number, h: number}|null} (job 640, round 5) the growing editor's box (overlay px), else null */
	get grownBox() {
		return this.#ta && this.#growMin !== null ? this.#grownBox : null
	}

	/** @return {boolean} (job 640, round 5) the hint that more text follows below is shown */
	get moreShown() {
		return this.#moreEl !== null && this.#moreEl.style.getPropertyValue('display') !== 'none'
	}

	/** @return {HTMLTextAreaElement|null} the textarea while open */
	get element() {
		return this.#ta
	}

	/** @return {string} kind of the open editor (note, title, shape, text, label, cell) */
	get kind() {
		return this.#kind
	}

	/** @return {string|null} (job 173) the cell of the open cell editor, else null */
	get cell() {
		return this.#cell
	}

	/** @return {boolean} true while finish() runs (final intent emitted, not yet closed) */
	get closing() {
		return this.#closing
	}

	/**
	 * Opens the editor (the caller has closed any other one).
	 *
	 * @param {object} o options
	 * @param {string} o.id item id
	 * @param {string} o.path text path ('data.text' | 'data.title' | 'data.label')
	 * @param {'note'|'title'|'shape'|'text'|'label'} o.kind editor kind (registry `editor`)
	 * @param {string} o.value start text
	 * @param {string} o.before model text at opening (the undo "before")
	 * @param {number} o.maxLength limits.maxText or limits.maxTitle
	 * @param {string|null} [o.notice] open directly in notice mode (text rescue)
	 * @param {string|null} [o.cell] (job 173) the cell of a table (kind cell)
	 * @param {boolean} [o.bold] (job 173) bold text (the header row of a table)
	 * @param {string|null} [o.placeholder] (job 198) the textarea's placeholder (a card of an org chart)
	 * @param {boolean} [o.selectAll] (job 540) the whole text selected, else the caret at its end
	 */
	open({ id, path, kind, value, before, maxLength, notice = null, cell = null, bold = false, placeholder = null, selectAll = false }) {
		this.#id = id
		this.#path = path
		this.#kind = EDITOR_KINDS.includes(kind) ? kind : 'note'
		// job 195: the node of a mind map is the "cell" of a node editor
		// job 199: the lane of a frame is the "cell" of a lane editor
		this.#cell = (this.#kind === 'cell' || this.#kind === 'node' || this.#kind === 'lane') && typeof cell === 'string' ? cell : null
		this.#before = before
		this.#dirty = value !== before
		this.#sent = before
		this.#committed = false
		this.#lastCommit = -Infinity
		this.#closing = false
		this.#layoutSig = ''
		this.#growMin = null
		this.#grownBox = null
		const k = this.#kind
		const ta = document.createElement('textarea')
		ta.className = 'knorke-editor'
		ta.setAttribute('data-knorke-editor', '')
		ta.setAttribute('data-knorke-editor-kind', k)
		if (this.#cell !== null) ta.setAttribute(this.#kind === 'node' ? 'data-knorke-node' : this.#kind === 'lane' ? 'data-knorke-lane' : 'data-knorke-cell', this.#cell)
		ta.setAttribute('spellcheck', 'true')
		ta.setAttribute('rows', '1')
		if (Number.isInteger(maxLength) && maxLength > 0) ta.maxLength = maxLength
		if (typeof placeholder === 'string' && placeholder !== '') ta.placeholder = placeholder
		ta.value = value
		// layout: inline and !important ([S]); Nextcloud styles textareas globally
		setStyles(ta, {
			position: 'absolute', left: '0', top: '0', margin: '0', 'box-sizing': 'border-box', resize: 'none',
			overflow: 'hidden auto', 'min-height': '0', 'min-width': '0', 'max-height': 'none', 'max-width': 'none',
			'font-family': FONT_FAMILY, 'font-weight': bold === true ? 'bold' : 'normal',
			'text-align': k === 'title' || k === 'text' || k === 'cell' || k === 'node' || k === 'lane' ? 'left' : 'center',
			'white-space': k === 'title' || k === 'padTitle' ? 'pre' : 'pre-wrap',
			'overflow-wrap': 'break-word', 'pointer-events': 'auto', 'z-index': '2', cursor: 'text',
			'transform-origin': '50% 50%',
		}, true)
		// look: defaults without priority, styled per kind by [C] (knorke.css, data-knorke-editor-kind)
		setStyles(ta, {
			border: '0', 'border-radius': '0', background: 'transparent', 'box-shadow': 'none',
			outline: '2px solid ' + SELECTION_COLOR, 'outline-offset': '0',
			color: k === 'title' || k === 'lane' ? FRAME_TITLE_COLOR : TEXT_COLOR,
		})
		ta.addEventListener('input', this.#onInput)
		ta.addEventListener('keydown', this.#onKey)
		ta.addEventListener('blur', this.#onBlur)
		// job 174: cells take a grid from the clipboard
		ta.addEventListener('paste', this.#onPaste)
		ta.addEventListener('scroll', this.#onScroll)
		// wheel is not stopped: Ctrl+wheel must still reach the gesture controller (no page zoom)
		for (const type of ['pointerdown', 'dblclick']) {
			ta.addEventListener(type, stop)
		}
		this.#root.appendChild(ta)
		this.#ta = ta
		this.setNotice(notice)
		try {
			ta.focus({ preventScroll: true })
			ta.setSelectionRange(selectAll ? 0 : ta.value.length, ta.value.length)
		} catch {
			// focus can fail in a detached or hidden document
		}
	}

	/**
	 * Positions the editor on the item (container coordinates, live camera).
	 *
	 * @param {{x:number, y:number, w:number, h:number, r:number, padding:number,
	 *          fontSize:number, background:(string|null), align?:string, color?:string, weight?:string, lineHeight?:number}} l layout
	 *   (align: text-align of shape and text editors; color: the item's text color; weight: (job 173) the
	 *   font weight of a cell, bold in the header row; lineHeight: (job 259) a note's NOTE_LINE_HEIGHT, else LINE_HEIGHT;
	 *   paddingX: (job 261) left and right padding of a connector label, else padding;
	 *   outline: (job 265) a table cell's 2 px inner border in this colour, else the default outline;
	 *   grow: (job 640) at least h high and as high as its text, never a scroll bar, its background and radius (px)
	 *   above the kind's look; growLimit: (round 3) the lowest px it may reach, else the overlay's bottom;
	 *   valign: (job 774) 'middle' or 'bottom': the text stands there as the item draws it, else at the top;
	 *   zoom: (job 774) below 1: the box is laid out in the board's own px and shown smaller, so the browser wraps the
	 *   text where the drawn one wraps (a small font size rounds its glyph widths);
	 *   growSpan: (round 5) [left, right] the overlay px it may take (round 6: always as wide as it may be, centred on its box, at most GROW_WIDE))
	 */
	layout(l) {
		if (!this.#ta) return
		const sig = [l.x, l.y, l.w, l.h, l.r, l.padding, l.paddingX, l.fontSize, l.background, l.align, l.color, l.weight, l.lineHeight, l.outline, l.grow === true, l.valign, l.zoom, l.radius, l.growLimit, ...(l.growSpan ?? [])]
			.map((v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)).join('|')
		if (sig === this.#layoutSig) return
		this.#layoutSig = sig
		this.#growMin = l.grow === true ? Math.max(1, l.h) : null
		this.#growTop = l.y
		this.#growLimit = typeof l.growLimit === 'number' ? l.growLimit : null
		this.#growX = l.x
		this.#growW = Math.max(1, l.w)
		this.#growR = l.r || 0
		this.#growSpan = Array.isArray(l.growSpan) && l.growSpan.length === 2 && l.growSpan.every(Number.isFinite) ? l.growSpan : null
		this.#ground = l.background ?? '#ffffff'
		this.#ink = typeof l.color === 'string' ? l.color : TEXT_COLOR
		this.#moreTol = Math.max(0, l.padding) + (Math.max(1, l.fontSize) * (Number(l.lineHeight ?? LINE_HEIGHT) || 1.2)) / 2
		const z = typeof l.zoom === 'number' && l.zoom > 0 && l.zoom < 1 && this.#growMin === null ? l.zoom : 1
		const w = Math.max(1, l.w) / z
		const h = Math.max(1, l.h) / z
		const layout = {
			width: w + 'px',
			height: h + 'px',
			overflow: this.#growMin !== null ? 'hidden' : 'hidden auto',
			padding: Math.max(0, l.padding) / z + 'px' + (typeof l.paddingX === 'number' ? ' ' + Math.max(0, l.paddingX) / z + 'px' : ''),
			'font-size': Math.max(1, l.fontSize / z) + 'px',
			'line-height': String(this.#kind === 'title' || this.#kind === 'padTitle' ? Math.max(1, l.h - 2 * l.padding) + 'px' : (l.lineHeight ?? LINE_HEIGHT)),
			// (job 774) zoomed: the larger box around the same centre
			transform: `translate(${l.x + (z < 1 ? (l.w - w) / 2 : 0)}px, ${l.y + (z < 1 ? (l.h - h) / 2 : 0)}px)` + (l.r ? ` rotate(${l.r}deg)` : '') + (z < 1 ? ` scale(${z})` : ''),
		}
		this.#vAlign = (l.valign === 'middle' || l.valign === 'bottom') && this.#growMin === null ? { pad: Math.max(0, l.padding) / z, h, valign: l.valign } : null
		if (typeof l.align === 'string') layout['text-align'] = l.align
		if (typeof l.weight === 'string') layout['font-weight'] = l.weight
		setStyles(this.#ta, layout, true)
		const look = { background: l.background ?? 'transparent' }
		if (typeof l.color === 'string') look.color = l.color
		if (typeof l.outline === 'string') Object.assign(look, { outline: '2px solid ' + l.outline, 'outline-offset': '-2px' })
		// (job 774) a node's own corners
		if (this.#kind === 'node') look['border-radius'] = Math.max(0, l.radius ?? 0) + 'px'
		setStyles(this.#ta, look)
		// (job 640) a growing editor covers what lies below it: its ground and corners above the kind's look ([C])
		if (this.#growMin !== null) {
			setStyles(this.#ta, {
				background: l.background ?? 'transparent', 'border-radius': Math.max(0, l.radius ?? 0) + 'px',
				// (round 3) an edge and a soft shadow of its own over its whole height, also below the card it grew out of
				'box-shadow': GROW_SHADOW,
			}, true)
		}
		const a = ((l.r || 0) * Math.PI) / 180
		const bw = Math.abs(l.w * Math.cos(a)) + Math.abs(l.h * Math.sin(a))
		const bh = Math.abs(l.w * Math.sin(a)) + Math.abs(l.h * Math.cos(a))
		this.#box = { x: l.x + (l.w - bw) / 2, y: l.y + (l.h - bh) / 2, w: bw, h: bh }
		if (this.#noticeEl) {
			// (job 774) above the box as it is seen, also over a turned lane's name
			setStyles(this.#noticeEl, { transform: `translate(${this.#box.x}px, ${this.#box.y - 6}px) translateY(-100%)`, 'max-width': Math.max(200, l.w) + 'px' })
		}
		this.#fit()
	}

	/**
	 * (Job 774) Puts the text where the item draws it: the free height above it (valign middle: half of it) goes into
	 * the padding at the top. Text higher than its box starts at the top and scrolls.
	 */
	#alignText() {
		const v = this.#vAlign
		if (!this.#ta || v === null) return
		// measured in a box without height: the text and its padding alone
		setStyles(this.#ta, { 'padding-top': v.pad + 'px', height: '0px' }, true)
		const sh = this.#ta.scrollHeight
		const free = Number.isFinite(sh) && sh > 0 ? Math.max(0, v.h - sh) : 0
		setStyles(this.#ta, { 'padding-top': v.pad + (v.valign === 'middle' ? free / 2 : free) + 'px', height: v.h + 'px' }, true)
	}

	/**
	 * (Job 640) A growing editor: back to its least height, then as high as its text (downwards, top kept), at most
	 * down to the bottom of the overlay; a text taller than that scrolls inside it (round 2: else the browser scrolls
	 * the overlay to the caret and the editor leaves its card).
	 */
	#fit() {
		this.#alignText()
		if (!this.#ta || this.#growMin === null) {
			this.#showMore(false)
			return
		}
		const ta = this.#ta
		const bottom = Number.isFinite(this.#growLimit) ? this.#growLimit : (this.#root.clientHeight || Infinity) - GROW_MARGIN
		const room = Math.max(this.#growMin, bottom - this.#growTop)
		// (round 6, the user's call) at its full width from the moment it opens until it closes: centred on the card,
		// inside the span, at most GROW_WIDE, never narrower than the card. Typing only makes it taller, so no line
		// rewraps and nothing re-centres under the caret (L6).
		const span = this.#growSpan
		let w = this.#growW
		let x = this.#growX
		if (span) {
			w = Math.max(this.#growW, Math.min(GROW_WIDE, span[1] - span[0]))
			if (w > this.#growW) {
				const mid = this.#growX + this.#growW / 2
				x = Math.min(Math.max(mid - w / 2, span[0]), span[1] - w)
			}
		}
		setStyles(ta, { width: w + 'px', height: this.#growMin + 'px', overflow: 'hidden' }, true)
		const sh = ta.scrollHeight
		setStyles(ta, { transform: `translate(${x}px, ${this.#growTop}px)` + (this.#growR ? ` rotate(${this.#growR}deg)` : '') }, true)
		let h = this.#growMin
		const over = Number.isFinite(sh) && sh > room
		if (Number.isFinite(sh) && sh > this.#growMin) {
			h = over ? room : sh
			setStyles(ta, over ? { height: h + 'px', overflow: 'hidden auto' } : { height: h + 'px' }, true)
		}
		this.#grownBox = { x, y: this.#growTop, w, h }
		if (this.#root.scrollTop) this.#root.scrollTop = 0
		if (this.#root.scrollLeft) this.#root.scrollLeft = 0
		this.#showMore(over)
	}

	/**
	 * (Job 640, round 5) The hint that more text follows below a growing editor that scrolls inside: a fade into its
	 * ground with an arrow along its bottom edge (Safari and tablets show no scroll bar). Gone once scrolled to the end.
	 *
	 * @param {boolean} over the text is taller than the editor
	 */
	#showMore(over) {
		const ta = this.#ta
		const b = this.#grownBox
		// the caret's line at the bottom while typing: no hint over it
		const end = ta && b && over ? (ta.scrollTop || 0) + b.h >= (ta.scrollHeight || 0) - this.#moreTol : true
		if (end) {
			if (this.#moreEl) setStyles(this.#moreEl, { display: 'none' }, true)
			return
		}
		if (!this.#moreEl) {
			const m = document.createElement('div')
			m.className = 'knorke-editor-more'
			m.setAttribute('aria-hidden', 'true')
			m.setAttribute('data-knorke-editor-more', '')
			// the arrow on a chip of its own, so it never sits on a line of text
			const chip = document.createElement('span')
			chip.textContent = '▾'
			m.appendChild(chip)
			this.#root.appendChild(m)
			this.#moreEl = m
		}
		setStyles(this.#moreEl, {
			display: 'block', position: 'absolute', left: '0', top: '0', margin: '0', padding: '0', 'z-index': '3',
			'pointer-events': 'none', 'box-sizing': 'border-box', width: b.w + 'px', height: MORE_H + 'px',
			transform: `translate(${b.x}px, ${b.y + b.h - MORE_H}px)`,
			background: `linear-gradient(to bottom, transparent, ${this.#ground} 70%)`,
			'border-radius': '0 0 6px 6px', 'text-align': 'center',
		}, true)
		setStyles(this.#moreEl.children?.[0] ?? this.#moreEl.firstChild, {
			display: 'inline-block', width: '22px', height: '18px', margin: '6px 0 0', 'border-radius': '9px',
			background: this.#ground, color: this.#ink, border: '1px solid rgba(0, 0, 0, 0.45)', 'box-sizing': 'border-box',
			font: `bold 13px/16px ${FONT_FAMILY}`, 'text-align': 'center',
		}, true)
	}


	#onScroll = () => {
		const b = this.#grownBox
		if (this.#ta && b) this.#showMore((this.#ta.scrollHeight || 0) > b.h + 1)
	}

	/**
	 * Shows a notice (lease lost, text rejected) or removes it (null). Removing
	 * it (take-over) resumes the intermediate commits: text typed or rescued
	 * while the notice was shown has not been committed yet.
	 *
	 * @param {string|null} notice text from the session (already translated)
	 */
	setNotice(notice) {
		if (!this.#ta) return
		const had = this.#notice !== null
		this.#notice = typeof notice === 'string' && notice !== '' ? notice : null
		if (this.#notice === null) {
			this.#ta.removeAttribute('data-knorke-editor-state')
			this.#noticeEl?.remove()
			this.#noticeEl = null
			if (had && this.#ta.value !== this.#sent) {
				this.#dirty = true
				this.#schedule()
			}
			return
		}
		this.#o.clearTimer(this.#timer)
		this.#timer = null
		this.#ta.setAttribute('data-knorke-editor-state', 'locked')
		if (!this.#noticeEl) {
			const n = document.createElement('div')
			n.className = 'knorke-editor-notice'
			n.setAttribute('role', 'status')
			setStyles(n, {
				position: 'absolute', left: '0', top: '0', 'z-index': '5', padding: '4px 8px', 'border-radius': '6px',
				background: '#fff4ce', color: '#3d3000', border: '1px solid #e0c060', 'pointer-events': 'none',
				font: '13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', 'white-space': 'normal',
				'box-shadow': '0 1px 3px rgba(0,0,0,0.2)',
			})
			this.#root.appendChild(n)
			this.#noticeEl = n
			this.#layoutSig = ''
		}
		this.#noticeEl.textContent = this.#notice
	}

	/**
	 * Commits the current text NOW as an intermediate intent (final:false),
	 * the same intent the 1 Hz commit would send, and cancels that pending
	 * commit (SPEC-M0 §6.3 flushEditor, R4/T5). A reload, close or tab switch
	 * fires no blur, so without this the text typed since the last 1 Hz commit
	 * would be lost without a prompt.
	 *
	 * Never closes the editor, never moves the focus, and never touches an
	 * editor with a notice (its text must not be sent; the user copies it).
	 *
	 * @return {boolean} true when an intent was emitted; false when closed,
	 *   under a notice, or the text equals the last value handed out
	 */
	flush() {
		if (!this.#ta || this.#closing || this.#notice !== null) return false
		const value = this.#ta.value
		if (value === this.#sent) return false
		this.#o.clearTimer(this.#timer)
		this.#timer = null
		this.#emit(value, false)
		return true
	}

	/**
	 * Ends the editor: commit (final) unless a notice is shown, then close.
	 * The final intent is emitted while the editor still counts as open for
	 * the item (isActive); a re-entrant finish() from inside it does nothing.
	 *
	 * @param {{next?:('right'|null), byKey?:boolean, move?:(1|-1|'left'|'right'|'up'|'down'|'enter'|null), add?:(string|null),
	 *   paste?:(string[][]|null)}} [o] next: series entry (Tab in a note, the final intent always goes out then);
	 *   byKey: ended by a key (focus back to the canvas); move: (job 173) Tab (1) or Shift+Tab (−1) in a cell,
	 *   (job 174) an arrow key at the edge of the text; paste: (job 174) the grid pasted into a cell; both
	 *   reported to onClose
	 */
	finish({ next = null, byKey = false, move = null, paste = null, add = null } = {}) {
		if (!this.#ta || this.#closing) return
		this.#closing = true
		this.#o.clearTimer(this.#timer)
		this.#timer = null
		const id = this.#id
		if (this.#notice === null) {
			// (job 774) a card whose role stayed empty keeps no empty line
			if (this.#kind === 'node') this.#ta.value = this.#ta.value.replace(/\n+$/, '')
			const value = this.#ta.value
			if (next !== null || value !== this.#before || this.#committed || this.#dirty) {
				this.#emit(value, true, next)
			}
		}
		const info = { byKey }
		// job 173: the cell of a cell editor, and Tab's move
		if (this.#cell !== null) info.cell = this.#cell
		if (move !== null) info.move = move
		// job 174: the grid of a paste; an editor under a notice appends no row
		if (paste !== null) info.paste = paste
		// job 195: Enter or Tab in a node editor
		if (add !== null) info.add = add
		if (this.#notice !== null) info.notice = true
		this.#close()
		this.#o.onClose(id, info)
	}

	/**
	 * (Job 774) The caret goes to the second line of the text (a card's role),
	 * selecting what stands there; a text of one line gets it.
	 *
	 * @return {boolean} false without an editor, under a notice or when the text is full
	 */
	secondLine() {
		const ta = this.#ta
		if (!ta || this.#notice !== null || this.#closing) return false
		if (!ta.value.includes('\n')) {
			if (Number.isInteger(ta.maxLength) && ta.maxLength > 0 && ta.value.length >= ta.maxLength) return false
			ta.value += '\n'
			this.#onInput()
		}
		ta.focus?.()
		const from = ta.value.indexOf('\n') + 1
		const end = ta.value.indexOf('\n', from)
		ta.setSelectionRange(from, end < 0 ? ta.value.length : end)
		return true
	}

	/** Closes without any intent (scene destroyed while a notice is shown, or forced). */
	discard() {
		if (!this.#ta || this.#closing) return
		const id = this.#id
		const info = this.#cell !== null ? { byKey: false, cell: this.#cell } : { byKey: false }
		this.#closing = true
		this.#close()
		this.#o.onClose(id, info)
	}

	// ---------------------------------------------------------------- internals

	#emit(value, final, next = null) {
		this.#lastCommit = this.#o.now()
		this.#committed = true
		this.#dirty = false
		this.#sent = value
		const intent = { type: 'text', id: this.#id, path: this.#path, value, before: this.#before, final }
		if (this.#cell !== null) intent.cell = this.#cell
		if (next !== null) intent.next = next
		this.#o.onIntent(intent)
	}

	/** Intermediate commit of the current text, at most once per COMMIT_INTERVAL_MS. */
	#schedule() {
		if (this.#timer !== null) return
		const wait = Math.max(0, this.#lastCommit + COMMIT_INTERVAL_MS - this.#o.now())
		this.#timer = this.#o.setTimer(() => {
			this.#timer = null
			if (this.#ta && this.#notice === null && this.#dirty) {
				this.#emit(this.#ta.value, false)
			}
		}, wait)
	}

	#close() {
		this.#closing = true
		// a pending intermediate commit belongs to this editor, never to the next one
		this.#o.clearTimer(this.#timer)
		this.#timer = null
		const ta = this.#ta
		ta.removeEventListener('input', this.#onInput)
		ta.removeEventListener('keydown', this.#onKey)
		ta.removeEventListener('blur', this.#onBlur)
		ta.removeEventListener('paste', this.#onPaste)
		ta.removeEventListener('scroll', this.#onScroll)
		ta.remove()
		this.#moreEl?.remove()
		this.#moreEl = null
		this.#grownBox = null

		this.#noticeEl?.remove()
		this.#noticeEl = null
		this.#ta = null
		this.#id = null
		this.#cell = null
		this.#notice = null
		this.#closing = false
	}

	/**
	 * (Job 279) B, I, S and the list button of the context bar, Ctrl/⌘+B/I:
	 * model/richText.js toggleMarks / toggleList on the text and its
	 * selection. Only the changed part is replaced, through
	 * execCommand('insertText') where the browser has it (the textarea's own
	 * undo keeps it), else setRangeText and the input path; then the new
	 * selection. Nothing happens beyond maxLength, under a notice, or in a
	 * kind without Markdown.
	 *
	 * @param {'bold'|'italic'|'strike'|'list'} what the button
	 * @return {boolean} the text changed
	 */
	format(what) {
		const ta = this.#ta
		if (!ta || this.#notice !== null || !RICH_KINDS.includes(this.#kind) || this.#closing) return false
		const v = ta.value
		const a = Number.isInteger(ta.selectionStart) ? ta.selectionStart : v.length
		const b = Number.isInteger(ta.selectionEnd) ? ta.selectionEnd : a
		const r = what === 'list' ? toggleList(v, a, b) : what === 'bold' || what === 'italic' || what === 'strike' ? toggleMarks(v, a, b, what) : null
		if (r === null || r.value === v) return false
		if (Number.isInteger(ta.maxLength) && ta.maxLength > 0 && r.value.length > ta.maxLength) return false
		// the changed part: common start and end of old and new text
		let p = 0
		while (p < v.length && p < r.value.length && v[p] === r.value[p]) p++
		let q = 0
		while (q < v.length - p && q < r.value.length - p && v[v.length - 1 - q] === r.value[r.value.length - 1 - q]) q++
		const ins = r.value.slice(p, r.value.length - q)
		if (typeof ta.focus === 'function' && ta.ownerDocument?.activeElement !== ta) ta.focus()
		ta.setSelectionRange(p, v.length - q)
		let done = false
		try {
			done = typeof document !== 'undefined' && typeof document.execCommand === 'function' && document.execCommand('insertText', false, ins) === true && ta.value === r.value
		} catch {
			done = false
		}
		if (!done) {
			ta.value = r.value
			this.#onInput()
		}
		ta.setSelectionRange(r.start, r.end)
		return true
	}

	#onInput = () => {
		this.#o.onInput()
		this.#fit()
		if (this.#notice !== null) return
		this.#dirty = true
		this.#schedule()
	}

	#onKey = (e) => {
		// keys typed into the editor never reach the board shortcuts or Nextcloud's
		e.stopPropagation()
		if (e.isComposing) return
		const mod = e.ctrlKey || e.metaKey
		const oneLine = this.#kind === 'title' || this.#kind === 'label' || this.#kind === 'padTitle' || this.#kind === 'lane'
		if (mod && !e.altKey && !e.shiftKey && (e.key === 'b' || e.key === 'B' || e.key === 'i' || e.key === 'I') && RICH_KINDS.includes(this.#kind)) {
			// job 279: Ctrl/⌘+B bold, Ctrl/⌘+I italic (never the browser's own)
			e.preventDefault()
			this.format(e.key.toLowerCase() === 'b' ? 'bold' : 'italic')
		} else if (this.#kind === 'lane' && this.#notice === null && !mod && !e.altKey && (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey))) {
			// job 522: Enter the next lane (column) after this one, Tab / Shift+Tab the name of the next / previous one
			// (the scene decides; a timeline's row or a group's name only ends)
			e.preventDefault()
			this.finish(e.key === 'Enter' ? { byKey: true, add: 'next' } : { byKey: true, move: e.shiftKey ? -1 : 1 })
		} else if (this.#kind === 'cell' && this.#notice === null && e.key === 'Enter' && !mod && !e.altKey && !e.shiftKey) {
			// job 522: Enter ends like Tab and goes to the cell below (in the last row a new row);
			// Shift+Enter breaks the line
			e.preventDefault()
			this.finish({ byKey: true, move: 'enter' })
		} else if (e.key === 'Escape' || (e.key === 'Enter' && (mod || (oneLine && (!e.shiftKey || this.#kind === 'padTitle' || this.#kind === 'lane'))))) {
			e.preventDefault()
			this.finish({ byKey: true })
		} else if (this.#kind === 'node' && (e.key === 'Enter' || e.key === 'Tab') && !mod && !e.altKey) {
			// job 195: Enter a sibling, Tab a child (after the close, the scene asks the session); Shift+Enter breaks
			// the line, Shift+Tab ends like Esc; under a notice neither adds a node
			if (e.key === 'Enter' && e.shiftKey) return
			e.preventDefault()
			const add = e.shiftKey || this.#notice !== null ? null : e.key === 'Tab' ? 'child' : 'sibling'
			this.finish(add === null ? { byKey: true } : { byKey: true, add })
		} else if (e.key === 'Tab' && !mod && !e.altKey) {
			e.preventDefault()
			if (this.#kind === 'cell') {
				// job 173: row by row to the next (Shift: previous) cell
				this.finish({ byKey: true, move: e.shiftKey ? -1 : 1 })
				return
			}
			const series = this.#kind === 'note' && !e.shiftKey && this.#notice === null
			this.finish({ next: series ? 'right' : null, byKey: true })
		} else if (this.#kind === 'cell' && this.#notice === null && Object.prototype.hasOwnProperty.call(CELL_ARROWS, e.key)
			&& !mod && !e.altKey && !e.shiftKey) {
			// job 174: ← → at the very start or end of the text to the cell beside it;
			// job 185: ↑ ↓ from the first or last line of the text as the editor shows it
			const dir = CELL_ARROWS[e.key]
			const ta = this.#ta
			const pos = ta.selectionStart
			if (!Number.isInteger(pos) || ta.selectionEnd !== pos) return
			if (dir === 'left' && pos !== 0) return
			if (dir === 'right' && pos !== ta.value.length) return
			if (this.#o.neighbour(this.#id, this.#cell, dir) === null) return
			if ((dir === 'up' || dir === 'down') && !this.#onEdgeLine(dir === 'up')) return
			e.preventDefault()
			this.finish({ byKey: true, move: dir })
		}
	}

	/**
	 * (Job 185) Whether the caret is in the first (up) or the last (down) line
	 * of the text as the editor shows it: a line ends at a line break and where
	 * the text wraps at the cell's width. Measured with a hidden mirror of the
	 * textarea (#lineTops); without a layout to measure only "\n" counts.
	 *
	 * @param {boolean} up first line (else the last)
	 * @return {boolean}
	 */
	#onEdgeLine(up) {
		const ta = this.#ta
		const v = ta.value
		const pos = Math.min(ta.selectionStart, v.length)
		// the caret, the text's start or end: the same text, only the marker moves
		const tops = this.#lineTops(v, [pos, up ? 0 : v.length])
		if (tops !== null) return Math.abs(tops[0].top - tops[1].top) < tops[0].height / 2
		return up ? !v.slice(0, pos).includes('\n') : !v.slice(pos).includes('\n')
	}

	/**
	 * (Job 185) The line of each position in the text as the textarea lays it
	 * out: a mirror with the textarea's computed text styles and inner width
	 * (hidden, aria-hidden, no pointer events, absolute in the overlay) gets
	 * the text up to the position, then a marker with the rest (and a zero
	 * width space, so the last line always holds something), only through
	 * textContent; the top of the marker's first box is the line's. The
	 * mirror goes away at once; focus, selection and scrolling of the editor
	 * stay as they are.
	 *
	 * @param {string} v text
	 * @param {number[]} at positions in it
	 * @return {Array<{top: number, height: number}>|null} null without a layout (no getComputedStyle, no inner
	 *   width, a marker of height 0)
	 */
	#lineTops(v, at) {
		const ta = this.#ta
		const win = typeof window !== 'undefined' ? window : null
		if (typeof win?.getComputedStyle !== 'function' || !(ta.clientWidth > 0)) return null
		let mirror = null
		try {
			const cs = win.getComputedStyle(ta)
			const st = {
				position: 'absolute', left: '0', top: '0', visibility: 'hidden', 'pointer-events': 'none',
				'box-sizing': 'border-box', border: '0', margin: '0', overflow: 'hidden', height: 'auto',
				width: ta.clientWidth + 'px',
			}
			for (const k of MIRROR_STYLES) st[k] = cs.getPropertyValue(k)
			mirror = document.createElement('div')
			mirror.setAttribute('aria-hidden', 'true')
			setStyles(mirror, st, true)
			this.#root.appendChild(mirror)
			const out = []
			for (const p of at) {
				mirror.textContent = v.slice(0, p)
				const mark = document.createElement('span')
				mark.textContent = v.slice(p) + '\u200B'
				mirror.appendChild(mark)
				const box = mark.getClientRects()[0]
				if (!box || !(box.height > 0)) return null
				out.push({ top: box.top, height: box.height })
			}
			return out
		} catch {
			return null
		} finally {
			mirror?.remove()
		}
	}

	#onBlur = () => {
		if (!this.#closing) this.finish()
	}

	/**
	 * (Job 174) A paste into a cell: a grid from the clipboard goes in at the
	 * caret (one cell) or ends the editor and goes to onClose (more cells);
	 * anything else, and every paste under a notice, is left to the browser.
	 *
	 * @param {ClipboardEvent} e paste event
	 */
	#onPaste = (e) => {
		if (this.#kind !== 'cell' || this.#notice !== null || !this.#ta || this.#closing) return
		let text = ''
		let html = ''
		try {
			text = e.clipboardData?.getData('text/plain') ?? ''
			html = e.clipboardData?.getData('text/html') ?? ''
		} catch {
			return
		}
		const grid = clipGrid(text, html)
		if (grid === null) return
		e.preventDefault()
		if (grid.length === 1 && grid[0].length === 1) {
			this.#insert(grid[0][0])
			return
		}
		this.finish({ byKey: true, paste: grid })
	}

	/**
	 * (Job 174) Text at the caret as if typed: it replaces the selection and
	 * is cut (whole code points) where maxLength ends.
	 *
	 * @param {string} text text to insert
	 */
	#insert(text) {
		const ta = this.#ta
		const v = ta.value
		const s = Number.isInteger(ta.selectionStart) ? Math.min(ta.selectionStart, v.length) : v.length
		const end = Number.isInteger(ta.selectionEnd) ? Math.min(Math.max(s, ta.selectionEnd), v.length) : s
		const room = Number.isInteger(ta.maxLength) && ta.maxLength > 0 ? ta.maxLength - (v.length - (end - s)) : Infinity
		let ins = ''
		for (const ch of text) {
			if (ins.length + ch.length > room) break
			ins += ch
		}
		ta.value = v.slice(0, s) + ins + v.slice(end)
		ta.setSelectionRange(s + ins.length, s + ins.length)
		this.#onInput()
	}
}

/** @param {Event} e event that must not reach the scene container */
function stop(e) {
	e.stopPropagation()
}
