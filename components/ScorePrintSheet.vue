<script setup lang="ts">
import type { Instrument, Section } from '@/stores/songStore'
import { normalizeArrangementItemRepeats } from '@/utils/composition'
import { getRowMeter, getRowPulses, getSectionCut, isCutPulse } from '@/utils/sectionCut'
import { getRowRepeats } from '@/utils/rowRepeats'
import { foldCopies } from '@/utils/linkedBars'

defineProps<{ printShareUrl?: string, printQrDataUrl?: string }>()

const songStore = useSongStore()
const PRINT_BARS_PER_LINE = 4

const printableArrangement = computed(() => {
	const sectionById = new Map(songStore.sectionLibrary.map((section) => [section.id, section]))
	const blocks: { key: string, title: string, section: Section, repeats: number }[] = []

	for (const item of songStore.arrangement) {
		const section = sectionById.get(item.sectionId)
		if (!section) {
			continue
		}

		const repeats = normalizeArrangementItemRepeats(item.repeats)
		blocks.push({
			key: item.id,
			title: section.name,
			section,
			repeats
		})
	}

	if (blocks.length === 0) {
		for (const section of songStore.sectionLibrary) {
			blocks.push({
				key: section.id,
				title: section.name,
				section,
				repeats: 1
			})
		}
	}

	return blocks
})

const manoteoLegend = computed(() => {
	for (const { section } of printableArrangement.value) {
		for (const instrument of section.instruments) {
			const notes = songStore.instruments[instrument.type]?.possibleNotes
			if (!notes?.some(note => note.manoteo)) continue
			if (instrument.noteLines.flat(3).some(hit => notes[hit]?.manoteo)) {
				return notes.filter(note => note.manoteo).map(note => `${note.printSymbol} = ${note.manoteo}`).join(' · ')
			}
		}
	}
	return ''
})

// Lines hold whole bars, up to the usual pulses per line: a 2/4 or 5/4 bar never straddles two lines.
// Repeat signs sit at the edges of a line, so a repeat starts a line and its end closes one.
function splitInLines<T extends { repeatOpen?: boolean, repeatTimes?: number }>(bars: T[][], size: number): T[][] {
	const lines: T[][] = []
	let closed = false
	for (const bar of bars) {
		const last = lines.at(-1)
		if (last && !closed && !bar[0]?.repeatOpen && last.length + bar.length <= size) last.push(...bar)
		else lines.push([...bar])
		closed = !!bar.at(-1)?.repeatTimes
	}
	return lines
}

// With bars of different length, short lines keep the usual pulse width so pulses stay aligned.
function printColumns(section: Section, pulses: number) {
	return new Set(getRowPulses(section)).size > 1 ? Math.max(PRINT_BARS_PER_LINE, pulses) : pulses
}

// Cut pulses stay as empty cells so every printed line keeps its bars aligned.
function getPrintableInstrumentLines(section: Section, instrument: Instrument, repeats = 1) {
	const cut = getSectionCut(section)
	const count = normalizeArrangementItemRepeats(repeats)
	const names = cut.rowPulses.map((pulses, row) => getRowMeter(section, pulses, row))
	// Repeated bars print once between repeat signs, as on paper.
	const sectionRepeats = getRowRepeats(section)
	// So do the bars this instrument repeats in a row, unless they are cut or already inside a repeat.
	const folds = songStore.printCopies ? [] : foldCopies(instrument, row =>
		sectionRepeats.some(r => r.from <= row && row <= r.to) || instrument.noteLines[row].some((_, beat) => isCutPulse(cut, row, beat)) ? undefined : names[row] ?? '')
	const rowRepeats = [...sectionRepeats, ...folds]
	const folded = (row: number) => folds.some(({ from, to, times }) => row > to && row < from + (to - from + 1) * times)
	const bars = Array.from({ length: count }, (_, repeat) =>
		instrument.noteLines.map((line, row) => line.map((group, beat) => ({
			cut: isCutPulse(cut, row, beat) && (row === 0 && beat < cut.start ? repeat === 0 : repeat === count - 1),
			// Bars that change the time signature print it, as in the editor.
			meter: !beat && names[row] !== (row ? names[row - 1] : repeat ? names.at(-1) : section.beat.name) ? names[row] : undefined,
			repeatOpen: !beat && rowRepeats.some(r => r.from === row),
			repeatTimes: beat === line.length - 1 ? rowRepeats.find(r => r.to === row)?.times : undefined,
			notes: group.map((note, index) => {
				const hits = Array.isArray(note) ? note : [note]
				return hits.map((hit, sub) => ({
					symbol: getInstrumentSymbol(instrument.type, hit),
					hand: hit ? instrument.sticking?.[`${row}:${beat}:${index}:${sub}`] : undefined
				}))
			})
		}))).filter((_, row) => !folded(row))
	).flat()
	return splitInLines(bars, PRINT_BARS_PER_LINE)
}

