/** Sends a first visit of `/` to Czech when the browser asks for Czech or Slovak. A language chosen with the switch wins, and no other address redirects. */
export default defineNuxtRouteMiddleware(to => {
	if (import.meta.client || to.path !== '/') return
	const preferred = (useRequestHeader('accept-language') ?? '')
		.split(',')
		.map(entry => entry.trim().split(/[-;]/)[0]!.toLowerCase())
		.find(language => ['en', 'cs', 'sk'].includes(language))
	const language = useLanguageChoice().value ?? preferred
	if (language === 'cs' || language === 'sk') return navigateTo({ path: '/cs', query: to.query }, { redirectCode: 302 })
})
