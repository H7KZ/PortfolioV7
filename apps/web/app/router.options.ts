import type { RouterConfig } from '@nuxt/schema'
import { START_LOCATION } from 'vue-router'

const withoutLocale = (path: string) => path.replace(/^\/cs(?=\/|$)/, '') || '/'

function placeOf(hash: string, behavior: ScrollBehavior) {
	const el = document.getElementById(hash.slice(1))
	return el ? { el, top: Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop), behavior } : { left: 0, top: 0 }
}

/** A link of the router only scrolls. The focus has to follow, or Tab goes on from the link and a screen reader says nothing. */
function goTo(hash: string, behavior: ScrollBehavior) {
	const el = document.getElementById(hash.slice(1))
	if (el && !el.contains(document.activeElement)) {
		el.tabIndex = -1
		el.focus({ preventScroll: true })
	}
	return placeOf(hash, behavior)
}

export default {
	scrollBehavior(to, from, savedPosition) {
		if (from === START_LOCATION) return savedPosition ?? (to.hash ? placeOf(to.hash, 'instant') : false)
		if (to.path === from.path) {
			if (savedPosition) return savedPosition
			if (to.hash) return goTo(to.hash, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')
			// A link to the current address goes to its top; a changed query alone moves nothing.
			return from.hash || to.fullPath === from.fullPath ? { left: 0, top: 0 } : false
		}
		// The other language is about as long, so the reader stays at the same place.
		if (!savedPosition && withoutLocale(to.path) === withoutLocale(from.path)) return false

		const nuxtApp = useNuxtApp()
		const router = useRouter()
		return new Promise(resolve => {
			nuxtApp.hooks.hookOnce('page:loading:end', () => {
				requestAnimationFrame(() => {
					// Another click can overtake a page that is still loading, and its scroll must not move the newer one.
					if (router.currentRoute.value.fullPath !== to.fullPath) return resolve(false)
					resolve(savedPosition ?? (to.hash ? goTo(to.hash, 'instant') : { left: 0, top: 0 }))
				})
			})
		})
	}
} satisfies RouterConfig
