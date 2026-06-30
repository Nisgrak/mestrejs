export default defineNuxtRouteMiddleware((to) => {
	if (to.name === 'Canvas' && typeof to.query.id === 'string') {
		return navigateTo({ path: `/canvas/${to.query.id}` }, { replace: true })
	}
})
