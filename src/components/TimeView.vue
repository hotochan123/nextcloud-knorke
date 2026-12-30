<!--
  - SPDX-FileCopyrightText: 2026 hotochan123
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<template>
	<section ref="root"
		class="knorke-timeview"
		:class="{ 'knorke-timeview--narrow': narrow }"
		:style="rootStyle"
		tabindex="-1"
		:aria-label="heading"
		:data-knorke-timeview="shown"
		:data-knorke-timeview-id="id"
		@pointerdown.capture="press.down"
		@mousedown.capture="press.click"
		@click.capture="press.click"
		@keydown="onKey"
		@scroll.passive="onScroll">
		<div class="knorke-timeview__page" :class="{ 'knorke-timeview__page--wide': shown === 'lanes' }" :style="pageStyle">
			<!-- (job 650) the head and its grey line stay at the top while the view scrolls; the list runs beneath -->
			<div ref="topEl"
				class="knorke-timeview__top"
				:class="{ 'knorke-timeview__top--stuck': stuck }"
				data-knorke-timeview-top>
				<div class="knorke-timeview__head">
					<h2 class="knorke-timeview__title">
						{{ heading }}
					</h2>
					<div class="knorke-timeview__switch" role="group" :aria-label="t('knorke', 'View')">
						<button v-for="v in switches"
							:key="v"
							type="button"
							class="knorke-timeview__seg"
							:class="{ 'knorke-timeview__seg--on': v === shown }"
							:aria-pressed="v === shown ? 'true' : 'false'"
							:data-knorke-timeview-switch="v"
							@click="pick(v)">
							{{ viewLabel(v) }}
						</button>
					</div>
					<NcButton variant="tertiary"
						:aria-label="t('knorke', 'Close')"
						:title="t('knorke', 'Close')"
						data-knorke-timeview-close
						@click="$emit('close')">
						<template #icon>
							<NcIconSvgWrapper :path="icons.close" />
						</template>
					</NcButton>
				</div>
				<p v-if="read" class="knorke-timeview__meta">
					<span v-if="!canEdit" class="knorke-timeview__readonly" data-knorke-timeview-readonly>
						<NcIconSvgWrapper inline :path="icons.eye" :size="16" />
						{{ t('knorke', 'View only') }}
					</span>
					<span>{{ summary }}</span>
				</p>

				<!-- (job 649) the table opened read-only says so, as the chronology's views do -->
				<p v-if="shown === 'table' && plan && src?.editable !== true" class="knorke-timeview__meta">
					<span class="knorke-timeview__readonly" data-knorke-timeview-readonly>
						<NcIconSvgWrapper inline :path="icons.eye" :size="16" />
						{{ t('knorke', 'View only') }}
					</span>
				</p>
			</div>

			<!-- Z2: the plan as a table -->
			<template v-if="shown === 'table' && plan">
				<p v-if="plan.groups.every((g) => g.entries.length === 0)" class="knorke-timeview__empty" data-knorke-timeview-empty>
					{{ t('knorke', 'No bars yet.') }}
				</p>
				<p v-if="hint" class="knorke-timeview__hint" role="alert" data-knorke-timeview-hint>
					{{ hint }}
				</p>
				<table class="knorke-timeview__table" data-knorke-timeview-table>
					<thead :ref="onThead" data-knorke-timeview-thead>
						<tr>
							<th v-for="f in FIELDS" :key="f">
								{{ fieldLabel(f) }}
							</th>
						</tr>
					</thead>
					<tbody v-for="g in plan.groups" :key="g.key">
						<tr class="knorke-timeview__group" :data-knorke-timeview-group="g.key">
							<th colspan="4" scope="rowgroup">
								<span class="knorke-timeview__dot" :style="{ background: g.strong }" />
								{{ g.title }}
							</th>
						</tr>
						<tr v-for="e in g.entries" :key="e.id" :data-knorke-timeview-entry="e.id">
							<td v-for="f in FIELDS" :key="f" :data-label="fieldLabel(f)">
								<template v-if="mayEdit(e) && fieldOf(e, f) !== null">
									<input :key="e.id + f"
										type="text"
										:inputmode="f === 'duration' ? 'numeric' : 'text'"
										class="knorke-timeview__input"
										:class="{ 'knorke-timeview__input--short': f === 'duration' }"
										:maxlength="f === 'name' ? 1000 : 40"
										:value="drafts.get(e.id + f) ?? shownValue(e, f)"
										:aria-label="fieldLabel(f) + ': ' + (e.name || shownValue(e, 'start'))"
										:data-knorke-timeview-cell="f"
										@input="(ev) => typed(e, f, ev)"
										@keydown.enter.prevent="(ev) => enter(e, f, ev)"
										@change="(ev) => commit(e, f, ev.target, false)">
									<span v-if="f === 'duration'" class="knorke-timeview__unit">{{ planUnitPlural(e.unit) }}</span>
								</template>
								<span v-else :data-knorke-timeview-text="f">{{ textValue(e, f) }}</span>
							</td>
						</tr>
					</tbody>
				</table>
			</template>

			<!-- C2: one lane per category; (job 638) "By category", editable for those who may edit the board -->
			<div v-else-if="shown === 'lanes' && read"
				ref="lanesEl"
				class="knorke-timeview__lanes"
				:class="{ 'knorke-timeview__lanes--edit': canEdit, 'knorke-timeview__lanes--drag': drag !== null && drag.on }"
				data-knorke-timeview-lanes>
				<p v-if="canEdit && read.cats.length === 0" class="knorke-timeview__nocats" data-knorke-timeview-nocats>
					<span>{{ t('knorke', 'No categories yet. Categories sort the events into rows.') }}</span>
					<input v-if="adding"
						type="text"
						class="knorke-timeview__input"
						maxlength="60"
						data-knorke-timeview-cat-new
						:placeholder="t('knorke', 'Category name')"
						:aria-label="t('knorke', 'Category name')"
						@keydown.enter.prevent="(ev) => addCat(ev.target, true)"
						@keydown.esc.stop.prevent="adding = false; focusSoon(['[data-knorke-timeview-cat-first]'])"
						@blur="(ev) => addCat(ev.target)">
					<NcButton v-else
						variant="secondary"
						data-knorke-timeview-cat-first
						@click="startAdd">
						{{ t('knorke', 'Add first category') }}
					</NcButton>
				</p>
				<div class="knorke-timeview__lanebox" :style="{ width: lanes.width + 'px', height: lanes.height + 'px' }">
					<!-- (job 642) the heads of the rows in a column that stays at the left while the view scrolls across (R3);
						its width from the longest name (lanesLayout head), a name wraps between words and is never cut (L2) -->
					<div class="knorke-timeview__laneheads"
						:style="{ width: lanes.head + 'px', height: lanes.height + 'px' }"
						data-knorke-timeview-laneheads>
						<div class="knorke-timeview__laneheadsbg" :style="{ top: (LANE_TOP - 4) + 'px', height: (lanes.height - LANE_TOP + 4) + 'px' }" />
						<div v-for="l in lanes.lanes"
							:key="'h' + l.key"
							class="knorke-timeview__lanehead"
							:class="{ 'knorke-timeview__lanehead--drag': drag?.on && drag.row === l.key, 'knorke-timeview__lanehead--open': colorsFor === l.key,
								'knorke-timeview__lanehead--drop': dropLane !== null && dropLane.key === l.key && !(drag?.row === l.key) }"
							:style="{ top: l.y + 'px', width: (lanes.head - 8) + 'px', transform: drag?.on && drag.row === l.key ? `translateY(calc(-50% + ${drag.dy}px))` : null }"
							:data-knorke-timeview-lanehead="canEdit && l.key !== '' ? l.key : null"
							:data-knorke-timeview-lanelabel="canEdit && l.key !== '' ? null : l.key">
							<template v-if="!canEdit || l.key === ''">
								<span class="knorke-timeview__lanedot" aria-hidden="true">
									<span class="knorke-timeview__catdotin" :style="{ background: l.strong }" />
								</span>
								<span class="knorke-timeview__lanenametext">{{ l.full }}</span>
							</template>
							<template v-else>
								<button type="button"
									class="knorke-timeview__lanegrip"
									:aria-label="t('knorke', 'Move row {name}', { name: l.full })"
									:title="t('knorke', 'Move row (drag, or Alt+↑ ↓)')"
									data-knorke-timeview-lanegrip
									@pointerdown="(ev) => dragStart(ev, { row: l.key })"
									@keydown="(ev) => rowKey(ev, l.key)">
									⠿
								</button>
								<button type="button"
									class="knorke-timeview__catdot"
									:aria-label="t('knorke', 'Category color')"
									:title="t('knorke', 'Category color')"
									:aria-expanded="colorsFor === l.key ? 'true' : 'false'"
									data-knorke-timeview-lanecolor
									@click="toggleColors(l.key)">
									<span class="knorke-timeview__catdotin" :style="{ background: l.strong }" />
								</button>
								<!-- (job 642) N4: as wide as the name's room from the start, grows only in height while typing -->
								<textarea v-if="naming === l.key"
									rows="1"
									class="knorke-timeview__input knorke-timeview__lanename-input"
									maxlength="60"
									:aria-label="t('knorke', 'Category name')"
									data-knorke-timeview-lanename-input
									@input="(ev) => fitHeight(ev.target)"
									@keydown.enter.prevent="(ev) => rename(l, ev.target, true)"
									@keydown.esc.stop.prevent="naming = null; focusSoon([nameSel(l.key)])"
									@blur="(ev) => rename(l, ev.target)" />
								<button v-else
									type="button"
									class="knorke-timeview__lanename"
									:title="l.full"
									:aria-label="t('knorke', 'Rename {name}', { name: l.full })"
									data-knorke-timeview-lanename
									@click="startRename(l.key)">
									<span class="knorke-timeview__lanenametext">{{ l.full }}</span>
								</button>
								<!-- the head is narrow: its colours and "Delete category" open from the dot -->
								<div v-if="colorsFor === l.key"
									class="knorke-timeview__colors"
									:class="{ 'knorke-timeview__colors--up': colorsUp }"
									role="group"
									:aria-label="t('knorke', 'Category color')"
									data-knorke-timeview-lanecolors
									@keydown.esc.stop.prevent="colorsFor = null; focusSoon([dotSel(l.key)])">
									<button v-for="k in CH_CAT_COLORS"
										:key="k"
										type="button"
										class="knorke-timeview__colorpick"
										:aria-pressed="l.color === k ? 'true' : 'false'"
										:title="colorName(k)"
										:aria-label="colorName(k)"
										:data-knorke-timeview-colorpick="k"
										@click="pickColor(l.key, k)">
										<span class="knorke-timeview__swatch" :style="{ background: strongOf(k) }" />
									</button>
									<button type="button"
										class="knorke-timeview__lanedel"
										:aria-label="t('knorke', 'Delete category {name}', { name: l.full })"
										data-knorke-timeview-lanedelete
										@click="deleteCat(l.key)">
										<NcIconSvgWrapper class="knorke-timeview__lanedelicon" inline :path="icons.trash" :size="20" />
										<span class="knorke-timeview__lanedeltext">{{ t('knorke', 'Delete category') }}</span>
									</button>
								</div>
							</template>
						</div>
						<div v-if="canEdit && lanes.addY !== null && read.cats.length > 0 && read.cats.length < 12"
							class="knorke-timeview__laneadd"
							:style="{ top: (lanes.addY + 2) + 'px' }">
							<input v-if="adding"
								type="text"
								class="knorke-timeview__input"
								maxlength="60"
								data-knorke-timeview-cat-new
								:placeholder="t('knorke', 'Category name')"
								:aria-label="t('knorke', 'Category name')"
								@keydown.enter.prevent="(ev) => addCat(ev.target, true)"
								@keydown.esc.stop.prevent="adding = false; focusSoon(['[data-knorke-timeview-cat-add]'])"
								@blur="(ev) => addCat(ev.target)">
							<NcButton v-else
								variant="tertiary"
								data-knorke-timeview-cat-add
								@click="startAdd">
								{{ t('knorke', '+ Category') }}
							</NcButton>
						</div>
					</div>
					<svg :width="lanes.width" :height="lanes.height" aria-hidden="true" class="knorke-timeview__svg">
						<rect v-if="dropLane !== null"
							x="0"
							:y="dropLane.top"
							:width="lanes.width"
							:height="dropLane.h"
							class="knorke-timeview__svgdrop" />
						<g v-for="k in lanes.ticks" :key="'t' + k.x">
							<rect :x="k.x - 0.5" :y="LANE_TOP - 4" width="1" :height="lanes.lanesH + 8" class="knorke-timeview__svgtick" />
							<text :x="k.x" :y="LANE_TOP + lanes.lanesH + LANE_YEARS_DY" text-anchor="middle" :class="k.major ? 'knorke-timeview__svgmajor' : 'knorke-timeview__svgminor'">{{ k.label }}</text>
						</g>
						<rect v-for="l in lanes.lanes"
							:key="'l' + l.key"
							:x="lanes.head"
							:y="l.y - 1.5"
							:width="lanes.width - lanes.head"
							height="3"
							:fill="l.strong" />
						<g v-for="b in lanes.brackets" :key="'k' + b.id" class="knorke-timeview__svgbracket" :style="{ '--knorke-br': b.strong }">
							<rect :x="b.x" :y="b.y" :width="b.w" height="2" />
							<rect :x="b.x" :y="b.y - 6" width="2" height="8" />
							<rect :x="b.x + b.w - 2" :y="b.y - 6" width="2" height="8" />
							<text :x="b.x + b.w / 2" :y="b.y - LANE_BRACKET_NAME_DY" text-anchor="middle" class="knorke-timeview__svgname">{{ b.text }}</text>
						</g>
						<g v-for="p in lanes.events" :key="'s' + p.id">
							<line v-if="!(drag?.on && drag.id === p.id)" :x1="p.x" :y1="p.y" :x2="p.x" :y2="p.below ? p.ty + 4 : p.ty + 30" :stroke="evOf(p.id).strong" stroke-width="1.5" />
						</g>
					</svg>
					<button v-for="p in lanes.events"
						:key="p.id"
						type="button"
						class="knorke-timeview__laneev"
						:class="{ 'knorke-timeview__laneev--drag': drag?.on && drag.id === p.id, 'knorke-timeview__laneev--move': canEdit && !evOf(p.id).locked }"
						:style="{ left: (p.x - p.r - 3) + 'px', top: (p.y - p.r - 3) + 'px', transform: drag?.on && drag.id === p.id ? `translateY(${drag.dy}px)` : null }"
						:data-knorke-timeview-event="p.id"
						@pointerdown="(ev) => canEdit && !evOf(p.id).locked && dragStart(ev, { id: p.id })"
						@keydown="(ev) => eventKey(ev, p.id)"
						@click="(ev) => eventClick(p.id, ev)">
						<span class="knorke-timeview__ring"
							:style="{ width: (2 * p.r) + 'px', height: (2 * p.r) + 'px', borderColor: evOf(p.id).strong }" />
						<span class="knorke-timeview__lanetext" :style="{ top: (p.ty - (p.y - p.r - 3)) + 'px', left: (p.tx - (p.x - p.r - 3)) + 'px' }">
							<img v-if="evOf(p.id).img" :src="evOf(p.id).img" alt="" class="knorke-timeview__lanepic" :style="{ width: (p.picW - 8) + 'px' }">
							<span>
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ evOf(p.id).title }}</b>
								<span class="knorke-timeview__evdate">{{ evOf(p.id).label }}</span>
							</span>
						</span>
					</button>
				</div>
			</div>

			<!-- C3: top to bottom -->
			<template v-else-if="shown === 'vertical' && read">
				<p v-if="read.events.length === 0 && read.periods.length === 0" class="knorke-timeview__empty" data-knorke-timeview-empty>
					{{ t('knorke', 'No events yet.') }}
				</p>
				<ol ref="vertEl" class="knorke-timeview__vert" :style="{ '--knorke-bandname-w': nameRoom + 'px' }" data-knorke-timeview-vertical>
					<li v-for="(r, i) in rows"
						:key="i"
						class="knorke-timeview__row"
						:class="['knorke-timeview__row--' + r.t, {
							'knorke-timeview__row--compact': r.compact,
							'knorke-timeview__row--lens': r.lens !== null,
							'knorke-timeview__row--lensfirst': r.lensFirst,
							'knorke-timeview__row--lenslast': r.lensLast,
							'knorke-timeview__row--bandstart': r.compact && r.first,
							'knorke-timeview__row--bandabove': above(r),
						}]"
						:style="rowStyle(r, i)"
						:data-knorke-timeview-lens="r.lens !== null ? r.lens : null">
						<span class="knorke-timeview__line" :class="{ 'knorke-timeview__line--band': r.band }" :style="r.band ? { background: r.band.strong } : null" />
						<!-- (job 652) every period's name at its first event; (job 654) in one line left of the line under the year,
							or in one line above the card where it does not fit there: it never makes its row taller -->
						<span v-if="r.t === 'event' && r.first"
							class="knorke-timeview__bandname"
							:title="r.names.map((p) => p.name).join(' · ')"
							data-knorke-timeview-bandname><span v-for="(p, j) in r.names"
								:key="p.id"
								class="knorke-timeview__bandword"
								:style="{ '--knorke-br': p.strong }">{{ (j > 0 ? ' · ' : '') + p.name }}</span></span>
						<span v-if="r.t === 'gap'" class="knorke-timeview__gap" data-knorke-timeview-gap>{{ gapText(r.n) }}</span>
						<span v-else-if="r.t === 'period'" class="knorke-timeview__period" :style="{ color: r.p.strong }" data-knorke-timeview-period>
							{{ r.p.name === '' ? r.p.range : r.p.name + ' · ' + r.p.range }}
						</span>
						<template v-else>
							<span v-if="r.lens === null" class="knorke-timeview__year">{{ r.ev.year }}</span>
							<span v-else-if="r.month" class="knorke-timeview__year knorke-timeview__year--month" data-knorke-timeview-month>{{ r.month }}</span>
							<span v-if="r.lensLabel" class="knorke-timeview__lensname" data-knorke-timeview-lensname>{{ t('knorke', 'Magnifier · months') }}</span>
							<span class="knorke-timeview__ring knorke-timeview__ring--vert"
								:class="{ 'knorke-timeview__ring--big': r.ev.kind === 'big', 'knorke-timeview__ring--compact': r.compact }"
								:style="{ borderColor: r.ev.strong }" />
							<!-- (job 554) on the phone an event of a dense spot is a row: title and date -->
							<button v-if="r.compact"
								type="button"
								class="knorke-timeview__card knorke-timeview__card--compact"
								:data-knorke-timeview-event="r.ev.id"
								data-knorke-timeview-compact
								@click="(ev) => openSheet(r.ev.id, ev)">
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ r.ev.title }}</b>
								<span class="knorke-timeview__evdate">{{ r.ev.label }}</span>
							</button>
							<button v-else
								type="button"
								class="knorke-timeview__card"
								:class="'knorke-timeview__card--' + r.ev.kind"
								:style="r.ev.kind === 'big' ? { '--knorke-ev-light': r.ev.light, '--knorke-ev-strong': r.ev.strong, '--knorke-ev-ink': bigCardInk(r.ev.light) } : r.ev.kind !== 'point' ? { borderColor: r.ev.strong + '38' } : null"
								:data-knorke-timeview-event="r.ev.id"
								@click="(ev) => openSheet(r.ev.id, ev)">
								<img v-if="r.ev.img" :src="r.ev.img" alt="" class="knorke-timeview__pic">
								<span v-if="r.ev.kind !== 'point'" class="knorke-timeview__evline">
									<NcIconSvgWrapper v-if="iconPath(r.ev.icon)" :path="iconPath(r.ev.icon)" :size="20" :style="{ color: r.ev.strong }" />
									<span class="knorke-timeview__evdate">{{ r.ev.label }}</span>
								</span>
								<b class="knorke-timeview__evtitle" data-knorke-timeview-title>{{ r.ev.kind === 'big' ? r.ev.head : r.ev.title }}</b>
								<span v-if="r.ev.kind === 'point'" class="knorke-timeview__evdate">{{ r.ev.label }}</span>
								<span v-if="r.ev.kind === 'big' && r.ev.text" class="knorke-timeview__evtext">{{ r.ev.text }}</span>
							</button>
						</template>
					</li>
				</ol>
			</template>
		</div>

		<!-- A8: the sheet of one event -->
		<div v-if="sheetEv"
			class="knorke-timeview__backdrop"
			:style="{ '--knorke-timeview-sheet-off': sheetOff + 'px' }"
			data-knorke-timeview-backdrop
			@click.self="closeSheet">
			<div ref="sheetEl"
				class="knorke-timeview__sheet"
				role="dialog"
				aria-modal="true"
				:aria-label="sheetEv.head || sheetEv.label"
				:data-knorke-timeview-sheet="sheetEv.id">
				<span class="knorke-timeview__grip" aria-hidden="true" />
				<NcButton class="knorke-timeview__sheetclose"
					variant="tertiary"
					:aria-label="t('knorke', 'Close')"
					:title="t('knorke', 'Close')"
					data-knorke-timeview-sheet-close
					@click="closeSheet">
					<template #icon>
						<NcIconSvgWrapper :path="icons.close" />
					</template>
				</NcButton>
				<img v-if="sheetEv.img" :src="sheetEv.img" alt="" class="knorke-timeview__sheetpic" data-knorke-timeview-sheet-pic>
				<p v-if="sheetEv.img && sheetEv.src" class="knorke-timeview__src" data-knorke-timeview-sheet-src>
					{{ sheetEv.src }}
				</p>
				<p class="knorke-timeview__sheetmeta">
					<NcIconSvgWrapper v-if="iconPath(sheetEv.icon)" :path="iconPath(sheetEv.icon)" :size="20" :style="{ color: sheetEv.strong }" />
					{{ sheetEv.cat ? sheetEv.cat.name + ' · ' + sheetEv.label : sheetEv.label }}
				</p>
				<h3 class="knorke-timeview__sheettitle" data-knorke-timeview-sheet-title>
					{{ sheetEv.head }}
				</h3>
				<p v-if="sheetEv.text" class="knorke-timeview__sheettext" data-knorke-timeview-sheet-text>
					{{ sheetEv.text }}
				</p>
				<p v-if="!sheetEv.img && sheetEv.src" class="knorke-timeview__src" data-knorke-timeview-sheet-src>
					{{ sheetEv.src }}
				</p>
				<a v-if="sheetEv.link"
					:href="sheetEv.link"
					target="_blank"
					rel="noopener noreferrer"
					class="knorke-timeview__link"
					data-knorke-timeview-sheet-link>
					<NcIconSvgWrapper :path="icons.link" :size="16" />
					{{ t('knorke', 'Open source') }}
				</a>
			</div>
		</div>
	</section>