// Cells share the group width evenly: shrink the type once the widest cell would no longer fit.
function isDenseGroup(group: { symbol: string }[][], fingered: boolean) {
	const widest = Math.max(...group.map(note =>
		note.reduce((width, hit) => width + hit.symbol.length, fingered ? 0 : note.length - 1)))
	return widest * group.length > 20
}

function getInstrumentSymbol(instrumentType: number, note: number): string {
	const instrument = songStore.instruments[instrumentType]
	const symbol = instrument?.possibleNotes[note]?.printSymbol

	if (!symbol) {
		return '·'
	}

	return symbol
}
</script>

<template>
	<div class="print-only print-sheet">
		<header class="print-header">
			<div class="print-header-text">
				<h1>{{ songStore.name || 'Partitura' }}</h1>
				<p>BPM {{ songStore.bpm }} · {{ PRINT_BARS_PER_LINE }} compases por línea</p>
				<p v-if="manoteoLegend">Manoteo de timba · {{ manoteoLegend }}</p>
				<p v-if="printableArrangement.some(block => block.section.instruments.some(instrument => instrument.sticking))">
					D = derecha · I = izquierda · Mordente (iD, dI) = golpe suave en minúscula antes del principal
				</p>
			</div>
			<div
				v-if="printQrDataUrl && printShareUrl"
				class="print-share"
			>
				<img
					:src="printQrDataUrl"
					alt="Código QR con el enlace a la composición"
					class="print-qr"
				>
				<p class="print-share-url">{{ printShareUrl }}</p>
			</div>
		</header>

		<section
			v-for="block in printableArrangement"
			:key="block.key"
			class="print-block"
		>
			<h2>{{ block.title }}</h2>

			<article
				v-for="instrument in block.section.instruments"
				:key="`${block.key}:${instrument.id}`"
				class="print-instrument"
			>
				<h3>{{ instrument.alias }}</h3>
				<div
					v-for="(line, lineIndex) in getPrintableInstrumentLines(block.section, instrument, block.repeats)"
					:key="`${block.key}:${instrument.id}:line-${lineIndex}`"
					class="print-line"
					:style="{ gridTemplateColumns: `repeat(${printColumns(block.section, line.length)}, minmax(0, 1fr))` }"
				>
					<div
						v-for="(group, groupIndex) in line"
						:key="`${block.key}:${instrument.id}:line-${lineIndex}:group-${groupIndex}`"
						class="print-group" :data-meter="group.meter" :data-times="group.repeatTimes"
						:class="{ 'print-dense': isDenseGroup(group.notes, !!instrument.sticking), 'print-cut': group.cut, 'print-repeat-open': group.repeatOpen, 'print-repeat-close': group.repeatTimes }"
						:style="{ gridTemplateColumns: `repeat(${group.notes.length}, minmax(0, 1fr))` }"
					>
						<i v-if="group.repeatOpen" class="print-sign"></i>
						<i v-if="group.repeatTimes" class="print-sign print-sign-close"></i>
						<span
							v-for="(note, noteIndex) in group.cut ? [] : group.notes"
							:key="`${block.key}:${instrument.id}:line-${lineIndex}:group-${groupIndex}:note-${noteIndex}`"
							class="print-note"
							:class="{ 'print-fingered': instrument.sticking, 'print-manoteo': note.some(hit => hit.symbol.length > 1) }"
						>
							<template v-for="(hit, sub) in note" :key="sub">
								<span v-if="sub && !instrument.sticking">/</span>
								<span class="print-hit">
									{{ hit.symbol }}
									<small v-if="instrument.sticking">{{ hit.hand }}</small>
								</span>
							</template>
						</span>
					</div>
				</div>
			</article>
		</section>
	</div>
</template>

<style>
.print-only {
	display: none;
}

