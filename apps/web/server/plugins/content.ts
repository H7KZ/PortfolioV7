import { loadStore, refresh } from '../utils/store'

export default defineNitroPlugin(() => {
	loadStore()
	void refresh()
})