</template>

<script setup>
/*
 * The views of a project plan and a chronology (factory job 534, design
 * round 6 Z2, C2, C3, A8), a lazy part (util/parts.js timeView). Like the
 * outline (job 274) it covers the board, which stays mounted (inert); only
 * this tab's choice, nothing is stored or sent by looking.
 *
 * - table: the plan's bars and milestones by row (model/timeViews.js
 *   planTableRows); name, start, end and duration are typed when the plan
 *   may be edited here (source().editable, neither the plan nor the item
 *   locked); a value goes to the session (setField, rename) on Enter or
 *   when the field is left, only when it changed; Enter moves to the same
 *   column one line down
 * - lanes (C2) and vertical (C3): view only; a click, tap or Enter on an
 *   event opens its sheet (picture, source, category and date, title,
 *   text, "Open source" for a link); Esc, its close button or a tap beside
 *   it closes it and the focus goes back to the event
 * - below NARROW_PX (F8) a chronology shows only "Vertical" and "Line";
 *   (job 554, round 6b step 11) there an event of a dense spot is a compact
 *   row (title and date, 48 high), picture cards and key events stay cards,
 *   and a magnifier of a "lens" line is a grey strip with the months left
 *   of the line, named "Magnifier · months"
 *
 * Every text is plain text ({{ }}), never HTML; a link only through
 * sourceLink (http, https). Every key stays here (stopPropagation), Esc
 * closes the sheet, then the view.
 *
 * Props: source(id) → {model, title, editable} | null, id, view ('table',
 * 'lanes', 'vertical'), rev, setField(id, field, text), rename(id, text).
 * Events: close, view(v).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcIconSvgWrapper from '@nextcloud/vue/components/NcIconSvgWrapper'
import { icons } from './icons.js'
import { paletteName, planFieldLabel, planFieldNotice, planUnitPlural } from './labels.js'
import { CH_CAT_COLORS, localToday } from '../model/chrono.js'
import { PALETTE } from '../model/tokens.js'
import { NARROW_PX } from '../model/chronoEdit.js'
import { PHOSPHOR, PHOSPHOR_SCALE } from '../model/phosphor.js'
import { scalePath } from '../model/svgPath.js'
import { checkPlanField } from '../model/planFields.js'
import { inputDay } from '../model/timeFormat.js'
import { LANE_BRACKET_NAME_DY, LANE_CHROME, LANE_TOP, LANE_YEARS_DY, bigCardInk, chronoRead, lanesLayout, lanesStart, nameLine, nameLines, planTableRows, tablePageW, verticalLayout } from '../model/timeViews.js'
import { language, n, t } from '../util/l10n.js'
import { ownPress } from '../util/ownPress.js'

/** Longest wait (ms) between a change of the board and the view. */
const RECOUNT_MS = 60
const FIELDS = Object.freeze(['name', 'start', 'end', 'duration'])