.print-sheet {
	padding: 0;
	color: #111;
	font-family: 'Times New Roman', Times, serif;
	max-width: 100%;
}

.print-header {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 14px;
	padding: 0 0 10px;
	border-bottom: 3px double #111;
}

.print-header-text {
	flex: 1;
	min-width: 0;
}

.print-header-text h1 {
	margin: 0;
	font-size: 24px;
	font-weight: 700;
}

.print-header-text p {
	margin: 6px 0 0;
	font-size: 13px;
}

.print-share {
	display: flex;
	flex-direction: column;
	align-items: flex-end;
	flex-shrink: 0;
	gap: 4px;
}

.print-qr {
	width: 64px;
	height: 64px;
}

.print-share-url {
	margin: 0;
	max-width: 90px;
	font-size: 8px;
	text-align: right;
	word-break: break-all;
	color: #333;
}

.print-block {
	margin-top: 16px;
	padding-top: 6px;
	border-top: 1px solid #d8d8d8;
}

.print-block h2 {
	margin: 0 0 10px;
	font-size: 16px;
	font-weight: 700;
	break-after: avoid;
}

.print-instrument {
	margin-bottom: 12px;
}

.print-instrument h3 {
	margin: 0 0 5px;
	font-size: 14px;
	font-weight: 700;
	break-after: avoid;
}

.print-line {
	display: grid;
	gap: 8px;
	margin-bottom: 8px;
	break-inside: avoid;
}

.print-group {
	display: grid;
	gap: 0;
	padding: 0;
	border: 1px solid #111;
	min-height: 30px;
	background: #fff;
}

.print-note {
	display: inline-flex;
	min-width: 0;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	font-weight: 700;
	line-height: 1;
	padding: 4px 2px;
	border-right: 1px solid #d2d2d2;
}

.print-hit {
	display: grid;
	justify-items: center;
	gap: 4px;
}

.print-manoteo {
	padding-inline: 0;
}

.print-manoteo .print-hit {
	white-space: nowrap;
	min-width: 0;
	font-size: 10px;
}

.print-hit small {
	min-height: 1em;
	font-size: 10px;
}

.print-fingered {
	padding-inline: 0;
}

/* Subdivided strokes share the cell instead of wrapping, so every line keeps its height. */
.print-fingered .print-hit {
	flex: 1 1 0;
	min-width: 0;
}

.print-fingered .print-hit + .print-hit {
	border-left: 1px dotted #999;
}

.print-group.print-repeat-open {
	position: relative;
	padding-left: 4px;
}

.print-group.print-repeat-close {
	position: relative;
	padding-right: 4px;
}

/* The double bar is its own element: a box that mixes border widths loses its thin edges in the PDF. */
.print-sign {
	position: absolute;
	top: -1px;
	bottom: -1px;
	left: -1px;
	box-sizing: border-box;
	width: 5px;
	border: solid #111;
	border-width: 0 2px;
}

.print-sign-close {
	left: auto;
	right: -1px;
}

.print-group[data-times]::after {
	content: '×' attr(data-times);
	position: absolute;
	top: -14px;
	right: 0;
	font-size: 11px;
	font-weight: bold;
}

.print-line:has([data-meter], [data-times]) {
	margin-top: 14px;
}

.print-group[data-meter] {
	position: relative;
}

.print-group[data-meter]::before {
	content: attr(data-meter);
	position: absolute;
	top: -14px;
	left: 0;
	font-size: 10px;
	font-weight: bold;
}

.print-group.print-cut {
	border-style: dashed;
	border-color: #bbb;
	background: repeating-linear-gradient(135deg, #fff 0 5px, #eee 5px 6px);
}

.print-group:has(.print-fingered) {
	min-height: 36px;
}

.print-dense .print-note {
	font-size: 9px;
	letter-spacing: -.04em;
}

.print-dense .print-hit, .print-dense .print-hit small {
	font-size: 8px;
}

.print-dense .print-manoteo {
	flex-wrap: wrap;
	padding-block: 0;
}

.print-note:last-child {
	border-right: 0;
}

@media print {
	@page {
		size: A4 portrait;
		margin: 0;
	}

	body {
		background: #fff;
	}

	main {
		padding: 0 !important;
	}

	.screen-only {
		display: none !important;
	}

	.print-only {
		display: block !important;
	}

	.print-sheet {
		padding: 10mm;
		box-sizing: border-box;
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}
}
</style>
