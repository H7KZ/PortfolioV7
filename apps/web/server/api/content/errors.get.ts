export default defineEventHandler(event => content().errors(readLocale(event), isPreview(event)))
