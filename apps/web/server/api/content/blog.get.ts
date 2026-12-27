export default defineEventHandler(event => content().blog(readLocale(event), isPreview(event)))
