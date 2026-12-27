export default defineEventHandler(event => content().contact(readLocale(event), isPreview(event)))
