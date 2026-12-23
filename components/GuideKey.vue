<script setup lang="ts">
// A button of the app inside a sentence, drawn as it looks on screen.
// Icon-only buttons take `label`, their name for screen readers.
defineProps<{ icon?: string, label?: string }>()
</script>

<template>
	<span class="guide-key"><UIcon v-if="icon" :name="icon" aria-hidden="true" /><slot /><span v-if="label" class="sr-only">{{ label }}</span></span>
</template>

<style>
.guide-key { display:inline-flex; align-items:center; gap:4px; padding:0 7px; border:1px solid #d9d6d2; border-radius:6px; background:white; color:var(--mestre-orange-dark); font-size:.92em; font-weight:650; line-height:1.6; min-height:1.7em; white-space:nowrap; vertical-align:middle }
.guide-key > .iconify { flex:none; font-size:1.1em }
</style>