const props = defineProps({
	source: { type: Function, required: true },
	id: { type: String, required: true },
	view: { type: String, default: 'table' },
	rev: { type: Number, default: 0 },
	setField: { type: Function, default: () => false },
	rename: { type: Function, default: () => false },
	/** (job 638) chEdit(id, op, a, b): the session's chronoEdit; catSet(ids, cat): its chronoCatSet; null: no editing */
	chEdit: { type: Function, default: null },
	catSet: { type: Function, default: null },
	/** the bottom edge of the top bar and the notices, board px (null: the CSS default) */
	top: { type: Number, default: null },
})
const emit = defineEmits(['close', 'view'])

const root = ref(null)
/** (job 783) on a phone the view opens at the finger's lift: that tap's click does nothing in it */
const press = ownPress()
/** (job 650) the head that stays at the top; stuck: the view is scrolled, a fine line under the head */
const topEl = ref(null)
const stuck = ref(false)
/** its height, px: what scrolls into sight (focus, scrollIntoView) lands below it */
const headH = ref(0)
/** (job 650, round 1) the table's column heads stick right below it; their height, px (0 without a table or narrow) */
const theadH = ref(0)
let theadEl = null
let headObs = null
/** @param {HTMLElement|null} el the table's thead (a function ref): measured with the head */
function onThead(el) {
	if (el === theadEl) return
	if (theadEl) headObs?.unobserve(theadEl)
	theadEl = el ?? null
	if (theadEl) headObs?.observe(theadEl)
	else theadH.value = 0
}
function measureHead() {
	headH.value = Math.round(topEl.value?.offsetHeight ?? 0)
	theadH.value = Math.round(theadEl?.offsetHeight ?? 0)
}
/**
 * (job 650) The view's padding above the page is the head's place: it sticks there, so it moves by 0 px when
 * scrolling starts; --knorke-timeview-top (what the head covers above it) and the scroll padding follow it.
 */
const rootStyle = computed(() => {
	const at = props.top !== null ? `calc(${props.top}px + var(--knorke-gap))` : 'calc(var(--knorke-gap) * 2 + var(--knorke-bar-h))'
	const s = { '--knorke-timeview-top': at, '--knorke-timeview-head-h': headH.value + 'px', scrollPaddingTop: `calc(${at} + ${headH.value + theadH.value}px + 8px)` }
	if (props.top !== null) s.paddingTop = at
	return s
})
/** (job 774) the table's page: 760 wide, more when a name needs it, as far as the view reaches */
const pageStyle = computed(() => (shown.value === 'table' && plan.value ? { maxWidth: tablePageW(plan.value) + 'px' } : null))
const sheetEl = ref(null)
const src = shallowRef(null)
const plan = shallowRef(null)
const read = shallowRef(null)
const width = ref(globalThis.window?.innerWidth ?? 1024)
const sheetId = ref(null)
/**
 * (job 674) The sheet reaches up at most to where the view's head stands: the board's bars and its banner lie above
 * the view and would cover the sheet's top (its ✕). Px from the backdrop's top edge to the head's.
 */
const sheetOff = ref(0)
function measureSheetTop() {
	nextTick(() => {
		const b = sheetEl.value?.parentElement?.getBoundingClientRect?.()
		const h = topEl.value?.getBoundingClientRect?.()
		if (b && h) sheetOff.value = Math.max(0, Math.round(h.top - b.top))
	})
}
let sheetFrom = null
/** Typed and not yet taken text per field (entry id + field): a redraw for a change elsewhere keeps it. */
const drafts = new Map()
/** Drafts sent to the session: the next count shows the stored value instead. */
const taken = new Set()
/** The visible note of the last invalid value (also for touch, where a title never shows). */
const hint = ref('')
let timer = null

const narrow = computed(() => width.value < NARROW_PX)
const shown = computed(() => (plan.value !== null ? 'table' : narrow.value ? 'vertical' : props.view === 'lanes' ? 'lanes' : 'vertical'))
const switches = computed(() => (plan.value !== null ? ['plan', 'table'] : narrow.value ? ['vertical', 'line'] : ['line', 'lanes', 'vertical']))
const heading = computed(() => {
	const s = src.value?.title?.trim() ?? ''
	return s !== '' ? s : plan.value !== null ? t('knorke', 'Project plan') : t('knorke', 'Chronology')
})
/** (job 642) A finger or a pen (pointer: coarse): the heads' buttons are 44 px, their column wider by that. */
const coarse = ref(globalThis.window?.matchMedia?.('(pointer: coarse)')?.matches === true)
const lanes = computed(() => (read.value && shown.value === 'lanes'
	? lanesLayout(read.value, { today: localToday(), noCat: t('knorke', 'No category'), add: canEdit.value, chrome: !canEdit.value ? LANE_CHROME.read : coarse.value ? LANE_CHROME.touch : LANE_CHROME.mouse })
	: null))
const rows = computed(() => (read.value && shown.value === 'vertical' ? verticalLayout(read.value, { compact: narrow.value }) : []))
const evById = computed(() => new Map((read.value?.events ?? []).map((e) => [e.id, e])))
const sheetEv = computed(() => (sheetId.value !== null ? evById.value.get(sheetId.value) ?? null : null))
const summary = computed(() => {
	const evs = read.value?.events ?? []
	const count = n('knorke', '%n event', '%n events', evs.length)
	if (evs.length === 0) return count
	const a = evs[0].label
	const b = evs[evs.length - 1].label
	return count + ' · ' + (a === b ? a : a + ' – ' + b)
})

/** Reads the plan or chronology again; gone: the view closes. */
function recount() {
	clearTimeout(timer)
	timer = null
	for (const k of taken) drafts.delete(k)
	taken.clear()
	const s = props.source?.(props.id) ?? null
	src.value = s
	plan.value = s ? planTableRows(s.model, props.id) : null
	read.value = s && plan.value === null ? chronoRead(s.model, props.id, { today: localToday() }) : null
	if (plan.value === null && read.value === null) {
		emit('close')
		return
	}
	if (sheetId.value !== null && !evById.value.has(sheetId.value)) sheetId.value = null
	// (job 638) an event or a row moved by Alt+↑ ↓ keeps the focus (its element moved in the DOM)
	const again = refocus
	refocus = null
	// (round 5) only when the focus was lost (body, or the view itself): a refocus that waited for a
	// later recount must not take the focus from a field the user opened meanwhile
	if (again !== null) {
		nextTick(() => {
			const a = globalThis.document?.activeElement ?? null
			if (a === null || a === globalThis.document?.body || a === root.value) focusFirst(again)
		})
	}
}

