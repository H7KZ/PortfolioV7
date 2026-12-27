export default defineEventHandler(event => content().home(readLocale(event), isPreview(event)))
