export default defineEventHandler(event => content().layout(readLocale(event), isPreview(event)))