function later() {
	if (timer === null) timer = setTimeout(recount, RECOUNT_MS)
}

/**
 * C3: a row's room above it; (job 554) the grey strip of a magnifier starts 8 above its first event.
 *
 * @param {object} r a row of verticalLayout
 * @param {number} i its index
 * @return {object} its style
 */
function rowStyle(r, i) {
	const base = r.t === 'gap' ? r.space : r.t === 'event' ? r.space + (i > 0 && !r.tight ? 20 : 0) : 12
	// (job 652) a name above the card: room above it, (job 654 round 1) one line of NAME_LH per line it wraps into;
	// --knorke-row-pad lets the line of the first and the last row end at the ring, wherever the padding puts it
	const pad = base + (above(r) ? ABOVE_H + NAME_LH * (wrapLines(r) - 1) : 0)
	const s = { paddingTop: pad + 'px', '--knorke-row-pad': pad + 'px', '--knorke-name-top': base + 'px' }
	if (r.lensFirst) s['--knorke-lens-top'] = Math.max(0, base - 8) + 'px'
	// (job 654 round 1) a compact row's name under its date: room below it for every line it wraps into
	if (r.t === 'event' && r.compact && r.first) s.paddingBottom = s['--knorke-name-h'] = NAME_LH * wrapLines(r) + 'px'
	return s
}

/** (job 652) the room of a name above its card, px */
const ABOVE_H = 20
/** (job 654 round 1) the height of a line of a name above the card or under a compact row's date, px */
const NAME_LH = 18
/** (job 652) the font of a period's name (CSS .knorke-timeview__bandname) */
const NAME_FONT = '700 12px Arial, sans-serif'
const NAME_MIN = 70
/** (job 634) the room of a name in a magnifier's row on the phone, beside its month, px */
const NAME_LENS = 56
const NAME_MAX = 240
/** (job 652) the width of the names left of the line, px: 70 plus the free room left of the list, at most 240 */
const nameRoom = ref(NAME_MIN)
/** (job 654 round 1) the width of the content column right of the line (rows: padding 108 left, 16 right), px */
const lineRoom = ref(0)
const vertEl = ref(null)
let roomObs = null
const wordW = new Map()
let measureCtx = null

/** (job 652) measured on mount and whenever the view changes its size, never while scrolling (L6) */
function measureRoom() {
	const el = vertEl.value
	const box = root.value
	if (!el || !box) return
	const pad = parseFloat(globalThis.window?.getComputedStyle?.(box)?.paddingLeft ?? '0') || 0
	const free = el.getBoundingClientRect().left - box.getBoundingClientRect().left - pad
	const w = Math.max(NAME_MIN, Math.min(NAME_MAX, Math.floor(NAME_MIN + free - 16)))
	if (w !== nameRoom.value) nameRoom.value = w
	const c = Math.max(0, Math.floor(el.clientWidth - 124))
	if (c !== lineRoom.value) lineRoom.value = c
}

/**
 * (job 654 round 1) A name above the card or under a compact row's date wraps over the content column instead of
 * being cut: the lines it takes there (2 px less room than measured, so the browser never needs a line more).
 * @param {object} r a row with names
 * @return {number} lines, at least 1
 */
function wrapLines(r) {
	if (lineRoom.value <= 0) return 1
	return nameLines(nameLine(r.names, 0, measureWord).text, lineRoom.value - 2, measureWord)
}

/**
 * @param {string} w a text
 * @return {number} its width in the name's font, px (0 without a canvas)
 */
function measureWord(w) {
	let v = wordW.get(w)
	if (v !== undefined) return v
	if (measureCtx === null) measureCtx = globalThis.document?.createElement?.('canvas')?.getContext?.('2d') ?? false
	if (!measureCtx) return 0
	measureCtx.font = NAME_FONT
	v = measureCtx.measureText(w).width
	wordW.set(w, v)
	return v
}

/**
 * (job 654) A row's names stand in one line left of the line when that line fits there, else in one line above the
 * card: never in two lines, so a name never makes its row taller than its card.
 * @param {object} r a row
 * @return {boolean} its names stand in one line above its card
 */
function above(r) {
	if (r.t !== 'event' || !r.first || r.compact) return false
	const room = r.lens !== null ? NAME_LENS : nameRoom.value
	return !nameLine(r.names, room, measureWord).fits
}

/** @param {string} v a switch: plan or line back to the board, else that view */
function pick(v) {
	if (v === 'plan' || v === 'line') emit('close')
	else emit('view', v)
}

/** @param {string} v a view @return {string} its label */
function viewLabel(v) {
	switch (v) {
	case 'plan': return t('knorke', 'Plan')
	case 'table': return t('knorke', 'Table')
	case 'line': return t('knorke', 'Line')
	case 'lanes': return t('knorke', 'By category')
	default: return t('knorke', 'Vertical')
	}
}

/** @param {string} f a field @return {string} its column */
function fieldLabel(f) {
	return f === 'name' ? t('knorke', 'Task') : planFieldLabel(f)
}

/** @param {object} e an entry @return {boolean} its fields may be typed */
function mayEdit(e) {
	return src.value?.editable === true && !e.locked
}

/** @param {object} e an entry @param {string} f a field @return {string|number|null} its value; null: no field (a milestone's end, duration) */
function fieldOf(e, f) {
	if (f === 'name') return e.name
	if (f === 'start') return e.start
	if (e.kind === 'ms') return null
	return f === 'end' ? e.end : e.units
}

/** @return {string} the value an input shows */
function shownValue(e, f) {
	const v = fieldOf(e, f)
	if (f === 'start' || f === 'end') return inputDay(v ?? '', language())
	return v === null ? '' : String(v)
}

/** @return {string} the value a cell shows as text */
function textValue(e, f) {
	if (e.kind === 'ms' && f === 'end') return '–'
	if (e.kind === 'ms' && f === 'duration') return t('knorke', 'Milestone')
	if (f === 'duration') return shownValue(e, f) + ' ' + planUnitPlural(e.unit)
	return shownValue(e, f)
}

/**
 * Input: the text is a draft until it is taken; the field is no longer marked invalid.
 *
 * @param {object} e the entry
 * @param {string} f the field
 * @param {Event} ev input
 */
function typed(e, f, ev) {
	drafts.set(e.id + f, ev.target.value)
	taken.delete(e.id + f)
	ev.target.removeAttribute('aria-invalid')
	hint.value = ''
}

/**
 * A typed value: checked like the context bar's (a date, a whole number from
 * 1); an invalid one marks the field and sends nothing. A refused value
 * (outside the plan's dates, the session says so) gives way to the shown one.
 *
 * @param {object} e the entry
 * @param {string} f the field
 * @param {HTMLInputElement} el the input
 * @param {boolean} keep keep the typed text when it is invalid (Enter), else show the stored value again
 * @return {boolean} valid (sent or unchanged)
 */
function commit(e, f, el, keep) {
	const v = el.value.trim()
	const was = shownValue(e, f)
	const key = e.id + f
	if (v === was.trim()) {
		drafts.delete(key)
		return true
	}
	const ok = f === 'name' || checkPlanField(f, v).ok
	if (!ok) {
		const note = planFieldNotice(f)
		el.setAttribute('aria-invalid', 'true')
		el.setAttribute('title', note)
		hint.value = note
		if (!keep) {
			drafts.delete(key)
			el.value = was
		}
		return false
	}
	hint.value = ''
	const sent = f === 'name' ? props.rename(e.id, el.value) : props.setField(e.id, e.kind === 'ms' && f === 'start' ? 'date' : f, v)
	if (sent) {
		// shown until the next count brings the stored value
		taken.add(key)
	} else {
		drafts.delete(key)
		el.value = was
	}
	return true
}

/** Enter: the value, then the same column one line down. */
function enter(e, f, ev) {
	const el = ev.target
	if (!commit(e, f, el, true)) return
	const all = [...(root.value?.querySelectorAll?.(`[data-knorke-timeview-cell="${f}"]`) ?? [])]
	const next = all[all.indexOf(el) + 1]
	// the last line keeps its field (and so Esc and Tab work on)
	const target = next ?? el
	target.focus?.()
	target.select?.()
}

/** @param {string} id an event @return {object} what chronoRead says of it */
function evOf(id) {
	return evById.value.get(id) ?? {}
}

/** @param {string|null} name a symbol of an event @return {string|null} its path on the 24 grid */
function iconPath(name) {
	const d = typeof name === 'string' ? PHOSPHOR[name] : undefined
	return typeof d === 'string' ? scalePath(d, PHOSPHOR_SCALE) : null
}

/** @param {number} k years @return {string} "n years later" */
function gapText(k) {
	return n('knorke', '%n year later', '%n years later', k)
}

/** Opens the sheet of an event; the focus goes into it. */
function openSheet(id, ev) {
	sheetFrom = ev?.currentTarget ?? null
	sheetId.value = id
	measureSheetTop()
	nextTick(() => sheetEl.value?.querySelector?.('button')?.focus?.())
}

/** Closes the sheet; the focus goes back to its event. */
function closeSheet() {
	sheetId.value = null
	const back = sheetFrom
	sheetFrom = null
	nextTick(() => (back?.isConnected ? back.focus() : root.value?.focus?.({ preventScroll: true })))
}

/*
 * (Job 638) "By category" for those who may edit the board (source().editable: mode edit, not view-only, not
 * frozen, not opened read-only; the chronology not locked): each category's row has a head (move, colour, name,
 * delete), "+ Category" under the last row, the hint with "Add first category" when there is none; an event
 * dragged up or down (more than DRAG_PX) into another row gets its category, never another date; a head dragged by
 * its grip sorts the category to that place (the legend follows). Alt+↑ ↓ on an event or a grip do the same by one
 * row. Every change goes to the session (chEdit, catSet), one undo step each; the next count shows it.
 */
const DRAG_PX = 8
const canEdit = computed(() => shown.value === 'lanes' && src.value?.editable === true && read.value !== null && read.value.locked !== true &&
	typeof props.chEdit === 'function' && typeof props.catSet === 'function')
/** The lanes of the categories (not "No category"), in their order. */
const catLanes = computed(() => (lanes.value?.lanes ?? []).filter((l) => l.key !== ''))
/** A drag: {id} an event or {row} a category's head, y0, dy, on (moved past DRAG_PX), from (the lane's y it started on). */
const drag = ref(null)
/** The category whose name is typed, whose colours are open; the field of a new category is open. */
const naming = ref(null)
const colorsFor = ref(null)
/** (job 642) N2: the open colours would end below what one sees: they open upwards. */
const colorsUp = ref(false)
const adding = ref(false)
let clickAfterDrag = false
/** (Job 638) Selectors of the element that gets the focus back after the next count (Alt+↑ ↓, a head's action). */
let refocus = null

