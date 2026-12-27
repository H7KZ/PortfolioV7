/** Routes are declared for GET. A HEAD request takes the same one, and Node sends its answer without the body; `event.node.req.method` still says HEAD. */
export default defineEventHandler(event => {
	if (event.method === 'HEAD') event._method = 'GET'
})
