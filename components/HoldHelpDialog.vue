<script setup lang="ts">
import type { HoldHelp } from '@/plugins/hold-help'

const help = useState<HoldHelp | undefined>('hold-help')
const open = computed({
	get: () => !!help.value,
	set: value => { if (!value) help.value = undefined }
})
</script>

<template>
	<UModal v-model:open="open" :title="help?.title" :description="help?.text">
		<template #footer>
			<UButton class="ml-auto" @click="() => { open = false }">Entendido</UButton>
		</template>
	</UModal>
</template>
