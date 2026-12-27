export default defineEventHandler(event => content().resume(readLocale(event), isPreview(event)))