/** The lane under a drag (an event: any row; a row: a category's), null when none or not dragging. */
const dropLane = computed(() => {
	const d = drag.value
	if (!d?.on || !lanes.value) return null
	const y = d.from + d.dy
	const all = d.row !== undefined ? catLanes.value : lanes.value.lanes
	if (all.length === 0) return null
	const hit = all.find((l) => y >= l.top && y < l.top + l.h)
	return hit ?? (y < all[0].top ? all[0] : all[all.length - 1])
})

/** @param {string} k a palette key @return {string} its strong tone */
function strongOf(k) {
	return PALETTE.find((p) => p.key === k)?.strong ?? '#6f6f6d'
}

/** @param {string} k a palette key @return {string} its name (as in the bar's "Categories") */
function colorName(k) {
	const e = PALETTE.find((p) => p.key === k)
	return (e ? paletteName(e.light) : null) ?? k
}

function startAdd() {
	adding.value = true
	nextTick(() => root.value?.querySelector?.('[data-knorke-timeview-cat-new]')?.focus?.())
}

/** @param {string[]} sels selectors, the first one found gets the focus ('last name': the last row's name) */
function focusFirst(sels) {
	for (const sel of sels) {
		const el = sel === 'root'
			? root.value
			: sel === 'last name'
				? [...(root.value?.querySelectorAll?.('[data-knorke-timeview-lanename]') ?? [])].pop()
				: root.value?.querySelector?.(sel)
		if (el) {
			el.focus?.({ preventScroll: true })
			return
		}
	}
}

/**
 * (job 638, round 1) B9: a head's field or colours closed by a key, the focus goes on at sels
 * now and again after the model's recount (its element may move or go).
 *
 * @param {string[]} sels selectors in order of preference
 * @param {boolean} [changed] the model changes: focus once more after the recount
 */
function focusSoon(sels, changed = false) {
	if (changed) refocus = sels
	nextTick(() => focusFirst(sels))
}

/** @param {string} key a category @return {string} its colour dot */
function dotSel(key) {
	return `[data-knorke-timeview-lanehead="${key}"] [data-knorke-timeview-lanecolor]`
}

/** @param {string} key a category @return {string} its name button */
function nameSel(key) {
	return `[data-knorke-timeview-lanehead="${key}"] [data-knorke-timeview-lanename]`
}

/**
 * @param {HTMLInputElement} el the field of a new category: Enter or leaving it adds it, when a name was typed
 * @param {boolean} [byKey] Enter: the focus goes to "+ Category" (or the new row's head at the cap)
 */
function addCat(el, byKey = false) {
	if (!adding.value) return
	adding.value = false
	const v = el.value.trim()
	const done = v !== '' && read.value !== null && props.chEdit(read.value.id, 'cat-add', v) === true
	if (byKey) focusSoon(['[data-knorke-timeview-cat-add]', 'last name', '[data-knorke-timeview-cat-first]'], done)
}

/**
 * @param {string} key a category: its name becomes a field; (job 642) its text set once here, not bound: a redraw
 * for a change elsewhere on the board keeps what is typed
 */
function startRename(key) {
	naming.value = key
	nextTick(() => {
		const el = root.value?.querySelector?.('[data-knorke-timeview-lanename-input]')
		if (el) el.value = catLanes.value.find((l) => l.key === key)?.full ?? ''
		fitHeight(el)
		el?.focus?.()
		el?.select?.()
	})
}

