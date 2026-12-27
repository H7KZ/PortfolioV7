const KEY = 'contact-draft'
/** Set while the browser itself sends the form, so the next page can tell a message just sent from an old address that says so. */
const SENDING_KEY = 'contact-sending'
const SAVE_DELAY_MS = 300

export const CONTACT_FORM_ID = 'contact-form'

/** The form as its field names and values, the way the browser would send it. */
export type ContactDraft = Record<string, string>

/**
 * Runs in the page before the app starts, which can take seconds on a slow phone. It fills the form in before an empty one can be
 * seen, and keeps what was typed when the visitor sends or leaves too early. A page without the form says the message was sent, and
 * the draft goes only when this tab really sent it.
 * Saving on submit too is needed: Firefox lost what was written while leaving when a page that is not ours answered the form.
 */
const EARLY_SCRIPT = `(()=>{try{
const s=sessionStorage,f=document.getElementById('${CONTACT_FORM_ID}');
const sending=s.getItem('${SENDING_KEY}');
s.removeItem('${SENDING_KEY}');
if(!f)return sending&&s.removeItem('${KEY}');
const d=JSON.parse(s.getItem('${KEY}'))||{};
for(const e of f.elements){
if(!e.name||!d[e.name])continue;
if(e.type==='radio')e.checked=e.value===d[e.name];
else if(!e.value||e.name==='submissionId')e.value=d[e.name]
}
const save=()=>{try{
if(!f.isConnected)return;
const v=Object.fromEntries(new FormData(f));
if(v.fullName||v.email||v.message)s.setItem('${KEY}',JSON.stringify(v))
}catch{}};
addEventListener('submit',e=>{save();try{e.defaultPrevented||s.setItem('${SENDING_KEY}','1')}catch{}});
addEventListener('pagehide',save)
}catch{}})()`

function stored(): ContactDraft {
	// Reading the property alone throws when the browser blocks storage.
	try {
		return (JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as ContactDraft | null) ?? {}
	} catch {
		return {}
	}
}

function store(draft: ContactDraft | null): void {
	try {
		if (draft) sessionStorage.setItem(KEY, JSON.stringify(draft))
		else sessionStorage.removeItem(KEY)
	} catch {
		// The form works without it.
	}
}

/** What the visitor already typed into the page from the server. Vue would drop part of it when it takes the form over. */
function typed(): ContactDraft {
	const form = document.getElementById(CONTACT_FORM_ID)
	if (!useNuxtApp().isHydrating || !(form instanceof HTMLFormElement)) return {}
	return Object.fromEntries([...new FormData(form)].flatMap(([name, value]) => (typeof value === 'string' && value ? [[name, value]] : [])))
}

/** Keeps an unsent message in this tab, across reloads, other pages and both languages. */
export function useContactDraft() {
	if (import.meta.server) useHead({ script: [{ innerHTML: EARLY_SCRIPT, tagPosition: 'bodyClose' }] })

	return {
		restored: import.meta.server ? {} : { ...stored(), ...typed() },

		/** Stores `current` after each change, or deletes the draft when it is null. The returned function does so at once. */
		keep(current: () => ContactDraft | null): () => void {
			let timer: ReturnType<typeof setTimeout> | undefined
			const save = () => {
				clearTimeout(timer)
				store(current())
			}
			watch(current, () => {
				clearTimeout(timer)
				timer = setTimeout(save, SAVE_DELAY_MS)
			})
			onMounted(() => window.addEventListener('pagehide', save))
			onBeforeUnmount(() => {
				window.removeEventListener('pagehide', save)
				save()
			})
			return save
		}
	}
}
