<template>
	<UApp>
		<VitePwaManifest />
		<NuxtLayout>
			<NuxtPage />
		</NuxtLayout>
	</UApp>
</template>


<script lang="ts" setup>
import { onMounted } from 'vue';
import posthog from 'posthog-js';

// Also in the browser, so the title comes back after visiting a page with its own.
useHead({ title: 'MestreJS' })

useServerSeoMeta({
	title: "MestreJS",
	description: "The place where brazilian music born",
	ogTitle: "MestreJS",
	ogDescription: "The place where brazilian music born",
	themeColor: "#E47C44"
})

let songStore = useSongStore()

onMounted(async () => {
	songStore.initNoteSpacing()
	songStore.initFlamSettings()

	const { token } = useDirectusToken();

	if (songStore.user === undefined && token.value) {
		songStore.user = (await useDirectusUser()).value
		posthog.identify(songStore.user?.id, { email: songStore.user?.email })
	}

})
</script>

<style>
* {
	box-sizing: border-box;
	border-width: 0;
	border-style: solid;
	border-color: #e5e7eb
}
</style>