/** @param {string} s typed or pasted text @return {string} (job 642) on one line: a name has no line breaks */
function oneLine(s) {
	return String(s ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim()
}

/** @param {HTMLTextAreaElement} el (job 642) N4: the name's field as high as its text, its width stays; a pasted line break becomes a space */
function fitHeight(el) {
	if (!el?.style) return
	if (/[\r\n]/.test(el.value)) {
		const at = el.selectionStart
		el.value = el.value.replace(/[\r\n]+/g, ' ')
		el.setSelectionRange?.(at, at)
	}
	el.style.height = 'auto'
	el.style.height = el.scrollHeight + 2 + 'px'
}

/**
 * (job 642) N2: the colours of a head just opened: below when they fit in what one sees of the view (and of the
 * lanes' box, which scrolls), else above; when neither fits, the view moves them into sight at once.
 */
function placeColors() {
	colorsUp.value = false
	nextTick(() => {
		const el = root.value?.querySelector?.('[data-knorke-timeview-lanecolors]')
		const box = root.value?.querySelector?.('[data-knorke-timeview-lanes]')
		if (!el?.getBoundingClientRect || !root.value?.getBoundingClientRect) return
		const r = el.getBoundingClientRect()
		const v = root.value.getBoundingClientRect()
		const bottom = Math.min(v.bottom, box?.getBoundingClientRect?.().bottom ?? v.bottom, globalThis.window?.innerHeight ?? v.bottom)
		if (r.bottom <= bottom) return
		colorsUp.value = true
		nextTick(() => {
			const q = el.getBoundingClientRect()
			// (job 650) the head stays at the top: what lies under it is out of sight
			const topOf = Math.max(v.top + (Number(props.top) || 0), topEl.value?.getBoundingClientRect?.().bottom ?? 0, 0)
			if (q.top < topOf || q.bottom > bottom) el.scrollIntoView?.({ block: 'nearest' })
		})
	})
}

/** @param {string} key a category: its colours open or close */
function toggleColors(key) {
	colorsFor.value = colorsFor.value === key ? null : key
	if (colorsFor.value !== null) placeColors()
}

/**
 * @param {object} l its lane @param {HTMLInputElement} el the field: a new name, not empty, is taken
 * @param {boolean} [byKey] Enter: the focus goes back to the name
 */
function rename(l, el, byKey = false) {
	if (naming.value !== l.key) return
	naming.value = null
	const v = oneLine(el.value)
	const done = v !== '' && v !== l.full && read.value !== null && props.chEdit(read.value.id, 'cat-name', l.key, v) === true
	if (byKey) focusSoon([nameSel(l.key)], done)
}

/** @param {string} key a category: gone, its events without one (the session); the focus goes to the next row */
function deleteCat(key) {
	colorsFor.value = null
	const keys = catLanes.value.map((l) => l.key)
	const i = keys.indexOf(key)
	const next = keys[i + 1] ?? keys[i - 1] ?? null
	const done = read.value !== null && props.chEdit(read.value.id, 'cat-delete', key) === true
	focusSoon(done
		? [...(next !== null ? [dotSel(next)] : []), '[data-knorke-timeview-cat-add]', '[data-knorke-timeview-cat-first]']
		: [dotSel(key)], done)
}

/** @param {string} key a category @param {string} k its new colour; the focus goes back to its dot */
function pickColor(key, k) {
	colorsFor.value = null
	const done = read.value !== null && props.chEdit(read.value.id, 'cat-color', key, k) === true
	focusSoon([dotSel(key)], done)
}

/**
 * A pointer down on an event or a grip: a drag once it moved more than DRAG_PX up or down.
 *
 * @param {PointerEvent} ev pointerdown
 * @param {{id?: string, row?: string}} what the event or the category
 */
function dragStart(ev, what) {
	if (!canEdit.value || (ev.pointerType === 'mouse' && ev.button !== 0)) return
	const from = what.row !== undefined
		? catLanes.value.find((l) => l.key === what.row)?.y
		: lanes.value?.events.find((p) => p.id === what.id)?.y
	if (!Number.isFinite(from)) return
	if (what.row !== undefined) ev.preventDefault()
	drag.value = { ...what, y0: ev.clientY, dy: 0, on: false, from, pid: ev.pointerId }
	globalThis.window?.addEventListener('pointermove', dragMove, true)
	globalThis.window?.addEventListener('pointerup', dragEnd, true)
	globalThis.window?.addEventListener('pointercancel', dragCancel, true)
}

/** @param {PointerEvent} ev pointermove */
function dragMove(ev) {
	const d = drag.value
	if (!d || ev.pointerId !== d.pid) return
	const dy = ev.clientY - d.y0
	const on = d.on || Math.abs(dy) > DRAG_PX
	if (on) ev.preventDefault?.()
	drag.value = { ...d, dy, on }
}

function dragStop() {
	drag.value = null
	globalThis.window?.removeEventListener('pointermove', dragMove, true)
	globalThis.window?.removeEventListener('pointerup', dragEnd, true)
	globalThis.window?.removeEventListener('pointercancel', dragCancel, true)
}

/** @param {PointerEvent} ev pointercancel (the browser took the finger: a scroll) */
function dragCancel(ev) {
	if (drag.value && ev.pointerId === drag.value.pid) dragStop()
}

/** @param {PointerEvent} ev pointerup: the event gets the category of the row under it, the row goes to that place */
function dragEnd(ev) {
	const d = drag.value
	if (!d || ev.pointerId !== d.pid) return
	const to = dropLane.value
	dragStop()
	if (!d.on) return
	clickAfterDrag = true
	setTimeout(() => {
		clickAfterDrag = false
	}, 0)
	// (job 638, round 5) B9: after a mouse drag the focus stays in the view on what was dragged
	// (its element moves in the DOM on the recount, as after Alt+↑ ↓), else on the view itself
	const sels = d.id !== undefined
		? [`[data-knorke-timeview-event="${d.id}"]`, 'root']
		: [`[data-knorke-timeview-lanehead="${d.row}"] [data-knorke-timeview-lanegrip]`, 'root']
	let done = false
	if (to && read.value) {
		if (d.id !== undefined) {
			if ((evOf(d.id).cat?.id ?? '') !== to.key) done = Boolean(props.catSet([d.id], to.key))
		} else {
			const i = catLanes.value.findIndex((l) => l.key === to.key)
			if (i >= 0 && to.key !== d.row) done = Boolean(props.chEdit(read.value.id, 'cat-move', d.row, i))
		}
	}
	focusSoon(sels, done)
}

/** A click on an event opens its sheet, not the click that ends a drag. */
function eventClick(id, ev) {
	if (clickAfterDrag) {
		clickAfterDrag = false
		return
	}
	openSheet(id, ev)
}

/** @param {KeyboardEvent} ev on an event: Alt+↑ ↓ into the row above or below ("No category" last) */
function eventKey(ev, id) {
	if (!canEdit.value || !ev.altKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') || evOf(id).locked) return
	ev.preventDefault()
	const keys = [...catLanes.value.map((l) => l.key), '']
	const i = keys.indexOf(evOf(id).cat?.id ?? '')
	const j = i + (ev.key === 'ArrowUp' ? -1 : 1)
	if (i >= 0 && j >= 0 && j < keys.length && props.catSet([id], keys[j])) refocus = [`[data-knorke-timeview-event="${id}"]`]
}

/** @param {KeyboardEvent} ev on a grip: Alt+↑ ↓ moves the category one place */
function rowKey(ev, key) {
	if (!canEdit.value || !ev.altKey || (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown')) return
	ev.preventDefault()
	const i = catLanes.value.findIndex((l) => l.key === key)
	const j = i + (ev.key === 'ArrowUp' ? -1 : 1)
	if (i >= 0 && j >= 0 && j < catLanes.value.length && read.value) {
		if (props.chEdit(read.value.id, 'cat-move', key, j)) refocus = [`[data-knorke-timeview-lanehead="${key}"] [data-knorke-timeview-lanegrip]`]
	}
}

/** @param {KeyboardEvent} e keydown inside the view */
function onKey(e) {
	if (e.key === 'Escape' && !e.isComposing) {
		e.preventDefault()
		// (job 638, round 2) open colours of a head close first, the focus back on its dot
		if (colorsFor.value !== null) {
			const key = colorsFor.value
			colorsFor.value = null
			focusSoon([dotSel(key)])
		} else if (sheetId.value !== null) closeSheet()
		else emit('close')
	}
	e.stopPropagation()
}

function onResize() {
	width.value = globalThis.window?.innerWidth ?? width.value
	coarse.value = globalThis.window?.matchMedia?.('(pointer: coarse)')?.matches === true
	if (sheetId.value !== null) measureSheetTop()
}

/** (job 650) scrolled: a fine line under the head (only its colour changes, never its height) */
function onScroll() {
	stuck.value = (root.value?.scrollTop ?? 0) > 0
}

function focus() {
	root.value?.focus?.({ preventScroll: true })
}

watch(() => props.rev, later)
watch(() => props.id, () => {
	sheetId.value = null
	recount()
})
recount()
onMounted(() => {
	globalThis.window?.addEventListener?.('resize', onResize)
	const Obs = globalThis.window?.ResizeObserver
	if (Obs && topEl.value) {
		headObs = new Obs(measureHead)
		headObs.observe(topEl.value)
		if (theadEl) headObs.observe(theadEl)
	}
	// (job 652) the room of the period names follows the view's size
	if (Obs && root.value) {
		roomObs = new Obs(measureRoom)
		roomObs.observe(root.value)
	}
	nextTick(measureRoom)
	nextTick(focus)
})
onBeforeUnmount(dragStop)
onBeforeUnmount(() => {
	headObs?.disconnect()
	roomObs?.disconnect()
	roomObs = null
	headObs = null
	globalThis.window?.removeEventListener?.('resize', onResize)
	clearTimeout(timer)
	timer = null
})
watch(vertEl, () => nextTick(measureRoom))
/** (job 774) "By category" opens at its first event when that lies beyond the right edge */
const lanesEl = ref(null)
watch(lanesEl, (el) => {
	if (el && lanes.value) el.scrollLeft = lanesStart(lanes.value, el.clientWidth)
}, { flush: 'post' })
defineExpose({ focus, recount })
</script>

<style scoped>
.knorke-timeview {
	position: absolute;
	inset: 0;
	z-index: 29;
	box-sizing: border-box;
	padding: calc(var(--knorke-gap) * 2 + var(--knorke-bar-h)) var(--knorke-gap) var(--knorke-gap);
	overflow-x: hidden;
	overflow-y: auto;
	color: var(--color-main-text);
	background: var(--color-main-background, #fff);
	outline: none;
	font-family: Arial, sans-serif;
	--default-clickable-area: var(--knorke-btn);
	/* (job 781) how far the session bar, which lies above the view, reaches up from the view's bottom edge */
	--knorke-timeview-under: 0px;
}

.knorke-board--votebar .knorke-timeview {
	--knorke-timeview-under: var(--knorke-votebar-h);
	padding-bottom: calc(var(--knorke-gap) + var(--knorke-votebar-h));
}

.knorke-timeview__page {
	box-sizing: border-box;
	max-width: 760px;
	margin: 0 auto;
	padding: 0 16px 48px;
}

.knorke-timeview__page--wide {
	max-width: none;
}

.knorke-timeview--narrow .knorke-timeview__page {
	padding-inline: 0;
}

/* (job 650) the head stays at the top, right where it stands unscrolled (below the view's padding: it never moves),
   above the list (rings, cards, the lanes' heads, the colours) and below the sheet; it covers the page's padding
   at the sides and, with ::before, the strip above it up to the view's top edge, so no row shows around the
   floating top bar. A fine line under it only while the view is scrolled (its colour, never its height). */
.knorke-timeview__top {
	position: sticky;
	/* browsers stick at the scroll container's content edge, i.e. below its padding (the head's place) */
	top: 0;
	z-index: 6;
	margin-inline: -16px;
	padding: 8px 16px 0;
	background: var(--color-main-background, #fff);
	border-bottom: 1px solid transparent;
}

/* (job 652) the period names of "Vertical" reach left of the page: left of the head its background covers the view
   up to its left edge (behind its content, never below it, so its menus still open downwards) */
.knorke-timeview__top::after {
	content: '';
	position: absolute;
	z-index: -1;
	top: calc(0px - var(--knorke-timeview-top));
	right: 0;
	bottom: 0;
	left: -100vmax;
	background: var(--color-main-background, #fff);
	pointer-events: none;
}

.knorke-timeview__top::before {
	content: '';
	position: absolute;
	right: 0;
	bottom: 100%;
	left: 0;
	height: var(--knorke-timeview-top);
	background: inherit;
}

.knorke-timeview__top--stuck {
	border-bottom-color: var(--color-border, #e0e0dd);
}

.knorke-timeview--narrow .knorke-timeview__top {
	margin-inline: 0;
	padding-inline: 0;
}

/* (job 650) narrow: the title and the close button share the first line, the switch gets the second, so the head
   that stays at the top takes little of a phone's height and the close button never stands alone in a line */
.knorke-timeview--narrow .knorke-timeview__title {
	flex: 1 1 calc(100% - 60px);
}

.knorke-timeview--narrow .knorke-timeview__switch {
	order: 1;
}

.knorke-timeview__head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	margin-bottom: 8px;
}

.knorke-timeview__title {
	flex: 1 1 200px;
	min-width: 0;
	margin: 0;
	font-size: 20px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__switch {
	display: flex;
	padding: 3px;
	border-radius: 22px;
	background: var(--color-background-dark, #ededeb);
}

.knorke-timeview__seg {
	min-width: 72px;
	min-height: 38px;
	margin: 0 !important;
	padding: 0 14px !important;
	border: none !important;
	border-radius: 19px !important;
	background: transparent !important;
	color: var(--color-main-text) !important;
	font-size: 14px;
	cursor: pointer;
}

.knorke-timeview__seg--on {
	background: var(--k-on, var(--color-primary-element)) !important;
	color: var(--k-on-text, var(--color-primary-element-text)) !important;
	font-weight: 700;
}

/* job 774: finger-sized */
@media (pointer: coarse) {
	.knorke-timeview__switch {
		border-radius: 25px;
	}

	.knorke-timeview__seg {
		min-height: 44px;
		border-radius: 22px !important;
	}
}

.knorke-timeview__seg:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 2px;
}

.knorke-timeview__meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 12px;
	margin: 0 0 16px;
	color: var(--color-text-maxcontrast);
	font-size: 12px;
}

/* (job 649) a plain note in the line and colour of the summary, not a pill that looks like a button */
.knorke-timeview__readonly {
	display: inline-flex;
	align-items: center;
	gap: 4px;
	white-space: nowrap;
}

.knorke-timeview__empty {
	color: var(--color-text-maxcontrast);
}

/* (Job 638) "By category" editable: the heads of the rows, "+ Category", the drop row, a dragged event */
.knorke-timeview__lanes--drag {
	user-select: none;
}

.knorke-timeview__lanes--edit .knorke-timeview__laneev--move {
	/* a finger: across scrolls the view, up and down moves the event into another row */
	touch-action: pan-x;
}

.knorke-timeview__laneev--drag {
	z-index: 3;
	cursor: grabbing;
	opacity: 0.85;
}

.knorke-timeview__svgdrop {
	fill: var(--color-primary-element-light, rgba(0, 103, 158, 0.12));
}

.knorke-timeview__nocats {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 12px;
	margin: 0 0 8px;
	color: var(--color-text-maxcontrast);
}

.knorke-timeview__nocats .knorke-timeview__input {
	width: 200px;
}

/* (job 642) R3: the heads' column stays at the left while the lanes scroll across; it covers what passes under it */
.knorke-timeview__laneheads {
	position: sticky;
	left: 0;
	z-index: 2;
	pointer-events: none;
}

.knorke-timeview__laneheadsbg {
	position: absolute;
	left: 0;
	right: 0;
	background: var(--color-main-background);
	border-right: 1px solid var(--color-border);
}

.knorke-timeview__lanehead {
	position: absolute;
	left: 2px;
	z-index: 2;
	display: flex;
	align-items: center;
	gap: 2px;
	box-sizing: border-box;
	min-height: 44px;
	background: var(--color-main-background);
	border-radius: var(--border-radius-element, 8px);
	transform: translateY(-50%);
	pointer-events: auto;
}

/* (job 642) R3: the row an event or a row is dragged into, named at the left */
.knorke-timeview__lanehead--drop {
	background: var(--color-primary-element-light, rgba(0, 103, 158, 0.12));
	box-shadow: inset 3px 0 0 var(--color-primary-element);
}

/* a read-only head (and "No category"): the dot, the name */
.knorke-timeview__lanedot {
	display: inline-flex;
	flex: 0 0 28px;
	align-items: center;
	justify-content: center;
	height: 36px;
}

.knorke-timeview__lanedot + .knorke-timeview__lanenametext {
	flex: 1 1 auto;
	padding: 0 4px;
}

/* its colours lie over the heads below it */
.knorke-timeview__lanehead--open {
	z-index: 5;
}

.knorke-timeview__lanehead--drag {
	z-index: 4;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.knorke-timeview__lanegrip,
.knorke-timeview__lanename,
.knorke-timeview__lanedel,
.knorke-timeview__colorpick {
	display: inline-flex !important;
	align-items: center;
	justify-content: center;
	min-width: 0 !important;
	min-height: 0 !important;
	height: 36px !important;
	margin: 0 !important;
	padding: 0 !important;
	color: var(--color-main-text) !important;
	background: transparent !important;
	border: none !important;
	border-radius: var(--border-radius-element, 8px) !important;
	cursor: pointer;
}

.knorke-timeview__lanegrip {
	flex: 0 0 20px;
	width: 20px !important;
	color: var(--color-text-maxcontrast) !important;
	cursor: grab;
	touch-action: none;
}

/* the button is the hit area, the dot inside it what one sees */
.knorke-timeview__catdot {
	display: inline-flex !important;
	flex: 0 0 auto;
	align-items: center;
	justify-content: center;
	width: 28px !important;
	min-width: 0 !important;
	height: 36px !important;
	min-height: 0 !important;
	margin: 0 !important;
	padding: 0 !important;
	background: transparent !important;
	border: none !important;
	border-radius: var(--border-radius-element, 8px) !important;
	cursor: pointer;
}

.knorke-timeview__catdot:hover {
	background: var(--color-background-hover) !important;
}

.knorke-timeview__catdotin {
	width: 18px;
	height: 18px;
	border: 2px solid var(--color-main-background);
	border-radius: 50%;
	box-shadow: 0 0 0 1px var(--color-border-dark, #999);
}

.knorke-timeview__lanename {
	flex: 1 1 auto;
	justify-content: flex-start !important;
	height: auto !important;
	min-height: 36px !important;
	padding: 4px !important;
}

/* bold; (job 642) L2, L3: wraps between words only (a word wider than the whole column breaks), never cut */
.knorke-timeview__lanenametext {
	min-width: 0;
	font-size: 15px;
	font-weight: 700;
	line-height: 18px;
	text-align: start;
	white-space: normal;
	overflow-wrap: break-word;
	word-break: normal;
}

/* (job 642) N4: the name's room wide from the start, as high as its text */
.knorke-timeview__lanename-input {
	flex: 1 1 auto;
	width: auto;
	padding: 4px !important;
	overflow: hidden;
	font-size: 15px;
	font-weight: 700;
	line-height: 18px;
	resize: none;
	white-space: pre-wrap;
	overflow-wrap: break-word;
}

.knorke-timeview__lanedel {
	grid-column: 1 / -1;
	gap: 4px;
	justify-content: flex-start !important;
	padding: 0 8px !important;
	font-size: 13px;
}

/* icon and label on one line, centred: the icon as drawn, 20 px, without the wrapper's clickable minimum */
.knorke-timeview__lanedelicon,
.knorke-timeview__lanedeltext {
	display: inline-flex !important;
	flex: 0 0 auto;
	align-self: center;
	align-items: center;
	height: 20px;
	line-height: 20px;
}

.knorke-timeview__lanedelicon {
	min-width: 20px !important;
	min-height: 0 !important;
	vertical-align: middle !important;
}

.knorke-timeview__lanedelicon :deep(span),
.knorke-timeview__lanedelicon :deep(svg) {
	display: block;
}

.knorke-timeview__lanegrip:hover,
.knorke-timeview__lanename:hover,
.knorke-timeview__lanedel:hover,
.knorke-timeview__colorpick:hover {
	background: var(--color-background-hover) !important;
}

.knorke-timeview__colors {
	position: absolute;
	top: calc(100% + 2px);
	left: 20px;
	box-sizing: border-box;
	z-index: 5;
	display: grid;
	grid-template-columns: repeat(6, 32px);
	gap: 2px;
	padding: 6px;
	background: var(--color-main-background);
	border: 1px solid var(--color-border);
	border-radius: var(--border-radius-large, 10px);
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

/* (job 642) N2: at the lowest rows they open upwards */
.knorke-timeview__colors--up {
	top: auto;
	bottom: calc(100% + 2px);
}

.knorke-timeview__colorpick {
	width: 32px !important;
	height: 32px !important;
}

.knorke-timeview__colorpick[aria-pressed='true'] {
	box-shadow: inset 0 0 0 2px var(--color-main-text) !important;
}

/* (job 638, round 1) G2: a finger or a pen hits at least 44 px in a head and its colours */
@media (pointer: coarse) {
	.knorke-timeview__lanegrip,
	.knorke-timeview__lanedel,
	.knorke-timeview__catdot {
		height: 44px !important;
	}

	/* (job 642) G2: the grip 44 × 44 too */
	.knorke-timeview__lanegrip {
		flex-basis: 44px;
		width: 44px !important;
		font-size: 18px;
	}

	.knorke-timeview__lanename {
		min-height: 44px !important;
	}

	.knorke-timeview__catdot {
		width: 44px !important;
	}

	.knorke-timeview__colors {
		grid-template-columns: repeat(6, 44px);
	}

	.knorke-timeview__colorpick {
		width: 44px !important;
		height: 44px !important;
	}

	.knorke-timeview__lanename-input,
	.knorke-timeview__laneadd .knorke-timeview__input,
	.knorke-timeview__nocats .knorke-timeview__input,
	[data-knorke-timeview-cat-add],
	[data-knorke-timeview-cat-first] {
		min-height: 44px !important;
	}
}

/* O4: each colour with an edge, also black on the dark theme */
.knorke-timeview__swatch {
	width: 18px;
	height: 18px;
	border-radius: 50%;
	box-shadow: 0 0 0 1px var(--k-swatch-edge, #8a8a8a);
}

.knorke-timeview__laneadd {
	position: absolute;
	left: 4px;
	z-index: 2;
	max-width: calc(100% - 12px);
	pointer-events: auto;
}

/* Z2 */
.knorke-timeview__table {
	width: 100%;
	border-collapse: collapse;
	font-size: 13px;
}

.knorke-timeview__table th,
.knorke-timeview__table td {
	padding: 4px 8px;
	border-bottom: 1px solid var(--color-border, #e0e0dd);
	text-align: start;
	vertical-align: middle;
}

/* (job 774) the dates and the duration keep their width, the name takes the rest; TABLE_FIXED_W counts them */
.knorke-timeview:not(.knorke-timeview--narrow) .knorke-timeview__table thead th:not(:first-child) {
	width: 158px;
}

/* (job 674) a long name wraps in its cell (Nextcloud keeps table cells in one line), never wider than the view */
.knorke-timeview__table td:first-child {
	white-space: normal;
	overflow-wrap: anywhere;
}

.knorke-timeview__table thead th {
	/* (job 650, round 1) the column heads stay right below the head while the table scrolls (B2: as in a sheet) */
	position: sticky;
	top: var(--knorke-timeview-head-h, 0);
	z-index: 5;
	background: var(--color-main-background, #fff);
	box-shadow: inset 0 -1px 0 var(--color-border, #e0e0dd);
	color: var(--color-text-maxcontrast);
	font-size: 12px;
	font-weight: 700;
}

.knorke-timeview__group th {
	padding-top: 12px;
	font-size: 14px;
	font-weight: 700;
	/* (job 774) a long row name wraps too (Nextcloud keeps table cells in one line) */
	white-space: normal;
	overflow-wrap: anywhere;
}

.knorke-timeview__dot {
	display: inline-block;
	width: 10px;
	height: 10px;
	margin-inline-end: 6px;
	border-radius: 50%;
}

.knorke-timeview__input {
	box-sizing: border-box;
	width: 100%;
	min-width: 0;
	min-height: 32px;
	margin: 0;
	font-size: 13px;
}

.knorke-timeview__input--short {
	width: 5em;
}

.knorke-timeview__input[aria-invalid='true'] {
	border-color: var(--color-error-text, #8a0000) !important;
	box-shadow: 0 0 0 1px var(--color-error-text, #8a0000) !important;
}

.knorke-timeview__unit {
	margin-inline-start: 6px;
	color: var(--color-text-maxcontrast);
}

@media (pointer: coarse) {
	.knorke-timeview__input {
		min-height: 44px;
	}
}

.knorke-timeview--narrow .knorke-timeview__table thead {
	display: none;
}

/* (job 674) on the phone the rows are blocks as wide as the view: a long name wraps instead of running out of it */
.knorke-timeview--narrow .knorke-timeview__table,
.knorke-timeview--narrow .knorke-timeview__table tbody {
	display: block;
}

.knorke-timeview--narrow .knorke-timeview__table tr {
	display: flex;
	flex-wrap: wrap;
	padding: 6px 0;
	border-bottom: 1px solid var(--color-border, #e0e0dd);
}

.knorke-timeview--narrow .knorke-timeview__table th,
.knorke-timeview--narrow .knorke-timeview__table td {
	display: block;
	box-sizing: border-box;
	border-bottom: none;
}

.knorke-timeview--narrow .knorke-timeview__group th {
	width: 100%;
}

.knorke-timeview--narrow .knorke-timeview__table td {
	flex: 1 1 30%;
	min-width: 0;
	padding: 2px 4px;
}

.knorke-timeview--narrow .knorke-timeview__table td:first-child {
	flex-basis: 100%;
	font-weight: 700;
}

/* C2 */
.knorke-timeview__lanes {
	overflow-x: auto;
}

.knorke-timeview__lanebox {
	position: relative;
}

.knorke-timeview__svg {
	position: absolute;
	inset: 0;
}

/* (job 629) the period's colour with the theme's text colour in it: readable on the dark page too, also "Black" */
.knorke-timeview__svgbracket {
	fill: color-mix(in srgb, var(--knorke-br, #6f6f6d) 50%, var(--color-main-text, #191b1d));
}

.knorke-timeview__svgname {
	font: 700 13px Arial, sans-serif;
}

.knorke-timeview__svgmajor {
	font: 700 13px Arial, sans-serif;
	fill: var(--color-main-text, #191b1d);
}

.knorke-timeview__svgminor {
	font: 12px Arial, sans-serif;
	fill: var(--color-text-maxcontrast, #5c5f63);
}

.knorke-timeview__laneev {
	position: absolute;
	display: block;
	min-width: 44px;
	min-height: 44px;
	margin: 0 !important;
	padding: 0 !important;
	border: none !important;
	background: transparent !important;
	text-align: start;
	cursor: pointer;
}

.knorke-timeview__lanetext {
	position: absolute;
	display: flex;
	gap: 8px;
	align-items: flex-start;
	white-space: nowrap;
	color: var(--color-main-text, #191b1d);
}

.knorke-timeview__lanetext > span {
	display: flex;
	flex-direction: column;
	/* (job 637) each line as wide as its text */
	align-items: flex-start;
}

/* (job 637) a text nearer the line lies over the stem of one in a row further out: the stem passes behind its glyphs */
.knorke-timeview__lanetext > span > * {
	background: var(--color-main-background, #ffffff);
	line-height: 1.2;
}

.knorke-timeview__lanepic {
	height: 48px;
	object-fit: cover;
	border-radius: 4px;
}

.knorke-timeview__ring {
	display: block;
	box-sizing: border-box;
	margin-inline-start: 3px;
	border: 3px solid var(--color-border-maxcontrast, #6f6f6d);
	border-radius: 50%;
	background: var(--color-main-background, #fff);
}

/* a lane event: the ring at the button corner, its centre on the lane (a button centres its content, so place it) */
.knorke-timeview__laneev > .knorke-timeview__ring {
	position: absolute;
	top: 3px;
	left: 3px;
	margin: 0;
}

/* C3 */
.knorke-timeview__vert {
	margin: 0;
	padding: 0;
	list-style: none;
}

.knorke-timeview__row {
	position: relative;
	display: flow-root;
	box-sizing: border-box;
	min-height: 24px;
	padding-inline: 108px 16px;
}

.knorke-timeview__line {
	position: absolute;
	top: 0;
	bottom: 0;
	left: 82px;
	width: 4px;
	background: var(--color-main-text, #3d4044);
}

/* (job 652) the line of the first and the last row ends at the ring's middle, below the row's padding */
.knorke-timeview__row:first-child .knorke-timeview__line {
	top: calc(var(--knorke-row-pad, 0px) + 18px);
}

.knorke-timeview__row:last-child .knorke-timeview__line {
	bottom: auto;
	height: calc(var(--knorke-row-pad, 0px) + 18px);
}

.knorke-timeview__row:first-child:last-child .knorke-timeview__line {
	display: none;
}

.knorke-timeview__line--band {
	left: 79px;
	width: 10px;
	border-radius: 5px;
}

/* (job 654) out of the row's flow, in one line under the year, its right edge 8 px left of the line and leftwards into
   the free room beside the list (job 652): it never makes its row taller than its card, so no gap opens under the
   card. A name that does not fit in one line there stands above the card (--bandabove). */
.knorke-timeview__bandname {
	position: absolute;
	top: calc(var(--knorke-name-top, 0px) + 31px);
	left: calc(74px - var(--knorke-bandname-w, 70px));
	width: var(--knorke-bandname-w, 70px);
	font-size: 12px;
	font-weight: 700;
	line-height: 14px;
	text-align: end;
	white-space: nowrap;
}

/* (job 652) each name in its period's colour with the theme's text in it (as the brackets of job 629): >= 4.5:1 in
   the light and the dark theme */
.knorke-timeview__bandword {
	color: color-mix(in srgb, var(--knorke-br, #6f6f6d) 50%, var(--color-main-text, #191b1d));
}

/* (job 652) a name too wide for the room left of the line: above the card, like the name under a compact row's date;
   (job 654 round 1) it wraps over the content column instead of being cut, the row's padding has room for each line */
.knorke-timeview__row--bandabove .knorke-timeview__bandname {
	position: absolute;
	top: var(--knorke-name-top, 0px);
	right: 16px;
	left: 108px;
	width: auto;
	line-height: 18px;
	text-align: start;
	white-space: normal;
	overflow-wrap: break-word;
}

.knorke-timeview__gap,
.knorke-timeview__period {
	display: block;
	margin-top: -20px;
	padding-bottom: 4px;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
}

.knorke-timeview__row--gap {
	min-height: 0;
}

.knorke-timeview__gap {
	position: relative;
	top: -2px;
	margin-top: 0;
}

.knorke-timeview__period {
	margin-top: 0;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__year {
	position: absolute;
	left: 0;
	width: 54px;
	margin-top: 8px;
	font-size: 15px;
	font-weight: 700;
	text-align: end;
	overflow-wrap: anywhere;
}

.knorke-timeview__ring--vert {
	position: absolute;
	left: 77px;
	width: 14px;
	height: 14px;
	margin: 11px 0 0;
}

.knorke-timeview__ring--compact {
	left: 78px;
	width: 12px;
	height: 12px;
	margin-top: 12px;
}

.knorke-timeview__ring--big {
	left: 75px;
	width: 18px;
	height: 18px;
	margin-top: 9px;
}

.knorke-timeview__card {
	display: flex !important;
	flex-direction: column;
	gap: 4px;
	box-sizing: border-box;
	width: 100%;
	min-height: 44px;
	margin: 0 !important;
	padding: 10px 12px !important;
	border: 1px solid var(--color-border, #e0e0dd) !important;
	border-radius: 8px !important;
	background: var(--color-main-background, #fff) !important;
	color: var(--color-main-text, #191b1d) !important;
	text-align: start;
	box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 5px 14px rgba(0, 0, 0, 0.09);
	cursor: pointer;
	overflow: hidden;
}

/* (job 554) a compact row of a dense spot on the phone: 48 high, title 15 bold, date 13; (job 784) a title of two lines
   makes it a line higher */
.knorke-timeview__card.knorke-timeview__card--compact {
	gap: 2px;
	height: auto;
	min-height: 48px;
	padding: 6px 0 5px !important;
	border: none !important;
	background: transparent !important;
	box-shadow: none;
}

.knorke-timeview__card--compact .knorke-timeview__evtitle {
	/* the server's button style would make it regular */
	font-weight: 700 !important;
	/* (job 784) as wide as its row, whatever the button's own alignment: two lines, then "…" (the sheet has it whole) */
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	align-self: stretch;
	max-width: 100%;
	overflow: hidden;
	white-space: normal;
	line-height: 19px;
}

.knorke-timeview__card--compact .knorke-timeview__evdate {
	font-size: 13px;
	line-height: 16px;
}

/* (job 554) a magnifier on the phone: a grey strip over the whole width, the line runs through it; the strip lies
   behind the row's content (its own stacking context), else it would take the taps on the row's button */
.knorke-timeview__row--lens {
	isolation: isolate;
}

.knorke-timeview__row--lens::before {
	content: '';
	position: absolute;
	z-index: -1;
	top: 0;
	right: 0;
	bottom: 0;
	left: 0;
	/* #e0e0dd at 55 % on white (design), the theme's own grey in the dark */
	background: var(--color-background-dark, rgba(224, 224, 221, 0.55));
}

.knorke-timeview__row--lensfirst::before {
	top: var(--knorke-lens-top, 0);
}

.knorke-timeview__row--lenslast {
	padding-bottom: 8px;
}

/* (job 554, rounds 2 and 3) a period starting at a compact row: its name in one line under the row's date, inside its
   own row (room below it), so neither the next row nor its strip covers it */
.knorke-timeview__row--bandstart {
	padding-bottom: 18px;
}

.knorke-timeview__row--bandstart .knorke-timeview__bandname {
	/* in the content column under the date, the whole width right of the line; (job 784) from below and as high as the
	   room kept for it (rowStyle), so it stands right under the date whatever lines the title and the name take */
	position: absolute;
	top: auto;
	right: 16px;
	bottom: 2px;
	left: 108px;
	width: auto;
	height: var(--knorke-name-h, 18px);
	margin: 0;
	line-height: 18px;
	text-align: start;
	white-space: normal;
	overflow-wrap: break-word;
}

/* (job 634, round 1) in a magnifier on the phone: under the month (two lines in its 36 px) and right of the
   magnifier's upright name at the left edge */
.knorke-timeview__row--lens:not(.knorke-timeview__row--bandstart):not(.knorke-timeview__row--bandabove) .knorke-timeview__bandname {
	top: calc(var(--knorke-name-top, 0px) + 48px);
	left: 18px;
	width: 56px;
}

.knorke-timeview__year--month {
	left: 18px;
	width: 36px;
	font-size: 13px;
	color: var(--color-text-maxcontrast, #5c5f63);
}

.knorke-timeview__lensname {
	position: absolute;
	bottom: 8px;
	left: 2px;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
	font-weight: 700;
	line-height: 14px;
	white-space: nowrap;
	writing-mode: vertical-rl;
	transform: rotate(180deg);
}

.knorke-timeview__card--point {
	padding: 6px 0 !important;
	border: none !important;
	background: transparent !important;
	box-shadow: none;
}

.knorke-timeview__card:focus-visible,
.knorke-timeview__laneev:focus-visible {
	outline: 2px solid var(--color-primary-element);
	outline-offset: 2px;
}

.knorke-timeview__pic {
	display: block;
	width: calc(100% + 24px);
	max-width: none;
	height: auto;
	margin: -10px -12px 4px;
}

.knorke-timeview__evline {
	display: flex;
	align-items: center;
	gap: 6px;
}

.knorke-timeview__evtitle {
	font-size: 15px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

/* a big card keeps its pastel category colour in both themes, its text dark on it (white on "Black"); the colours come as
   variables, an inline background would lose against the card's own background !important (job 555) */
.knorke-timeview__card.knorke-timeview__card--big {
	border-color: var(--knorke-ev-strong, #6f6f6d) !important;
	background: var(--knorke-ev-light, #e0e0dd) !important;
}

.knorke-timeview__card.knorke-timeview__card--big,
.knorke-timeview__card--big * {
	color: var(--knorke-ev-ink, #191b1d) !important;
}

.knorke-timeview__svgtick {
	fill: var(--color-border-maxcontrast, #6f6f6d);
	fill-opacity: 0.35;
}

.knorke-timeview__hint {
	margin: 0 0 8px;
	color: var(--color-error-text, #8a0000);
	font-size: 13px;
}

.knorke-timeview__card--big .knorke-timeview__evtitle {
	font-size: 22px;
}

.knorke-timeview__evdate {
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 12px;
}

.knorke-timeview__evtext {
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
	font-size: 13px;
}

/* A8: the sheet */
.knorke-timeview__backdrop {
	position: fixed;
	inset: 0;
	z-index: 40;
	background: rgba(25, 27, 29, 0.35);
}

.knorke-timeview__sheet {
	position: absolute;
	right: 0;
	bottom: var(--knorke-timeview-under);
	left: 0;
	box-sizing: border-box;
	max-width: 640px;
	max-height: min(90%, calc(100% - var(--knorke-timeview-sheet-off, 0px) - var(--knorke-timeview-under)));
	margin: 0 auto;
	padding: 24px 16px 24px;
	overflow-y: auto;
	border-radius: 16px 16px 0 0;
	background: var(--color-main-background, #fff);
	color: var(--color-main-text, #191b1d);
	box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.2);
}

.knorke-timeview__grip {
	position: absolute;
	top: 8px;
	left: calc(50% - 20px);
	width: 40px;
	height: 4px;
	border-radius: 2px;
	background: var(--color-border-maxcontrast, #e0e0dd);
}

.knorke-timeview__sheetclose {
	position: absolute !important;
	top: 4px;
	right: 4px;
}

.knorke-timeview__sheetpic {
	display: block;
	width: 100%;
	height: auto;
	margin-top: 24px;
	border-radius: 8px;
}

.knorke-timeview__src {
	margin: 6px 0 0;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 10px;
	overflow-wrap: anywhere;
}

.knorke-timeview__sheetmeta {
	display: flex;
	align-items: center;
	gap: 6px;
	margin: 16px 0 0;
	color: var(--color-text-maxcontrast, #5c5f63);
	font-size: 13px;
}

.knorke-timeview__sheettitle {
	margin: 8px 0 0;
	font-size: 26px;
	font-weight: 700;
	overflow-wrap: anywhere;
}

.knorke-timeview__sheettext {
	margin: 8px 0 0;
	font-size: 16px;
	line-height: 1.35;
	white-space: pre-line;
	overflow-wrap: anywhere;
}

.knorke-timeview__link {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	min-height: 44px;
	margin-top: 8px;
	color: var(--color-primary-element);
	font-size: 15px;
	font-weight: 700;
}
</style>
