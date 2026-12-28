/**
 * Writes the V7 redesign copy and images into Payload.
 *
 *   pnpm --filter @portfolio/cms run seed:v7                    prints what would change
 *   SEED_V7_WRITE=1 pnpm --filter @portfolio/cms run seed:v7    writes it
 *
 * Reads docs/redesign/content/copy.{en,cs}.json and docs/redesign/assets (override with V7_COPY_DIR and
 * V7_ASSETS_DIR). English is written first and Czech second, reusing the English array row ids so localized
 * sub-fields pair up. Every document is compared with what is stored and only written when it differs, so a
 * second run reports no changes.
 *
 * Before anything else it compares the two copy files and stops when they differ in a field the CMS stores once for both languages.
 *
 * It overwrites the texts of published documents. It leaves a document alone that is unpublished, in the bin or
 * has a draft, never shows or hides one that exists, and never deletes. Services and jobs are found by their title.
 *
 * Refuses any database that `setup:local` did not make unless SEED_V7_ALLOW_REMOTE=1 is set.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { createLocalReq, getPayload, type FlattenedField, type Payload } from 'payload'
import { KEEP_FILE } from '../src/media/hooks'
import config from '../src/payload.config'
import { renderStoredHtml } from '../src/rich-text/stored-html'
import { ownerKeeps, readDatabase, SCRIPT_USER, seedWrites } from './guard'
import { same, sharedConflicts } from './shared-fields'

type Locale = 'en' | 'cs'
type Json = Record<string, unknown>

const LOCALES: Locale[] = ['en', 'cs']
const dirname = path.dirname(fileURLToPath(import.meta.url))
const REDESIGN = path.resolve(dirname, '../../../docs/redesign')
const COPY_DIR = path.resolve(process.env.V7_COPY_DIR ?? path.join(REDESIGN, 'content'))
const ASSETS_DIR = path.resolve(process.env.V7_ASSETS_DIR ?? path.join(REDESIGN, 'assets'))

/** Alt text per image in docs/redesign/assets/manifest.json. It says what the picture shows. */
const ALT: Record<string, Record<Locale, string>> = {
	'deeptrace-hero-hd': {
		en: 'DeepTrace lineage view: a flood extent product traced back through processing steps to a raw satellite downlink, with a trust mark per organization and one untrusted source flagged, demo data',
		cs: 'Pohled DeepTrace na původ dat: produkt mapy záplav vysledovaný přes kroky zpracování až k surovým datům ze satelitu, s označením důvěry u každé organizace a jedním nedůvěryhodným zdrojem, ukázková data'
	},
	'deeptrace-hashchain-hd': {
		en: 'DeepTrace hash-chain view: a file trace verified from block 407 up to reference block 412 against its SHA-512 hash, every link marked as passed, demo data',
		cs: 'Pohled DeepTrace na řetězec hashů: záznam souboru ověřený od bloku 407 po referenční blok 412 proti hashi SHA-512, každý článek označený jako ověřený, ukázková data'
	},
	'deeptrace-sources-hd': {
		en: 'DeepTrace table of trusted data sources: organizations with the options trust as origin and require signed ancestors, demo data',
		cs: 'Tabulka důvěryhodných zdrojů dat v DeepTrace: organizace s volbami důvěry jako původce a vyžadování podepsaných předků, ukázková data'
	},
	'deeptrace-verify-hd': {
		en: 'Two DeepTrace hash-chain checks side by side: every block passes on the left, tampered block 411 is flagged on the right, demo data',
		cs: 'Dvě kontroly řetězce hashů v DeepTrace vedle sebe: vlevo projdou všechny bloky, vpravo je označený pozměněný blok 411, ukázková data'
	},
	'ohlidame-hero-dark-hd': {
		en: 'Ohlídáme home page: a free e-shop check with an address field next to a lighthouse whose beam lights up a price finding marked as a recommendation',
		cs: 'Úvodní stránka Ohlídáme: bezplatná kontrola e-shopu s polem pro adresu vedle majáku, který svítí na zjištění o cenách označené jako doporučení'
	},
	'ohlidame-report-hd2': {
		en: 'Ohlídáme repair plan for a fictional test shop: two issues, two recommendations, two checks it could not judge and three passed, with the first three steps in order',
		cs: 'Plán oprav Ohlídáme pro smyšlený testovací e-shop: dva nedostatky, dvě doporučení, dvě neposouzené a tři splněné povinnosti a pořadí prvních tří kroků'
	},
	'ohlidame-finding-hd2': {
		en: 'One Ohlídáme finding: the terms do not mention out-of-court dispute resolution, with the quoted sentence from the page and a checklist to fix it, next to the task queue',
		cs: 'Jedno zjištění Ohlídáme: v obchodních podmínkách chybí mimosoudní řešení sporů, s citací ze stránky a kroky opravy vedle fronty úkolů'
	},
	'ohlidame-changes-hd2': {
		en: 'Ohlídáme log of rule changes: upcoming laws with their start date, who they affect and a link to the source',
		cs: 'Přehled změn v pravidlech v Ohlídáme: chystané zákony s datem účinnosti, koho se týkají a odkazem na zdroj'
	},
	'ohlidame-calculator-hd2': {
		en: 'Ohlídáme calculator of the lowest price in 30 days: a price history on the left, the resulting 1,399 CZK with a small chart on the right, sample data',
		cs: 'Kalkulačka nejnižší ceny za 30 dní v Ohlídáme: vlevo historie ceny, vpravo výsledek 1 399 Kč s malým grafem, ukázková data'
	},
	'ohlidame-guides-hd2': {
		en: 'Ohlídáme public guide for e-shops with a search field, topic filters and cards, the first about the withdrawal button required from January 2027',
		cs: 'Veřejná příručka Ohlídáme pro e-shopy s hledáním, filtry témat a kartami, první o tlačítku pro odstoupení od smlouvy povinném od ledna 2027'
	},
	'ohlidame-shop-hd': {
		en: 'Fictional test e-shop used to exercise Ohlídáme, labeled as selling nothing, with a list of made-up paper machines',
		cs: 'Smyšlený testovací e-shop pro ověřování Ohlídáme, označený jako nic neprodávající, se seznamem vymyšlených papírových strojů'
	},
	'iont-photos-hd': {
		en: 'Three installed IONT chargers: an e:car charging post, a smaller e:car unit in a garden and a wall-mounted e:bike charger',
		cs: 'Tři nainstalované nabíječky IONT: stojan e:car, menší jednotka e:car v zahradě a nástěnná nabíječka e:bike'
	},
	'kreditozrouti-usage-hd2': {
		en: 'Umami dashboard of Kreditožrouti from 16 June to 24 December 2026: 742 visitors, 972 visits, 2.74k views, 14% bounce rate and a bar for every day',
		cs: 'Přehled Umami pro Kreditožrouty od 16. června do 24. prosince 2026: 742 návštěvníků, 972 návštěv, 2,74 tis. zobrazení, míra okamžitého opuštění 14 % a sloupec za každý den'
	},
	'scorecard-report-hd': {
		en: 'Two pages of an exported Scorecard PDF: the compliance overview with charts and the cyber-risk treatment table, demo data',
		cs: 'Dvě strany PDF exportovaného ze Scorecard: přehled shody s grafy a tabulka opatření proti kybernetickým rizikům, ukázková data'
	},
	'iont-landing-hd': {
		en: 'IONT landing page introducing the public EV charging network',
		cs: 'Úvodní stránka IONT představující veřejnou síť nabíječek pro elektromobily'
	},
	'iont-phones-hd': {
		en: 'Three phones with the IONT driver app: finding a charger, paying and following a live charging session',
		cs: 'Tři telefony s aplikací IONT: hledání nabíječky, platba a průběh nabíjení v reálném čase'
	},
	'iont-charge-hd': {
		en: 'Paying for a charge: pick an amount, see the price, pay by card',
		cs: 'Platba za nabíjení: vyberete částku, vidíte cenu a zaplatíte kartou'
	},
	'iont-admin-hd': {
		en: 'IONT admin panel running on the charger, with configuration and diagnostics',
		cs: 'Administrace IONT běžící přímo v nabíječce, s nastavením a diagnostikou'
	},
	'iont-hero-hd': {
		en: 'Three phones with the IONT app: the profile menu, a charger device card and its settings',
		cs: 'Tři telefony s aplikací IONT: nabídka profilu, karta nabíječky a její nastavení'
	},
	'iont-driver-hd': {
		en: 'Four phone screens of the IONT charger app: a live charging session, two connectors at once, RFID cards and timers',
		cs: 'Čtyři obrazovky aplikace IONT pro nabíječku: probíhající nabíjení, dvě zásuvky najednou, karty RFID a časovače'
	},
	'iont-panel-hd': {
		en: 'IONT admin panel: the charger pairing screen with its code next to two phone screens with charger status and settings',
		cs: 'Administrace IONT: párování nabíječky s kódem vedle dvou obrazovek telefonu se stavem a nastavením nabíječky'
	},
	'kreditozrouti-timetable-hd2': {
		en: 'Kreditožrouti week timetable with six courses, lectures in green and seminars in blue, next to the course filters',
		cs: 'Týdenní rozvrh v Kreditožroutech se šesti předměty, přednášky zeleně a cvičení modře, vedle filtrů předmětů'
	},
	'kreditozrouti-optimizer-hd2': {
		en: 'Kreditožrouti optimizer with five suggested timetables for all chosen courses and more variants that leave one course out, each rated by its gaps',
		cs: 'Optimalizátor v Kreditožroutech s pěti navrženými rozvrhy pro všechny vybrané předměty a dalšími variantami bez jednoho předmětu, každá ohodnocená podle mezer'
	},
	'kreditozrouti-search-hd2': {
		en: 'Kreditožrouti course list with faculty, ECTS, Studolog rating and schedule columns next to filters for semester, time, rating and campus',
		cs: 'Seznam předmětů v Kreditožroutech se sloupci fakulta, ECTS, hodnocení ze Studologu a rozvrh vedle filtrů podle semestru, času, hodnocení a kampusu'
	},
	'disenchantment-world-hd': {
		en: 'Minecraft library with an anvil and an enchanting table among bookshelves, with enchanted swords, tools and books on display',
		cs: 'Knihovna v Minecraftu s kovadlinou a očarovacím stolem mezi regály, kolem vystavené očarované meče, nástroje a knihy'
	},
	'disenchantment-compare-hd': {
		en: 'Two anvil screens side by side: vanilla Minecraft refuses a sword and a book, with Disenchantment the anvil offers an enchanted book holding all five enchantments of the sword for 18 levels',
		cs: 'Dvě obrazovky kovadliny vedle sebe: vanilla Minecraft meč a knihu odmítne, s Disenchantment kovadlina nabídne očarovanou knihu se všemi pěti očarováními meče za 18 úrovní'
	},
	'disenchantment-anvil-hd': {
		en: 'Anvil screen with Disenchantment: a sword and books in the input slots and an enchanted book with Mending as the result for 15 levels',
		cs: 'Obrazovka kovadliny s Disenchantment: meč a knihy ve vstupních polích a očarovaná kniha s Mending jako výsledek za 15 úrovní'
	},
	'disenchantment-gui-hd': {
		en: 'Disenchantment admin GUI listing enchantments, with a tooltip showing Looting set to keep on disenchant and enabled on shatter',
		cs: 'Administrátorské GUI Disenchantment se seznamem očarování a popiskem, že se Looting při odčarování ponechá a při rozdělení je povolený'
	},
	'disenchantment-repo-hd2': {
		en: 'GitHub repository of Disenchantment with its files, 8 stars, 4 forks and 53 releases',
		cs: 'Repozitář Disenchantment na GitHubu se soubory, 8 hvězdičkami, 4 forky a 53 vydáními'
	},
	'kreditozrouti-dark-hd2': {
		en: 'Kreditožrouti in dark mode: the first step of the study plan wizard, choosing a faculty',
		cs: 'Kreditožrouti v tmavém režimu: první krok průvodce studijním plánem, výběr fakulty'
	},
	'kreditozrouti-desktop-hd2': {
		en: 'Kreditožrouti in light mode: the first step of the study plan wizard, choosing a faculty',
		cs: 'Kreditožrouti ve světlém režimu: první krok průvodce studijním plánem, výběr fakulty'
	},
	'kreditozrouti-mobile': {
		en: 'Kreditožrouti on a phone, showing the day view of a timetable',
		cs: 'Kreditožrouti v telefonu s denním pohledem na rozvrh'
	},
	'intedat-tasks-hd': {
		en: 'Intedat task list: companies with status, contact person and next contact date, next to filters for status, date and location, demo data',
		cs: 'Seznam úkolů v Intedatu: firmy se stavem, kontaktní osobou a termínem dalšího kontaktu vedle filtrů podle stavu, data a lokality, ukázková data'
	},
	'intedat-global-search-hd': {
		en: 'Intedat global search for logistics: matching companies and contact people with the term highlighted in each result, demo data',
		cs: 'Globální vyhledávání v Intedatu pro výraz logistics: nalezené firmy a kontaktní osoby se zvýrazněným výrazem, ukázková data'
	},
	'intedat-company-hd': {
		en: 'Intedat company detail: contact persons, the next meeting, activity buttons and the history of previous activities, demo data',
		cs: 'Detail firmy v Intedatu: kontaktní osoby, plánovaná schůzka, tlačítka aktivit a historie předchozích aktivit, ukázková data'
	},
	'scorecard-thumbnail-hd': {
		en: 'Scorecard table of risk treatments with deadline, function status, scope status and owner, filled with demo data',
		cs: 'Tabulka opatření ve Scorecard s termínem, stavem funkce, stavem rozsahu a vlastníkem, vyplněná ukázkovými daty'
	},
	'scorecard-main-hd': {
		en: 'Scorecard dashboard: overall compliance, compliance by treatment parameter and treatments planned by deadline, above the treatment table',
		cs: 'Přehled Scorecard: celková shoda, shoda podle parametrů opatření a opatření plánovaná podle termínu nad tabulkou opatření'
	},
	'kmk-hero-hd': {
		en: 'KMK family home page: a headline about accounting for small and medium firms next to a bakery receipt, a delivery note, an invoice and a tour ticket, sample documents',
		cs: 'Úvodní stránka KMK family: nadpis o účetnictví pro malé a střední firmy vedle účtenky z pekárny, dodacího listu, faktury a vstupenky, ukázkové doklady'
	},
	'kmk-trades-hd': {
		en: 'KMK family section on what makes the documents of e-shops, bakeries, carpenters and tours different',
		cs: 'Sekce KMK family o tom, čím se liší doklady e-shopů, pekáren, truhlářů a prohlídek'
	},
	'kmk-services-hd': {
		en: 'KMK family list of services: bookkeeping, tax records, financial statements, payroll, documents for a tax adviser and how the price is set',
		cs: 'Seznam služeb KMK family: vedení účetnictví, daňová evidence, účetní závěrka, mzdy, podklady pro daňového poradce a jak vzniká cena'
	},
	'kmk-phones-hd': {
		en: 'Three phone screens of the KMK family website: the hero with documents, the services and the trades',
		cs: 'Tři obrazovky webu KMK family v telefonu: úvod s doklady, služby a obory'
	},
	'kmk-editor-hd': {
		en: 'WordPress editor with the KMK family page as the client sees it: the headline is selected and ready to be retyped in place',
		cs: 'Editor WordPressu se stránkou KMK family tak, jak ji vidí klient: vybraný nadpis, který jde přepsat přímo na místě'
	},
	'kreditozrouti-dark-en-hd': {
		en: 'Kreditožrouti setup wizard in dark mode with the English interface, step 1 of 4: choosing one of eight faculties, each with its number of study plans',
		cs: 'Průvodce nastavením Kreditožroutů v tmavém režimu a v anglickém rozhraní, krok 1 ze 4: výběr z osmi fakult s počtem studijních plánů'
	},
	'kreditozrouti-desktop-en-hd': {
		en: 'Kreditožrouti setup wizard in light mode with the English interface, step 1 of 4: choosing one of eight faculties, each with its number of study plans',
		cs: 'Průvodce nastavením Kreditožroutů ve světlém režimu a v anglickém rozhraní, krok 1 ze 4: výběr z osmi fakult s počtem studijních plánů'
	},
	'kreditozrouti-timetable-en-hd': {
		en: 'Weekly timetable in Kreditožrouti with six courses worth 37 ECTS, lectures in green and exercises in blue, and one course marked as incomplete',
		cs: 'Týdenní rozvrh v Kreditožroutech v anglickém rozhraní: šest předmětů za 37 ECTS, přednášky zeleně, cvičení modře a jeden předmět označený jako nekompletní'
	},
	'kreditozrouti-search-en-hd': {
		en: 'Kreditožrouti course list with 847 courses: filters on the left, a table with credits, completion, Studolog rating and teaching days on the right',
		cs: 'Seznam 847 předmětů v Kreditožroutech v anglickém rozhraní: vlevo filtry, vpravo tabulka s kredity, ukončením, hodnocením ze Studologu a dny výuky'
	},
	'kreditozrouti-optimizer-en-hd': {
		en: 'Kreditožrouti optimizer with five suggested timetables that fit all courses and more options that drop one course, each rated by the gaps between classes',
		cs: 'Optimalizátor Kreditožroutů v anglickém rozhraní: pět návrhů rozvrhu se všemi předměty a další varianty bez jednoho předmětu, každá ohodnocená podle mezer mezi hodinami'
	},
	'insis-mcp-home-hd': {
		en: 'The InSIS MCP website: a short introduction, the server address bpmcp.vse.cz with a copy button, and tabs with setup guides for 11 AI apps',
		cs: 'Web InSIS MCP v anglické verzi: krátký úvod, adresa serveru bpmcp.vse.cz s tlačítkem pro kopírování a záložky s návody pro 11 AI aplikací'
	},
	'insis-mcp-questions-hd': {
		en: 'A table of example questions about courses, study offices, study plans and timetables, with a list below of what the service cannot do',
		cs: 'Tabulka s příklady otázek na předměty, studijní oddělení, studijní plány a rozvrhy, pod ní seznam toho, co služba neumí'
	},
	'insis-mcp-tool-call-hd': {
		en: 'A terminal with a call of the get_timetable tool on the public server. The reply lists seven parallel seminars of the course 4ST206 and ends with the date of the data',
		cs: 'Terminál s voláním nástroje get_timetable na veřejném serveru. Odpověď vypisuje sedm paralelních cvičení předmětu 4ST206 a končí datem dat'
	},
	'proofstone-test-hd': {
		en: 'A Java test from the Proofstone repository: a client puts iron and gold into an anvil on a Paper 26.3 server and the test expects one diamond',
		cs: 'Test v Javě z repozitáře Proofstone: klient vloží do kovadliny na serveru Paper 26.3 železo a zlato a test čeká jeden diamant'
	},
	'proofstone-nightly-hd': {
		en: 'A terminal with the nightly run of the Disenchantment tests: all eight servers succeeded, and on Paper 26.3 177 tests ran with no failure and one skipped',
		cs: 'Terminál s nočním během testů Disenchantmentu: všech osm serverů prošlo a na Paperu 26.3 proběhlo 177 testů bez chyby, jeden byl přeskočen'
	},
	'proofstone-decisions-hd': {
		en: 'A page of the Proofstone documentation with a table of architecture decision records, each with its number, title and status',
		cs: 'Stránka dokumentace Proofstone s tabulkou záznamů o architektonických rozhodnutích, u každého je číslo, název a stav'
	},
	'post-traefik-diagram-hd': {
		en: "Diagram: requests go through Cloudflare to Traefik inside Docker Compose, which routes them to three containers, while Let's Encrypt issues one wildcard certificate through Cloudflare DNS",
		cs: "Schéma: požadavky jdou přes Cloudflare do Traefiku v Docker Compose, který je směruje na tři kontejnery, a Let's Encrypt vydá jeden wildcard certifikát přes DNS v Cloudflare"
	},
	'ohlidame-tour': {
		en: 'Screen recording of Ohlídáme: the home page, a sample repair plan for a fictional shop with one finding opened, and the 30-day lowest price calculator recalculating a discount',
		cs: 'Záznam obrazovky Ohlídáme: úvodní stránka, ukázkový plán oprav smyšleného e-shopu s otevřeným zjištěním a kalkulačka nejnižší ceny za 30 dní, která přepočítá slevu'
	},
	'kreditozrouti-tour': {
		en: 'Screen recording of Kreditožrouti: choosing a faculty, year and study plan, then adding a lecture and an exercise of a sixth course to a weekly timetable without conflicts',
		cs: 'Záznam obrazovky Kreditožroutů: výběr fakulty, roku nástupu a studijního plánu a potom přidání přednášky a cvičení šestého předmětu do týdenního rozvrhu bez kolizí'
	},
	portrait: {
		en: 'Jan Komínek, smiling, in glasses and a white shirt, cut out from his background',
		cs: 'Jan Komínek s úsměvem, v brýlích a bílé košili, vystřižený z pozadí'
	},
	'portrait-resume': {
		en: 'Jan Komínek sitting in the snow in a cap and backpack, with a dog next to him',
		cs: 'Jan Komínek sedí ve sněhu v čepici a s batohem, vedle něj pes'
	},
	'post-traefik-cover': {
		en: 'Cloudflare form for creating an API token with the Zone DNS Edit permission for one zone and a client IP filter',
		cs: 'Formulář Cloudflare pro vytvoření API tokenu s oprávněním Zone DNS Edit pro jednu zónu a filtrem IP adres klienta'
	}
}

/** Alt text of the two screenshots inside the Traefik post, whose media came from V6 with the post title as alt. */
const TRAEFIK_IMAGE_ALT: Record<string, Record<Locale, string>> = {
	'posts-traefik_with_cloudflare_inside_docker_simplified-image-1.webp': {
		en: 'Cloudflare API token form: Zone DNS Edit permission, one zone, client IP filter',
		cs: 'Formulář Cloudflare pro API token: oprávnění Zone DNS Edit, jedna zóna, filtr IP adres klienta'
	},
	'posts-traefik_with_cloudflare_inside_docker_simplified-image_2-1.webp': {
		en: 'Cloudflare API token form: Zone Zone Read permission, one zone, client IP filter',
		cs: 'Formulář Cloudflare pro API token: oprávnění Zone Zone Read, jedna zóna, filtr IP adres klienta'
	}
}

/** Strings the design needs that the copy JSON does not carry yet. */
const EXTRA: Record<
	Locale,
	{ homeTitle: string; navLabel: string; newTabLabel: string; primarySkillLabel: string; locality: string; jobTitle: string; personDescription: string }
> = {
	en: {
		homeTitle: 'Jan Komínek · Fullstack Engineer · Prague',
		navLabel: 'Main navigation',
		newTabLabel: '(opens in a new tab)',
		primarySkillLabel: '(daily)',
		locality: 'Prague',
		jobTitle: 'Fullstack Engineer',
		personDescription:
			'Freelance fullstack engineer based in Prague, Czech Republic. Takes products from an empty repository to production with TypeScript, Vue, React, Node.js, PostgreSQL and Docker. Seven companies since 2022; creates and runs Ohlídáme, a compliance check for Czech e-shops, and Kreditožrouti, a live course scheduler. Available for freelance work, around 10 hours a week, hybrid in Prague or fully remote. Not the Czech actor of the same name.'
	},
	cs: {
		homeTitle: 'Jan Komínek · Fullstack vývojář · Praha',
		navLabel: 'Hlavní navigace',
		newTabLabel: '(otevře se v nové kartě)',
		primarySkillLabel: '(denně)',
		locality: 'Praha',
		jobTitle: 'Fullstack vývojář',
		personDescription:
			'Fullstack vývojář na volné noze z Prahy. Dovádí produkty od prázdného repozitáře do produkce s TypeScriptem, Vue, Reactem, Node.js, PostgreSQL a Dockerem. Od roku 2022 sedm firem; vytvořil a provozuje Ohlídáme, kontrolu povinností pro české e-shopy, a Kreditožrouty, fungující plánovač rozvrhu. Bere zakázky na IČO, zhruba 10 hodin týdně, hybridně v Praze nebo plně na dálku. Nejde o stejnojmenného českého herce.'
	}
}

const MIME: Record<string, string> = { '.avif': 'image/avif', '.webp': 'image/webp', '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }

function log(message: string): void {
	console.log(`seed-v7: ${message}`)
}

function isObject(value: unknown): value is Json {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const payload: Payload = await getPayload({ config })
const DRY_RUN = !seedWrites(process.env, await readDatabase(payload))
const editorConfig = await editorConfigFactory.default({ config: payload.config })
/** Czech typography: a one-letter word stays with the next word, a number with its unit and the thousands of a number with the rest of it. */
function czechSpaces(text: string): string {
	return text
		.replace(/(?<=^|[\s(„])([ksvzouaiKSVZOUAI]) (?=\S)/g, '$1 ')
		.replace(/(\d) (?=(?:Kč|%|min|km|kW|GB|MB|h|hodin|minut|dní|měsíců)(?!\p{L})|(?:tis|měs)\.)/gu, '$1 ')
		.replace(/(?<![\p{L}\d.,])(\d{1,3}) (?=\d{3}(?!\d))/gu, '$1 ')
}

function withCzechSpaces<T>(value: T): T {
	if (typeof value === 'string') return czechSpaces(value) as T
	if (Array.isArray(value)) return value.map(withCzechSpaces) as T
	if (typeof value !== 'object' || value === null) return value
	return Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, withCzechSpaces(nested)])) as T
}

const copy: Record<Locale, Json> = {
	en: JSON.parse(await fs.readFile(path.join(COPY_DIR, 'copy.en.json'), 'utf8')),
	cs: withCzechSpaces(JSON.parse(await fs.readFile(path.join(COPY_DIR, 'copy.cs.json'), 'utf8')))
}
const manifest = JSON.parse(await fs.readFile(path.join(ASSETS_DIR, 'manifest.json'), 'utf8')) as {
	assets: { name: string; width: number; height: number; files: string[] }[]
}

let changed = 0
let unchanged = 0
const leftAlone = new Set<string>()

/** During the first pass the writers only compare the languages, so a conflict stops the seed before anything is written. */
let checking = true
const conflicts: string[] = []

function compareLanguages(label: string, fields: FlattenedField[], build: (locale: Locale) => Json): void {
	conflicts.push(...sharedConflicts(fields, build('en'), build('cs')).map(conflict => `${label} ${conflict}`))
}

function pick<T = Json>(locale: Locale, dotted: string): T {
	const value = dotted.split('.').reduce<unknown>((node, part) => (node as Json | undefined)?.[part], copy[locale])
	if (value === undefined) throw new Error(`copy.${locale}.json has no ${dotted}`)
	return value as T
}

// ------------------------------------------------------------------------------------------- diffing

/** Paths where `stored` differs from `desired`, looking only at keys `desired` sets and ignoring row ids. */
function differences(stored: unknown, desired: unknown, prefix = ''): string[] {
	if (Array.isArray(desired)) {
		const rows = Array.isArray(stored) ? stored : []
		if (rows.length !== desired.length) return [`${prefix} (${rows.length} → ${desired.length} rows)`]
		return desired.flatMap((row, index) => differences(rows[index], row, `${prefix}[${index}]`))
	}
	if (isObject(desired)) {
		if (desired.root && isObject(desired.root)) {
			return lexicalText(stored) === lexicalText(desired) ? [] : [`${prefix} (rich text)`]
		}
		const record = isObject(stored) ? stored : {}
		return Object.entries(desired)
			.filter(([key]) => key !== 'id')
			.flatMap(([key, value]) => differences(record[key], value, prefix ? `${prefix}.${key}` : key))
	}
	return same(stored, desired) ? [] : [`${prefix}: ${preview(stored)} → ${preview(desired)}`]
}

function preview(value: unknown): string {
	const text = JSON.stringify(value) ?? 'undefined'
	return text.length > 60 ? `${text.slice(0, 57)}...` : text
}

/** The text with link targets, so a link added to unchanged words still counts as a change. */
function lexicalText(state: unknown): string {
	const walk = (node: unknown): string => {
		if (!isObject(node)) return ''
		if (typeof node.text === 'string') return node.text
		const children = Array.isArray(node.children) ? node.children : []
		const joined = children.map(walk).join(node.type === 'root' ? '\n\n' : '')
		return isObject(node.fields) && typeof node.fields.url === 'string' ? `${joined} (${node.fields.url})` : joined
	}
	return isObject(state) ? walk(state.root).trim() : ''
}

/** Copies array row ids from the stored English document onto the Czech payload, so rows pair up by index. */
function withRowIds(stored: unknown, next: unknown): unknown {
	if (Array.isArray(next) && Array.isArray(stored)) {
		return next.map((row, index) => {
			const storedRow = stored[index]
			if (!isObject(row) || !isObject(storedRow)) return row
			return { ...(withRowIds(storedRow, row) as Json), id: storedRow.id }
		})
	}
	if (isObject(next) && isObject(stored) && !next.root) {
		return Object.fromEntries(Object.entries(next).map(([key, value]) => [key, withRowIds(stored[key], value)]))
	}
	return next
}

function report(label: string, diff: string[]): boolean {
	if (diff.length === 0) {
		unchanged += 1
		return false
	}
	changed += 1
	log(`${DRY_RUN ? 'would change' : 'changing'} ${label}`)
	// The dry run is where the owner looks for edits of their own, so it leaves nothing out.
	const shown = DRY_RUN ? diff : diff.slice(0, 25)
	for (const line of shown) console.log(`    ${line}`)
	if (diff.length > shown.length) console.log(`    ... ${diff.length - shown.length} more`)
	return true
}

// --------------------------------------------------------------------------------------------- writes

type GlobalSlug = Parameters<Payload['updateGlobal']>[0]['slug']
type CollectionSlug = 'pages' | 'projects' | 'posts' | 'experience' | 'testimonials' | 'services' | 'media'

/** A global with drafts stays unpublished unless the write says otherwise. */
function hasDrafts(slug: GlobalSlug): boolean {
	const versions = payload.config.globals.find(global => global.slug === slug)?.versions
	return typeof versions === 'object' && Boolean(versions.drafts)
}

/** Says why a document stays as it is. Nothing the owner took off the site or is still writing may go public here. */
function isKept(label: string, reason: string | null): boolean {
	if (reason && !checking && !leftAlone.has(label)) {
		leftAlone.add(label)
		log(`left alone: ${label} ${reason}`)
	}
	return reason !== null
}

async function isDocumentKept(collection: CollectionSlug, id: number, label: string): Promise<boolean> {
	const read = async (draft: boolean) => (await payload.findByID({ collection, id, depth: 0, draft, trash: true, locale: 'all' })) as unknown as Json
	return isKept(label, ownerKeeps(await read(false), await read(true)))
}

async function isGlobalKept(slug: GlobalSlug): Promise<boolean> {
	const read = async (draft: boolean) => (await payload.findGlobal({ slug, depth: 0, draft, locale: 'all' })) as unknown as Json
	const [visible, newest] = [await read(false), await read(true)]
	// A global that was never saved has no date, and its default status says nothing about the owner.
	return Boolean(visible.createdAt || newest.createdAt) && isKept(`global ${slug}`, ownerKeeps(visible, newest))
}

async function writeGlobal(slug: GlobalSlug, build: (locale: Locale) => Json, drafts = hasDrafts(slug)): Promise<void> {
	if (checking) return compareLanguages(`global ${slug}`, payload.config.globals.find(global => global.slug === slug)!.flattenedFields, build)
	const status = drafts ? { _status: 'published' } : {}
	if (drafts && (await isGlobalKept(slug))) return
	let english: unknown = null
	for (const locale of LOCALES) {
		const stored = await payload.findGlobal({ slug, locale, depth: 0, fallbackLocale: false as never })
		const data = locale === 'en' ? { ...build('en'), ...status } : withRowIds(english ?? stored, { ...build('cs'), ...status })
		const write = report(`global ${slug} [${locale}]`, differences(stored, data))
		const saved = write && !DRY_RUN ? await payload.updateGlobal({ slug, locale, data: data as never, depth: 0, user: SCRIPT_USER }) : stored
		if (locale === 'en') english = saved
	}
}

/** Updates (or creates, when `id` is null) one document, English first, then Czech. Returns its id. `onCreate` holds what only a new document gets. */
async function writeDocument(
	collection: CollectionSlug,
	label: string,
	id: number | null,
	build: (locale: Locale) => Json,
	onCreate: Json = {}
): Promise<number | null> {
	if (checking) {
		compareLanguages(`${collection}/${label}`, payload.collections[collection].config.flattenedFields, build)
		return id
	}
	if (id && collection !== 'media' && (await isDocumentKept(collection, id, `${collection}/${label}`))) return id
	let english: unknown = null
	let docId = id
	for (const locale of LOCALES) {
		const stored = docId ? await payload.findByID({ collection, id: docId, locale, depth: 0, draft: false, fallbackLocale: false as never }) : null
		const data = locale === 'en' ? { ...build('en'), ...(id ? {} : onCreate) } : withRowIds(english ?? stored, build('cs'))
		const write = report(`${collection}/${label} [${locale}]`, docId ? differences(stored, data) : ['(new document)'])
		if (!write || DRY_RUN) {
			if (locale === 'en') english = stored
			continue
		}
		const saved = docId
			? await payload.update({ collection, id: docId, locale, data: data as never, depth: 0 })
			: await payload.create({ collection, locale, data: data as never, depth: 0 })
		docId = Number(saved.id)
		if (locale === 'en') english = saved
	}
	return docId
}

// --------------------------------------------------------------------------------------------- media

const mediaByName = new Map<string, number>()

/** Built by docs/redesign/cv/build.mjs. A new version needs a new name, because the seed keeps a file it already has. */
const CV_FILE = 'jan-kominek-cv-2026-12-27.pdf'
const CV_FILE_CS = 'jan-kominek-cv-2026-12-27-cs.pdf'

async function findMedia(filename: string): Promise<number | null> {
	const found = await payload.find({ collection: 'media', where: { filename: { equals: filename } }, limit: 1, depth: 0 })
	return found.docs[0] ? Number(found.docs[0].id) : null
}

async function uploadFile(filename: string): Promise<number | null> {
	const existing = await findMedia(filename)
	if (existing || checking) return existing
	changed += 1
	log(`${DRY_RUN ? 'would upload' : 'uploading'} media ${filename}`)
	if (DRY_RUN) return null
	const data = await fs.readFile(path.join(ASSETS_DIR, filename))
	const doc = await payload.create({
		collection: 'media',
		data: {},
		context: KEEP_FILE,
		file: { data, mimetype: MIME[path.extname(filename)] ?? 'application/octet-stream', name: filename, size: data.length }
	})
	return Number(doc.id)
}

/** Built by docs/redesign/share/build.mjs, which names the files with the same version. */
const SHARE_VERSION = 'v2'

/** A share image shows the title, so its alt text is that title. The one of the site shows the name and the trade. */
function shareAlt(name: string): Record<Locale, string> | undefined {
	const match = new RegExp(`^share-(.+)-(?:en|cs)-${SHARE_VERSION}$`).exec(name)
	if (!match) return undefined
	const title = (locale: Locale) => {
		if (match[1] === 'site') {
			const { name, subtitle } = pick<Json>(locale, 'globals.resume')
			return `${String(name).replace(/\.$/, '')} · ${String(subtitle)}`
		}
		return (
			pick<CopyProject[]>(locale, 'collections.projects').find(project => project.slug === match[1])?.title ??
			pick<Record<string, CopyPost>>(locale, 'collections.posts')[match[1]!]!.title
		)
	}
	return { en: title('en'), cs: title('cs') }
}

function shareImage(slug: string, locale: Locale): number | null {
	return image(`share-${slug}-${locale}-${SHARE_VERSION}`)
}

async function importMedia(): Promise<void> {
	for (const asset of manifest.assets) {
		const ids = new Map<string, number | null>()
		for (const file of asset.files) ids.set(file, await uploadFile(file))

		const primary = asset.files.includes(`${asset.name}.webp`) ? `${asset.name}.webp` : asset.files[0]!
		const id = ids.get(primary) ?? null
		const alt = ALT[asset.name] ?? shareAlt(asset.name)
		if (!alt) throw new Error(`ALT has no entry for ${asset.name}`)

		const has = (file: string) => asset.files.includes(file)
		const formats = {
			avif: has(`${asset.name}.avif`) ? `${asset.name}.avif` : null,
			avif800: has(`${asset.name}-800.avif`) ? `${asset.name}-800.avif` : null,
			webp800: has(`${asset.name}-800.webp`) ? `${asset.name}-800.webp` : null,
			avif1600: has(`${asset.name}-1600.avif`) ? `${asset.name}-1600.avif` : null,
			webp1600: has(`${asset.name}-1600.webp`) ? `${asset.name}-1600.webp` : null
		}
		if (id) {
			await writeDocument('media', primary, id, locale => ({ alt: alt[locale], formats }))
			mediaByName.set(asset.name, id)
		}
	}
	log(`media: ${mediaByName.size} images`)
}

function image(name: string | undefined | null): number | null {
	if (!name) return null
	// Nothing is uploaded yet during the check, but two names still have to be two different pictures.
	if (checking) return manifest.assets.findIndex(asset => asset.name === name) + 1 || null
	return mediaByName.get(name) ?? null
}

// ----------------------------------------------------------------------------------------- rich text

function paragraphs(texts: string[]): Json {
	return convertMarkdownToLexical({ editorConfig, markdown: texts.join('\n\n') }) as unknown as Json
}

// ------------------------------------------------------------------------------------------- globals

/** SEO titles reuse the navigation labels; the site appends the name, so "Résumé" becomes "Résumé · Jan Komínek". */
function navLabel(locale: Locale, href: string): string {
	const navigation = pick<Json>(locale, 'globals.navigation')
	const items = [...(navigation.items as Link[]), ...((navigation.mobileMenu as Json).extraItems as Link[])]
	const item = items.find(entry => entry.href === href)
	if (!item) throw new Error(`navigation has no ${href}`)
	return item.label
}

interface Link {
	label: string
	href: string
}

async function importGlobals(): Promise<void> {
	await writeGlobal('navigation', locale => {
		const nav = pick<Json>(locale, 'globals.navigation')
		const mobile = nav.mobileMenu as Json
		return {
			wordmark: nav.wordmark,
			navLabel: EXTRA[locale].navLabel,
			items: (nav.items as Json[]).map(item => ({ label: item.label, href: item.href, match: item.match, visible: true })),
			hire: nav.hire,
			toggleLanguageLabel: nav.toggleLanguageLabel,
			languageLabel: nav.languageLabel,
			toggleMenuLabel: nav.toggleMenuLabel,
			closeMenuLabel: nav.closeMenuLabel,
			currentLabel: nav.currentLabel,
			lightThemeLabel: nav.lightThemeLabel,
			darkThemeLabel: nav.darkThemeLabel,
			languageNames: mobile.languages,
			mobileMenu: { extraItems: mobile.extraItems, primaryCta: mobile.primaryCta, email: mobile.email }
		}
	})

	await writeGlobal('footer', locale => {
		const footer = pick<Json>(locale, 'globals.footer')
		const labelOf = (href: string) => (footer.links as Json[]).find(row => row.href === href)?.label
		const cta = footer.cta as Json
		const terminal = cta.terminal as { prompt: string; rows: Json[] }
		return {
			cta: {
				title: cta.title,
				titleAccent: cta.titleAccent,
				body: cta.body,
				primaryCta: cta.primaryCta,
				secondaryCtaLabel: (cta.secondaryCta as Link).label,
				terminalPrompt: terminal.prompt,
				terminalRows: terminal.rows.map(row => ({ key: row.key, value: row.value, href: row.href ?? null, live: row.live === true }))
			},
			copyright: footer.copyright,
			links: (footer.links as Json[]).map(row => ({
				label: row.label,
				href: row.href,
				external: row.external === true,
				arrow: row.arrow === true
			})),
			privacyLabel: labelOf('/privacy'),
			termsLabel: labelOf('/terms')
		}
	})

	await writeGlobal(
		'home',
		locale => {
			const home = pick<Json>(locale, 'globals.home')
			const hero = home.hero as Json
			const now = home.now as Json
			const work = home.work as Json
			const more = home.more as Json
			const services = home.services as Json
			const testimonials = home.testimonials as Json
			return {
				eyebrowCommand: hero.eyebrowCommand,
				eyebrowCommandShort: hero.eyebrowCommandShort,
				headline: hero.headline,
				valueProp: hero.valueProp,
				primaryCta: hero.primaryCta,
				secondaryCta: hero.secondaryCta,
				availability: { detail: hero.availability },
				portrait: image('portrait'),
				portraitCaption: hero.portraitCaption,
				now: {
					label: now.label,
					moreLabel: now.moreLabel,
					updated: now.updated,
					items: (now.items as Json[]).map(item => ({
						key: item.key,
						value: item.value,
						href: item.href ?? null,
						detail: item.detail ?? null,
						onHome: item.onHome === true
					}))
				},
				work: { heading: work.heading, sub: work.sub },
				readCaseStudyLabel: work.readCaseStudyLabel,
				more: {
					heading: more.heading,
					sub: more.sub,
					clientLabel: more.clientLabel,
					openLabel: more.openLabel,
					items: (more.items as Json[]).map(item => ({
						meta: item.meta,
						title: item.title,
						description: item.description,
						kind: item.kind ?? 'client',
						linkLabel: item.linkLabel,
						href: item.href ?? null,
						external: item.external === true
					}))
				},
				services: { heading: services.heading, sub: services.sub, moreLabel: services.moreLabel, moreHref: services.moreHref },
				testimonials: { heading: testimonials.heading, sub: testimonials.sub },
				readMoreLabel: testimonials.readMoreLabel,
				allRecommendationsLabel: testimonials.allRecommendationsLabel,
				allRecommendationsUrl: testimonials.allRecommendationsUrl,
				quoteLimit: testimonials.quoteLimit,
				meta: { title: EXTRA[locale].homeTitle, description: home.metaDescription, image: shareImage('site', locale) }
			}
		},
		true
	)

	await writeGlobal('project-page', locale => {
		const labels = pick<Json>(locale, 'globals.project-page')
		return { ...labels }
	})

	const cv = await uploadFile(CV_FILE)
	const cvCs = await uploadFile(CV_FILE_CS)
	await writeGlobal(
		'resume',
		locale => {
			const resume = pick<Json>(locale, 'globals.resume')
			const header = (key: string) => {
				const section = resume[key] as Json
				return { heading: section.heading, ...(key === 'education' ? {} : { sub: section.sub }) }
			}
			return {
				label: resume.label,
				name: resume.name,
				subtitle: resume.subtitle,
				bio: resume.bio,
				portrait: image('portrait-resume'),
				...(cv ? { cv } : {}),
				...(cvCs && locale === 'cs' ? { cvLocal: cvCs } : {}),
				showMoreLabel: resume.showMoreLabel,
				showLessLabel: resume.showLessLabel,
				downloadLabel: resume.downloadLabel,
				hireCta: resume.hireCta,
				impact: resume.impact,
				experience: header('experience'),
				ownProduct: header('ownProduct'),
				leadership: header('leadership'),
				education: header('education'),
				skills: header('skills'),
				primarySkillLabel: EXTRA[locale].primarySkillLabel,
				meta: { title: navLabel(locale, '/resume'), description: resume.metaDescription, image: shareImage('site', locale) },
				skillGroups: (resume.skillGroups as { title: string; skills: string[] }[]).map(group => ({
					title: group.title,
					skills: group.skills.map(skill => ({ name: skill.replace(/\*$/, ''), primary: skill.endsWith('*') }))
				}))
			}
		},
		true
	)

	await writeGlobal('contact', locale => {
		const contact = pick<Json>(locale, 'globals.contact')
		return { ...contact, meta: { title: navLabel(locale, '/contact'), description: contact.intro, image: shareImage('site', locale) } }
	})

	await writeGlobal('contact-form', locale => {
		const form = pick<Json>(locale, 'globals.contact-form')
		const message = form.message as Json
		const budget = form.budget as Json
		const validation = form.validation as Json
		return {
			fullName: form.fullName,
			email: form.email,
			message: { label: message.label, placeholder: message.placeholder, placeholderShort: message.placeholderShort, hint: message.hint },
			budget: { label: budget.label, hint: budget.hint, options: budget.options },
			topicLine: form.topicLine,
			projectType: form.projectType,
			advancedLabel: form.advancedLabel,
			advancedHint: form.advancedHint,
			privacyNote: form.privacyNote,
			sendLabel: form.sendLabel,
			sendingLabel: form.sendingLabel,
			success: form.success,
			errorMessage: form.errorMessage,
			errorRateLimited: form.errorRateLimited,
			errorForbidden: form.errorForbidden,
			validation: {
				summaryOne: validation.summaryOne,
				summaryMany: validation.summaryMany,
				required: validation.required,
				invalidEmail: validation.invalidEmail,
				tooShort: validation.tooShort,
				tooLong: validation.tooLong,
				invalidOption: validation.invalidOption,
				invalidDate: validation.invalidDate
			}
		}
	})

	await writeGlobal('errors', locale => ({ ...pick<Json>(locale, 'globals.errors') }))

	await writeGlobal('blog', locale => {
		const blog = pick<Json>(locale, 'globals.blog')
		return { ...blog, meta: { title: navLabel(locale, '/blog'), description: blog.lead, image: shareImage('site', locale) } }
	})

	// effectiveDate is a legal date that only the owner sets, so just the wording around it is seeded.
	for (const slug of ['privacy', 'terms'] as const) {
		await writeGlobal(
			slug,
			locale => {
				const page = pick<Json>(locale, `globals.${slug}`)
				return {
					label: page.label,
					title: page.title,
					updatedLabel: page.updatedLabel,
					bindingNote: page.bindingNote,
					tocLabel: page.tocLabel,
					meta: { description: page.metaDescription, image: shareImage('site', locale) }
				}
			},
			true
		)
	}

	const siteUrl = String(((await payload.findGlobal({ slug: 'site', depth: 0 })) as unknown as Json).siteUrl ?? 'https://jankominek.com').replace(/\/$/, '')
	const texts = llmsTexts(siteUrl)
	await writeGlobal('site', locale => {
		const resume = pick<Json>(locale, 'globals.resume')
		const skills = (resume.skillGroups as { skills: string[] }[]).flatMap(group => group.skills.filter(skill => skill.endsWith('*')))
		return {
			llmsTxt: texts.short,
			llmsFullTxt: texts.full,
			newTabLabel: EXTRA[locale].newTabLabel,
			locality: EXTRA[locale].locality,
			jobTitle: EXTRA[locale].jobTitle,
			personDescription: EXTRA[locale].personDescription,
			description: EXTRA[locale].personDescription,
			// The field holds one picture for both languages. It shows only on an address without a page of its own; every page has its card in `meta`.
			image: shareImage('site', 'en'),
			sameAs: ['https://www.linkedin.com/in/jan-kominek', 'https://github.com/H7KZ'],
			knowsAbout: skills.map(skill => skill.replace(/\*$/, ''))
		}
	})
}

/** /llms.txt and /llms-full.txt, built from the English copy so they say what the site says. The Czech pages are listed too, for questions in Czech. */
function llmsTexts(siteUrl: string): { short: string; full: string } {
	const hero = pick<Json>('en', 'globals.home.hero')
	const resume = pick<Json>('en', 'globals.resume')
	const contact = pick<Json>('en', 'globals.contact')
	const projects = pick<CopyProject[]>('en', 'collections.projects')
	const experience = pick<Record<string, Json[]>>('en', 'collections.experience')
	const skills = (resume.skillGroups as { title: string; skills: string[] }[]).map(
		group => `${group.title}: ${group.skills.map(skill => skill.replace(/\*$/, '')).join(', ')}`
	)
	const name = (title: string) => title.replace(/\.$/, '')
	const address = (locale: Locale, target: string) => (locale === 'cs' ? `${siteUrl}/cs${target}`.replace(/\/$/, '') : siteUrl + target)
	const keyPages = (locale: Locale) => [
		`- [${locale === 'cs' ? 'Domů' : 'Home'}](${address(locale, '/')}): ${pick<string>(locale, 'globals.home.hero.headline').replace(/\n/g, ' ')}`,
		`- [${navLabel(locale, '/resume')}](${address(locale, '/resume')}): ${pick<string>(locale, 'globals.resume.bio')}`,
		`- [${navLabel(locale, '/contact')}](${address(locale, '/contact')}): ${pick<string>(locale, 'globals.contact.intro')}`,
		`- [${navLabel(locale, '/blog')}](${address(locale, '/blog')}): ${pick<string>(locale, 'globals.blog.lead')}`,
		...pick<CopyPage[]>(locale, 'collections.pages')
			.filter(page => page.language === 'both' || page.language === locale)
			.map(page => `- [${name(page.title)}](${address(locale, `/${page.slug}`)}): ${page.lede}`)
	]
	const links = (locale: Locale, folder: string, rows: { slug: string; title: string; lede?: string }[]) =>
		rows.map(row => `- [${name(row.title)}](${address(locale, `/${folder}/${row.slug}`)})${row.lede ? `: ${row.lede}` : ''}`)
	const posts = (locale: Locale) => Object.entries(pick<Record<string, CopyPost>>(locale, 'collections.posts')).map(([slug, { title }]) => ({ slug, title }))

	const head = [
		'# Jan Komínek · Fullstack Engineer',
		'',
		`> ${EXTRA.en.personDescription}`,
		'',
		String(hero.valueProp),
		'',
		'## Key pages',
		'',
		...keyPages('en'),
		'',
		'## Case studies',
		'',
		...links('en', 'projects', projects),
		'',
		'## Blog',
		'',
		...links('en', 'blog', posts('en')),
		'',
		'## Česky',
		'',
		...keyPages('cs'),
		...links('cs', 'projects', pick<CopyProject[]>('cs', 'collections.projects')),
		...links('cs', 'blog', posts('cs')),
		'',
		'## Profiles',
		'',
		'- [LinkedIn](https://www.linkedin.com/in/jan-kominek)',
		'- [GitHub](https://github.com/H7KZ)',
		'',
		'## Stack',
		'',
		...skills.map(line => `- ${line}`),
		'',
		'## Availability',
		'',
		String(contact.intro),
		''
	]

	const details = projects.flatMap(project => [
		`### ${name(project.title)}`,
		'',
		`${project.kicker} · ${project.role} · ${project.timeline} · ${project.sector}`,
		'',
		...project.challenge.flatMap(paragraph => [paragraph.replaceAll('](/', `](${siteUrl}/`), '']),
		...project.contributions.map(item => `- ${item.title}: ${item.body}`),
		'',
		`Stack: ${project.stack.join(', ')}`,
		''
	])
	const timeline = Object.values(experience)
		.flat()
		.flatMap(entry => [
			`### ${entry.role} · ${entry.organization}`,
			'',
			`${entry.dates}${entry.duration ? ` · ${entry.duration}` : ''}`,
			'',
			...(entry.description ? [String(entry.description), ''] : []),
			...((entry.highlights as string[] | undefined) ?? []).map(text => `- ${text}`),
			''
		])

	return {
		short: head.join('\n'),
		full: [...head, '## Case study details', '', ...details, '## Experience', '', ...timeline].join('\n')
	}
}

// --------------------------------------------------------------------------------------- collections

function idOf(doc: { id: number | string } | undefined): number | null {
	return doc ? Number(doc.id) : null
}

async function importServices(): Promise<void> {
	const stored = await payload.find({ collection: 'services', limit: 100, depth: 0, draft: false, trash: true })
	const rows = pick<Json[]>('en', 'collections.services')
	for (const [index, { title }] of rows.entries()) {
		const id = idOf(stored.docs.find(doc => doc.title === title))
		await writeDocument('services', String(title), id, locale => {
			const row = pick<Json[]>(locale, 'collections.services')[index]!
			return {
				order: row.order,
				label: row.label,
				number: String(row.order).padStart(2, '0'),
				title: row.title,
				description: row.description,
				chips: row.chips,
				topic: row.topic,
				price: row.price ?? null,
				ctaLabel: row.ctaLabel,
				_status: 'published'
			}
		})
	}
}

async function importTestimonials(): Promise<void> {
	const stored = await payload.find({ collection: 'testimonials', limit: 100, depth: 0, draft: false, trash: true })
	const rows = pick<Json[]>('en', 'collections.testimonials')
	for (const [index, row] of rows.entries()) {
		const project = row.project ? await findProject(String(row.project)) : null
		const id = idOf(stored.docs.find(doc => doc.name === row.name))
		const build = (locale: Locale) => {
			const localized = pick<Json[]>(locale, 'collections.testimonials')[index]!
			return {
				order: localized.order,
				name: localized.name,
				initials: localized.initials,
				role: localized.role,
				quote: localized.quote,
				linkedinUrl: pick<string>(locale, 'globals.home.testimonials.allRecommendationsUrl'),
				quoteLanguage: 'en',
				project: project?.id ?? null,
				_status: 'published'
			}
		}
		await writeDocument('testimonials', String(row.name), id, build, { show: true })
	}
}

async function importExperience(): Promise<void> {
	const groups = pick<Record<string, Json[]>>('en', 'collections.experience')
	const stored = await payload.find({ collection: 'experience', limit: 200, depth: 0, draft: false, trash: true })
	let order = 0
	for (const [kind, entries] of Object.entries(groups)) {
		for (const [index, { role, organization }] of entries.entries()) {
			order += 1
			const position = order
			// The role of an own product holds its name, and the line under it may change.
			const id = idOf(stored.docs.find(doc => doc.kind === kind && doc.role === role && (kind === 'ownProduct' || doc.organization === organization)))
			await writeDocument('experience', `${kind}/${String(role)}, ${String(organization)}`, id, locale => {
				const entry = pick<Record<string, Json[]>>(locale, 'collections.experience')[kind]![index]!
				return {
					kind,
					order: position,
					current: entry.current === true,
					dates: entry.dates,
					duration: entry.duration ?? null,
					role: entry.role,
					organization: entry.organization,
					href: entry.href ?? null,
					description: entry.description ?? null,
					highlights: ((entry.highlights as string[] | undefined) ?? []).map(text => ({ text })),
					chips: ((entry.chips as string[] | undefined) ?? []).map(label => ({ label, accent: false })),
					_status: 'published'
				}
			})
		}
	}
}

interface CopyPost {
	title: string
	project?: string
}

interface CopyProject {
	slug: string
	redirectFrom?: string[]
	order: number
	card: Json & { show: boolean }
	kicker: string
	title: string
	lede: string
	/** For search results and shared links, where the title alone says too little and the intro is too long. */
	metaTitle: string
	metaDescription: string
	role: string
	timeline: string
	sector: string
	impact: Json[]
	challenge: string[]
	contributions: (Json & { image?: string; imageCs?: string })[]
	stack: string[]
	architecture?: Json
	accent?: string
	links?: { label: string; href: string }[]
	learned?: string
	video?: string
	hero: { path: string; image?: string; imageCs?: string; placeholder?: { label: string; spec: string } }
	gallery: { path: string; image?: string; imageCs?: string; caption?: string; crop?: 'default' | 'strip'; placeholder?: { label: string; spec: string } }[]
}

/**
 * Domains of client sites. Set `live` once the site answers there and seed again: only then the case study names the domain, says Live and links to it.
 * Until then anybody could register the name, so nothing on the page may show it.
 */
const CLIENT_DOMAINS: Record<string, { domain: string; live: boolean }> = { kmk_family: { domain: 'kmkbusiness.cz', live: false } }

const CLIENT_COPY: Record<Locale, { status: string; sentence: string; visit: string }> = {
	en: { status: 'Live', sentence: 'The site is live at', visit: 'Visit' },
	cs: { status: 'V provozu', sentence: 'Web běží na', visit: 'Otevřít' }
}

function withClientDomain(project: CopyProject, locale: Locale): Json {
	const client = CLIENT_DOMAINS[project.slug]
	if (!client?.live) return projectData(project, locale)
	const { domain } = client
	const { status, sentence, visit } = CLIENT_COPY[locale]
	const data = projectData(
		{
			...project,
			hero: { ...project.hero, path: domain },
			impact: project.impact.map((row, index) => (index === project.impact.length - 1 ? { ...row, value: status, sub: domain } : row)),
			links: [{ label: `${visit} ${domain}`, href: `https://${domain}` }]
		},
		locale
	)
	const markdown = [...project.challenge, `${sentence} [${domain}](https://${domain}).`].join('\n\n')
	return { ...data, content: convertMarkdownToLexical({ editorConfig, markdown }) }
}

const NEW_PROJECT_DATES: Record<string, string> = {
	kmk_family: '2026-12-23T00:00:00.000Z',
	intedat: '2024-09-01T00:00:00.000Z',
	ohlidame: '2026-08-26T00:00:00.000Z',
	insis_mcp: '2026-12-14T00:00:00.000Z',
	proofstone: '2026-11-01T00:00:00.000Z'
}

async function findProject(slug: string): Promise<{ id: number; slug: string } | null> {
	const found = await payload.find({ collection: 'projects', where: { slug: { equals: slug } }, limit: 1, depth: 0, trash: true })
	return found.docs[0] ? { id: Number(found.docs[0].id), slug: found.docs[0].slug } : null
}

function projectData(project: CopyProject, locale: Locale): Json {
	// Localized upload fields fall back to English, so the Czech screenshot is only ever written in Czech.
	const local = (row: { imageCs?: string }) => (locale === 'cs' ? { imageLocal: image(row.imageCs) } : {})
	const card = project.card.show
		? {
				size: project.card.size,
				badge: project.card.badge ?? null,
				year: project.card.year,
				meta: project.card.meta,
				description: project.card.description,
				chips: project.card.chips,
				cta: 'readCaseStudy'
			}
		: {}
	const architecture = project.architecture
		? {
				nodes: (project.architecture.nodes as Json[]).map(node => ({
					key: node.key,
					name: node.name,
					tech: node.tech,
					external: node.external === true
				})),
				edges: (project.architecture.edges as Json[]).map(edge => ({
					from: edge.from,
					to: edge.to,
					kind: edge.kind,
					bidirectional: edge.bidirectional === true,
					label: edge.label ?? null,
					labelShort: edge.labelShort ?? null
				})),
				legend: project.architecture.legend,
				observability: project.architecture.observability,
				caption: project.architecture.caption,
				textAlternative: project.architecture.textAlternative
			}
		: undefined
	return {
		slug: project.slug,
		order: project.order,
		layout: 'caseStudy',
		title: project.title,
		kicker: project.kicker,
		lede: project.lede,
		role: project.role,
		timeline: project.timeline,
		sector: project.sector,
		thumbnail: image(project.hero.image),
		...(locale === 'cs' ? { thumbnailLocal: image(project.hero.imageCs) } : {}),
		accent: project.accent ?? null,
		links: (project.links ?? []).map(link => ({ label: link.label, href: link.href })),
		learned: project.learned ?? null,
		video: image(project.video),
		videoLabel: project.video ? ALT[project.video]?.[locale] : null,
		meta: { title: project.metaTitle, description: project.metaDescription, image: shareImage(project.slug, locale) },
		heroPath: project.hero.path,
		heroPlaceholderLabel: project.hero.placeholder?.label ?? null,
		heroPlaceholderSpec: project.hero.placeholder?.spec ?? null,
		impact: project.impact.map(row => ({
			label: row.label,
			value: row.value,
			sub: row.sub ?? null,
			live: row.live ?? 'none',
			liveSource: row.liveSource ?? null,
			liveSub: row.liveSub ?? null
		})),
		content: paragraphs(project.challenge),
		contributions: project.contributions.map(row => ({ title: row.title, body: row.body, image: image(row.image), path: row.path ?? null, ...local(row) })),
		stack: project.stack,
		screens: project.gallery.map(row => ({
			image: image(row.image),
			...local(row),
			caption: row.caption ?? null,
			path: row.path,
			crop: row.crop ?? 'default',
			placeholderLabel: row.placeholder?.label ?? null,
			placeholderSpec: row.placeholder?.spec ?? null
		})),
		...(architecture ? { architecture } : {}),
		card,
		_status: 'published'
	}
}

async function importProjects(): Promise<void> {
	const projects = pick<CopyProject[]>('en', 'collections.projects')
	for (const [index, project] of projects.entries()) {
		const target = (await findProject(project.slug)) ?? (await firstExisting(project.redirectFrom?.slice(0, 1) ?? []))
		if (!target && isKept(`projects/${project.slug}`, await movedAway(`/projects/${project.slug}`))) continue
		const build = (locale: Locale) => withClientDomain(pick<CopyProject[]>(locale, 'collections.projects')[index]!, locale)
		const card = { ...(build('en').card as Json), show: project.card.show }
		await writeDocument('projects', project.slug, target?.id ?? null, build, {
			card,
			date: NEW_PROJECT_DATES[project.slug] ?? new Date().toISOString()
		})
	}
}

/** A redirect from its address means the owner gave a document another slug, so writing it here would bring a second one. */
async function movedAway(address: string): Promise<string | null> {
	const { docs } = await payload.find({ collection: 'redirects', where: { from: { equals: address } }, limit: 1, depth: 0 })
	return docs[0] ? `was moved to ${docs[0].to}` : null
}

async function firstExisting(paths: string[]): Promise<{ id: number; slug: string } | null> {
	for (const legacy of paths) {
		const found = await findProject(legacy.replace(/^\/projects\//, ''))
		if (found) return found
	}
	return null
}

async function importPostImageAlts(): Promise<void> {
	for (const [filename, alt] of Object.entries(TRAEFIK_IMAGE_ALT)) {
		const id = await findMedia(filename)
		if (id) await writeDocument('media', filename, id, locale => ({ alt: alt[locale] }))
	}
}

/** Product names stay as they are; a tag that is not listed is the same word in both languages. */
const CZECH_TAGS: Record<string, string> = { 'AI agents': 'AI agenti', Infrastructure: 'Infrastruktura' }

function postTags(tags: string[], locale: Locale): string[] {
	return locale === 'cs' ? tags.map(tag => CZECH_TAGS[tag] ?? tag) : tags
}

/** The day the text of the Traefik post was corrected, see TRAEFIK_UPDATE_MARK. */
const TRAEFIK_UPDATED_ON = '2026-12-28T00:00:00.000Z'

async function importPostCover(): Promise<void> {
	const cover = image('post-traefik-diagram-hd')
	const found = await payload.find({ collection: 'posts', where: { slug: { like: 'traefik' } }, limit: 1, depth: 0, draft: false })
	const post = found.docs[0]
	if (!post || !cover) return
	const related = await relatedProject(post.slug)
	const tags = (post.tags ?? []).filter((tag: string) => tag !== 'EN')
	await writeDocument('posts', post.slug, Number(post.id), locale => ({
		thumbnail: cover,
		tags: postTags(tags, locale),
		...(lexicalText(post.content).includes(TRAEFIK_UPDATE_MARK) ? { updatedOn: TRAEFIK_UPDATED_ON } : {}),
		relatedProject: related,
		...postMeta(post.slug, locale),
		_status: 'published'
	}))
}

async function relatedProject(slug: string): Promise<number | null> {
	const project = pick<Record<string, CopyPost>>('en', 'collections.posts')[slug]?.project
	return project ? ((await findProject(project))?.id ?? null) : null
}

function postMeta(slug: string, locale: Locale): Json {
	const share = shareImage(slug, locale)
	return share ? { meta: { image: share } } : {}
}

interface Translation {
	title: string
	description: string
	/** Czech text per English text node. */
	text: Record<string, string>
	/** Czech comment per English comment line inside code. */
	code: Record<string, string>
}

/** The Czech Traefik post is the English one with its text nodes swapped, so both share the same code, images and structure. */
async function importTraefikCzech(): Promise<void> {
	const slug = 'traefik_with_cloudflare_inside_docker_simplified'
	const found = await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, limit: 1, depth: 0, draft: false, locale: 'en' })
	const post = found.docs[0]
	if (!post) return
	const translation = JSON.parse(await fs.readFile(path.join(COPY_DIR, 'posts', `${slug}.cs.json`), 'utf8')) as Translation
	const missing: string[] = []
	const walk = (node: unknown): unknown => {
		if (Array.isArray(node)) return node.map(walk)
		if (!isObject(node)) return node
		if (node.type === 'text' && typeof node.text === 'string') {
			const czech = translation.text[node.text]
			if (czech === undefined) missing.push(node.text)
			return { ...node, text: czech ?? node.text }
		}
		if (node.type === 'block' && isObject(node.fields) && typeof node.fields.code === 'string') {
			const code = node.fields.code
				.split('\n')
				.map(row => translation.code[row] ?? row)
				.join('\n')
			return { ...node, fields: { ...node.fields, code } }
		}
		return Array.isArray(node.children) ? { ...node, children: node.children.map(walk) } : node
	}
	const content = isObject(post.content) ? { ...post.content, root: walk((post.content as Json).root) } : null
	if (missing.length > 0) throw new Error(`Traefik post: no Czech text for ${missing.map(value => JSON.stringify(value.slice(0, 60))).join(', ')}`)
	const stored = await payload.findByID({ collection: 'posts', id: post.id, locale: 'cs', depth: 0, draft: false, fallbackLocale: false as never })
	const data = { title: translation.title, description: translation.description, content }
	if (
		(await isDocumentKept('posts', Number(post.id), `posts/${String(post.slug)}`)) ||
		!report(`posts/${slug} text [cs]`, differences(stored, data)) ||
		DRY_RUN
	)
		return
	await payload.update({ collection: 'posts', id: post.id, locale: 'cs', data: { ...data, _status: 'published' } as never, depth: 0 })
}

/** Em dashes in the Traefik post, replaced by the punctuation an editor would pick. Exact fragments, so a second run finds nothing to change. */
const TRAEFIK_FIXES: [string | RegExp, string][] = [
	["wildcard TLS \u2014 even behind Cloudflare's proxy \u2014 with zero", "wildcard TLS, even behind Cloudflare's proxy, with zero"],
	[' \u2014 a single cert covering every subdomain \u2014 requires', ', a single cert covering every subdomain, requires'],
	["doesn't care \u2014 it reads", "doesn't care: it reads"],
	[/^Step (\d) \u2014 /, 'Step $1: '],
	[/^Token (\d) \u2014 /, 'Token $1: '],
	['zone ID \u2014 required to know', 'zone ID, required to know'],
	[' \u2014 Docker Compose interpolates', '. Docker Compose interpolates'],
	['gets a route \u2014 usually not what you want', 'gets a route, which is usually not what you want'],
	[' \u2014 5 failed validations', ': 5 failed validations'],
	[
		"security improvement \u2014 Traefik reads events but can't control containers",
		"security improvement, since Traefik reads events but can't control containers"
	],
	[' is just a unique identifier \u2014 it needs', ' is just a unique identifier: it needs'],
	[" \u2014 you'll see the challenge", ": you'll see the challenge"],
	['as the prefix \u2014 ', 'as the prefix: '],
	['within seconds \u2014 cert included', 'within seconds, cert included'],
	['# Read-only \u2014 Traefik only needs', '# Read-only. Traefik only needs'],
	["# Persisted cert storage \u2014 don't delete between restarts", "# Persisted cert storage. Don't delete between restarts"],
	['# Dashboard \u2014 routed to its own subdomain', '# Dashboard, routed to its own subdomain'],
	['wildcard TLS \u2014 all inside Docker Compose', 'wildcard TLS, all inside Docker Compose']
]

/** Figma's window label for the Traefik post's code blocks, matched by the first line of the code. Blocks the design does not show keep the language as their label. */
const TRAEFIK_FILENAMES: [string, string][] = [
	['CF_API_EMAIL=', '~/traefik/.env'],
	['docker network create public', 'terminal'],
	['networks:\n    public:', '~/traefik/docker-compose.yml']
]

const TRAEFIK_UPDATE_MARK = 'Updated December 2026'

/** Corrections to the Traefik post's prose, run in Docker against traefik:v3.8. The paragraph or list item that starts with the first string becomes the markdown. */
const TRAEFIK_BLOCKS: [string, string][] = [
	[
		'Running multiple services on a single VPS used to mean',
		`*${TRAEFIK_UPDATE_MARK}: tested with Traefik v3.8 on Docker 29, where the v3.3 image from the first version of this guide no longer works. The setup now requests a real wildcard certificate, needs no Global API Key and has a fixed HTTP redirect.*\n\nRunning multiple services on a single VPS used to mean wrestling with NGINX configs, manual certificate renewals, and cron jobs holding it all together. Traefik changes that: it reads Docker labels, discovers services automatically, and handles Let's Encrypt certificates without manual intervention. Pair it with Cloudflare's DNS challenge and every container you deploy gets wildcard TLS, even behind Cloudflare's proxy, with zero additional config per service.`
	],
	[
		"Works behind Cloudflare's proxy.",
		"**Works behind Cloudflare's proxy.** When Cloudflare proxies your traffic (orange cloud), an HTTP validation request has to get through its redirects and firewall rules first. DNS challenge doesn't care: it reads your DNS, not your server."
	],
	[
		'Go to Profile → API Tokens',
		'In the Cloudflare dashboard, open your profile icon and go to **Settings → User settings → API credentials → API tokens → Create token**. Choose **Start from scratch** and a zone policy. The screenshots below show the older form, so labels can differ slightly.'
	],
	[
		'You also need the Global API Key',
		"You do not need the **Global API Key**. Traefik's Cloudflare provider takes either your account email with the global key, or scoped tokens. The global key can change everything in your account, so leave it out."
	],
	[
		'Then escape every $',
		'It prints `admin:` followed by the hash. Put only the hash into `.env` and keep the single quotes: Docker Compose reads a single-quoted value literally, so the `$` signs survive.'
	],
	[
		':ro on the Docker socket',
		'- `*.yourdomain.com` covers one level. `api.yourdomain.com` is fine, `www.api.yourdomain.com` is not.\n- `:ro` protects the socket file, not the Docker API behind it. Whoever takes over Traefik can still control Docker. For a stricter setup, put a [socket proxy](https://github.com/Tecnativa/docker-socket-proxy) in between that only allows reads.'
	],
	[
		'Cloudflare proxy and real client IPs.',
		"**Certificate lifetimes are shrinking.** Let's Encrypt moves its default from 90 to 64 days in February 2027 and to 45 days in 2028 ([schedule](https://letsencrypt.org/2025/12/02/from-90-to-45)). Traefik renews on its own, so there is nothing to do as long as the tokens stay valid.\n\n**Cloudflare proxy and real client IPs.** When Cloudflare proxies your traffic, Traefik's access logs will show Cloudflare's IP ranges, not real visitor IPs. Configure Traefik to trust Cloudflare's IP ranges and read the `CF-Connecting-IP` header if you need accurate client IPs for logging or rate limiting."
	]
]

/** The same corrections in the post's code blocks. */
const TRAEFIK_CODE: [string, string][] = [
	['CF_API_EMAIL=you@example.com\n', ''],
	['CF_API_KEY=your-global-api-key\n', ''],
	['DASHBOARD_PASSWORD=$$2y$$...bcrypt-hash...', "DASHBOARD_PASSWORD='$2y$...bcrypt-hash...'"],
	['echo $(htpasswd -nB admin)', 'htpasswd -nB admin'],
	['image: traefik:v3.3', 'image: traefik:v3.8'],
	[
		'# Read-only. Traefik only needs to watch container events, not manage them',
		'# :ro protects the socket file, not the Docker API behind it. See the notes below'
	],
	['            - CF_API_EMAIL=${CF_API_EMAIL}\n', ''],
	['            - CF_API_KEY=${CF_API_KEY}\n', ''],
	['redirections.entrypoint.to=https', 'redirections.entrypoint.to=websecure'],
	['--entryPoints.web.http', '--entrypoints.web.http'],
	[
		'            # Allows routing to backends using self-signed certs internally\n            - --serverstransport.insecureskipverify=true\n',
		'            # One wildcard certificate for every router on websecure\n            - --entrypoints.websecure.http.tls.certresolver=certresolver\n            - --entrypoints.websecure.http.tls.domains[0].main=yourdomain.com\n            - --entrypoints.websecure.http.tls.domains[0].sans=*.yourdomain.com\n'
	],
	[' || Host(`www.dashboard.yourdomain.com`)', ''],
	['            - traefik.http.routers.mydashboard.tls.certresolver=certresolver\n', ''],
	[
		'            # www → apex redirect\n            - traefik.http.routers.traefik.middlewares=traefik-redirect\n            - traefik.http.middlewares.traefik-redirect.redirectregex.regex=^https://www\\.(.*)\n            - traefik.http.middlewares.traefik-redirect.redirectregex.replacement=https://$${1}\n\n',
		''
	],
	[' || Host(`www.service.yourdomain.com`)', ''],
	[
		'    - traefik.http.routers.yourservice.entrypoints=websecure\n    - traefik.http.routers.yourservice.tls.certresolver=certresolver\n',
		'    - traefik.http.routers.yourservice.entrypoints=websecure'
	],
	[
		'\n    # www → apex redirect\n    - traefik.http.routers.yourservice.middlewares=yourservice-redirect\n    - traefik.http.middlewares.yourservice-redirect.redirectregex.regex=^https://www\\.(.*)\n    - traefik.http.middlewares.yourservice-redirect.redirectregex.replacement=https://$${1}',
		''
	]
]

interface TraefikRound {
	/** Its presence in the stored post means that this round is in. */
	mark: string
	blocks: [string, string][]
	codes: [string, string][]
}

/** One after the other, because a post that has the first round still needs the second. Compose names the container itself, so `docker logs traefik` finds none. */
const TRAEFIK_ROUNDS: TraefikRound[] = [
	{ mark: TRAEFIK_UPDATE_MARK, blocks: TRAEFIK_BLOCKS, codes: TRAEFIK_CODE },
	{
		mark: 'docker compose logs -f traefik',
		blocks: [
			[
				'A few things worth noting:',
				'Save it next to `.env` and start Traefik from that folder with `docker compose up -d`.\n\nA few things worth noting:'
			],
			[
				'The first certificate takes several minutes.',
				"**The first certificate takes several minutes.** DNS propagation plus Let's Encrypt's polling window both take time. Your browser will show a TLS warning until the cert is issued. Watch Traefik's logs with `docker compose logs -f traefik` in the same folder: you'll see the challenge being created, verified, and the cert being stored."
			]
		],
		codes: [
			[
				'networks:\n    - public\n\nlabels:\n    - traefik.enable=true\n\n    # Subdomain for this service\n    - traefik.http.routers.yourservice.rule=Host(`service.yourdomain.com`)\n\n    # The port your container listens on internally\n    - traefik.http.services.yourservice.loadbalancer.server.port=3333\n\n    - traefik.http.routers.yourservice.entrypoints=websecure',
				'services:\n    yourservice:\n        image: your-image\n\n        networks:\n            - public\n\n        labels:\n            - traefik.enable=true\n\n            # Subdomain for this service\n            - traefik.http.routers.yourservice.rule=Host(`service.yourdomain.com`)\n\n            # The port your container listens on internally\n            - traefik.http.services.yourservice.loadbalancer.server.port=3333\n\n            - traefik.http.routers.yourservice.entrypoints=websecure\n\n# The network from step 2\nnetworks:\n    public:\n        external: true'
			]
		]
	}
]

function correctTraefik(content: unknown, { mark, blocks, codes }: TraefikRound): unknown {
	if (lexicalText(content).includes(mark)) return content
	const pending = new Set([...blocks, ...codes].map(([from]) => from))
	const walk = (node: unknown): unknown[] => {
		if (!isObject(node)) return [node]
		const fields = node.fields
		if (node.type === 'block' && isObject(fields) && typeof fields.code === 'string') {
			let code = fields.code
			for (const [from, to] of codes) {
				if (!code.includes(from)) continue
				code = code.split(from).join(to)
				pending.delete(from)
			}
			return [{ ...node, fields: { ...fields, code } }]
		}
		if (node.type === 'paragraph' || node.type === 'listitem') {
			const block = blocks.find(([from]) => lexicalText({ root: node }).startsWith(from))
			if (!block) return [node]
			pending.delete(block[0])
			const next = convertMarkdownToLexical({ editorConfig, markdown: block[1] }).root.children as unknown as Json[]
			return node.type === 'listitem' ? (next[0]!.children as Json[]) : next
		}
		return Array.isArray(node.children) ? [{ ...node, children: node.children.flatMap(walk) }] : [node]
	}
	const next = isObject(content) ? { ...content, root: walk(content.root)[0] } : content
	if (pending.size > 0) throw new Error(`Traefik post: no match for ${[...pending].map(from => JSON.stringify(from.slice(0, 60))).join(', ')}`)
	return next
}

function setFilenames(node: unknown): void {
	if (Array.isArray(node)) return node.forEach(setFilenames)
	if (!isObject(node)) return
	const fields = node.fields
	if (node.type === 'block' && isObject(fields) && fields.blockType === 'Code' && typeof fields.code === 'string') {
		const code = fields.code
		const match = TRAEFIK_FILENAMES.find(([start]) => code.startsWith(start))
		if (match) fields.filename = match[1]
	}
	Object.values(node).forEach(setFilenames)
}

function fixDashes(value: string): string {
	let out = value.replace(/◆\s*/g, '')
	for (const [from, to] of TRAEFIK_FIXES) out = typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to)
	return out
}

function cleanTree(node: unknown): unknown {
	if (Array.isArray(node)) return node.map(cleanTree)
	if (typeof node === 'string') return fixDashes(node)
	if (!isObject(node)) return node
	return Object.fromEntries(
		Object.entries(node).map(([key, value]) => [key, ['id', 'type', 'format', 'tag', 'blockType'].includes(key) ? value : cleanTree(value)])
	)
}

async function importPostText(): Promise<void> {
	const found = await payload.find({ collection: 'posts', where: { slug: { like: 'traefik' } }, limit: 1, depth: 0, draft: false, locale: 'en' })
	const post = found.docs[0]
	if (!post) return
	const cleaned = cleanTree(post.content)
	setFilenames(cleaned)
	const content = TRAEFIK_ROUNDS.reduce(correctTraefik, cleaned)
	const description = fixDashes(post.description ?? '')
	if (JSON.stringify([content, description]).includes('\u2014'))
		throw new Error(
			'Em dashes are left in the Traefik post, add them to TRAEFIK_FIXES: ' +
				JSON.stringify([content, description])
					.match(/.{0,40}\u2014.{0,40}/g)
					?.join(' / ')
		)
	const diff = [
		...(JSON.stringify(content) === JSON.stringify(post.content) ? [] : ['content (em dashes, code file names, corrections)']),
		...(description === (post.description ?? '') ? [] : ['description (em dash)'])
	]
	if ((await isDocumentKept('posts', Number(post.id), `posts/${String(post.slug)}`)) || !report(`posts/${post.slug} text [en]`, diff) || DRY_RUN) return
	await payload.update({ collection: 'posts', id: post.id, locale: 'en', data: { content: content as never, description, _status: 'published' }, depth: 0 })
}

/** The HTML of a text is rendered when it is saved, so a change to the renderer only reaches the stored texts from here. */
async function renderTexts(): Promise<void> {
	const rows = await renderStoredHtml(await createLocalReq({}, payload), { dryRun: DRY_RUN })
	for (const row of rows) report(`html ${row}`, ['contentHtml'])
}

/** Posts written for V7. The body is `docs/redesign/content/posts/<slug>.<locale>.md`. */
const V7_POSTS: {
	slug: string
	date: string
	tags: string[]
	thumbnail: string
	title: Record<Locale, string>
	description: Record<Locale, string>
}[] = [
	{
		slug: 'ohlidame_61_days_with_ai_agents',
		date: '2026-11-01T00:00:00.000Z',
		tags: ['AI agents', 'SaaS', 'Infrastructure'],
		thumbnail: 'ohlidame-hero-dark-hd',
		title: {
			en: '61 days to production: building a compliance SaaS with AI agents',
			cs: '61 dní do produkce: SaaS na kontrolu e-shopů postavený s AI agenty'
		},
		description: {
			en: 'How I took Ohlídáme from first commit to production alone with AI agents: the problem, the guardrails, the infrastructure and what went wrong.',
			cs: 'Jak jsem Ohlídáme dovedl od prvního commitu do produkce sám s AI agenty: problém, mantinely, infrastruktura a co se nepovedlo.'
		}
	}
]

async function importV7Posts(): Promise<void> {
	for (const post of V7_POSTS) {
		const found = await payload.find({ collection: 'posts', where: { slug: { equals: post.slug } }, limit: 1, depth: 0, draft: false, trash: true })
		if (!found.docs[0] && isKept(`posts/${post.slug}`, await movedAway(`/blog/${post.slug}`))) continue
		const bodies = {
			en: await fs.readFile(path.join(COPY_DIR, 'posts', `${post.slug}.en.md`), 'utf8'),
			cs: czechSpaces(await fs.readFile(path.join(COPY_DIR, 'posts', `${post.slug}.cs.md`), 'utf8'))
		}
		const related = await relatedProject(post.slug)
		await writeDocument('posts', post.slug, found.docs[0] ? Number(found.docs[0].id) : null, locale => ({
			slug: post.slug,
			date: post.date,
			tags: postTags(post.tags, locale),
			thumbnail: image(post.thumbnail),
			relatedProject: related,
			...postMeta(post.slug, locale),
			title: locale === 'cs' ? czechSpaces(post.title.cs) : post.title.en,
			description: locale === 'cs' ? czechSpaces(post.description.cs) : post.description.en,
			content: convertMarkdownToLexical({ editorConfig, markdown: bodies[locale].trim() }),
			_status: 'published'
		}))
	}
}

interface CopyPage {
	slug: string
	language: 'both' | Locale
	label: string
	title: string
	lede?: string
	ctaLabel?: string
	ctaHref?: string
	showNow?: boolean
	showServices?: boolean
	content?: string[]
	projectsHeading?: string
	projects?: string[]
	faqHeading?: string
	faq?: { question: string; answer: string }[]
	metaDescription?: string
	/** Title for search results, where the heading says too little. */
	metaTitle?: string
}

async function importPages(): Promise<void> {
	for (const [index, page] of pick<CopyPage[]>('en', 'collections.pages').entries()) {
		const found = await payload.find({ collection: 'pages', where: { slug: { equals: page.slug } }, limit: 1, depth: 0, draft: false, trash: true })
		if (!found.docs[0] && isKept(`pages/${page.slug}`, await movedAway(`/${page.slug}`))) continue
		// Shared fields come from the language the page exists in.
		const shared = page.language === 'cs' ? pick<CopyPage[]>('cs', 'collections.pages')[index]! : page
		const projects = await Promise.all((shared.projects ?? []).map(async slug => (await findProject(slug))?.id ?? null))
		await writeDocument('pages', page.slug, found.docs[0] ? Number(found.docs[0].id) : null, locale => {
			const copy = pick<CopyPage[]>(locale, 'collections.pages')[index]!
			return {
				slug: copy.slug,
				language: copy.language,
				label: copy.label,
				title: copy.title,
				lede: copy.lede ?? null,
				ctaLabel: copy.ctaLabel ?? null,
				ctaHref: shared.ctaHref ?? null,
				showNow: shared.showNow === true,
				showServices: shared.showServices === true,
				...(copy.content ? { content: paragraphs(copy.content) } : {}),
				projectsHeading: copy.projectsHeading ?? null,
				projects: projects.filter(id => id !== null),
				faqHeading: copy.faqHeading ?? null,
				...(copy.faq || locale === 'en' ? { faq: copy.faq ?? shared.faq ?? [] } : {}),
				meta: {
					title: copy.metaTitle ?? copy.title.replace(/\.$/, ''),
					description: copy.metaDescription ?? null,
					image: shareImage('site', locale)
				},
				_status: 'published'
			}
		})
	}
}

/**
 * Corrections to the privacy policy: what is really kept in the browser, and that Cal.com is only linked. The paragraph or list item that starts
 * with `from` becomes the markdown. Once the first `to` is stored, nothing is left to do.
 */
async function importPrivacyFixes(): Promise<void> {
	for (const locale of LOCALES) {
		const fixes = pick<{ from: string; to: string }[]>(locale, 'globals.privacy.corrections')
		const stored = await payload.findGlobal({ slug: 'privacy', locale, depth: 0 })
		// Which spaces do not break is a matter of typography, not of wording.
		const flat = (value: string) => value.replace(/\s+/g, ' ')
		const plain = (markdown: string) => flat(lexicalText(convertMarkdownToLexical({ editorConfig, markdown })))
		const text = flat(lexicalText(stored.content))
		if (fixes.every(fix => text.includes(plain(fix.to)))) {
			report(`privacy text [${locale}]`, [])
			continue
		}
		const pending = new Set(fixes.map(fix => fix.from))
		const walk = (node: unknown): unknown[] => {
			if (!isObject(node)) return [node]
			if (node.type === 'paragraph' || node.type === 'listitem') {
				const fix = fixes.find(entry => flat(lexicalText({ root: { ...node, type: 'inline' } })).startsWith(flat(entry.from)))
				if (!fix) return [node]
				pending.delete(fix.from)
				const next = convertMarkdownToLexical({ editorConfig, markdown: fix.to }).root.children as unknown as Json[]
				return node.type === 'listitem' ? [{ ...node, children: next[0]!.children }] : next
			}
			return Array.isArray(node.children) ? [{ ...node, children: node.children.flatMap(walk) }] : [node]
		}
		if (await isGlobalKept('privacy')) continue
		const content = { ...(stored.content as unknown as Json), root: walk((stored.content as unknown as Json).root)[0] }
		if (pending.size > 0) throw new Error(`Privacy policy [${locale}]: no match for ${[...pending].join(' / ')}`)
		if (
			!report(
				`privacy text [${locale}]`,
				fixes.map(fix => fix.to.slice(0, 90))
			) ||
			DRY_RUN
		)
			continue
		await payload.updateGlobal({ slug: 'privacy', locale, data: { content: content as never, _status: 'published' }, depth: 0 })
	}
}

async function importRedirects(): Promise<void> {
	const projects = pick<CopyProject[]>('en', 'collections.projects')
	const rows = projects.flatMap(project =>
		(project.redirectFrom ?? []).flatMap(from => [
			{ from, to: `/projects/${project.slug}` },
			{ from: `/cs${from}`, to: `/cs/projects/${project.slug}` }
		])
	)
	for (const row of rows) {
		const existing = await payload.find({ collection: 'redirects', where: { from: { equals: row.from } }, limit: 1, depth: 0 })
		const stored = existing.docs[0]
		if (stored && stored.to !== row.to && isKept(`redirect ${row.from}`, `leads to ${stored.to}`)) continue
		if (!report(`redirect ${row.from}`, stored ? differences(stored, { ...row, permanent: true }) : ['(new redirect)'])) continue
		if (DRY_RUN) continue
		if (stored) await payload.update({ collection: 'redirects', id: stored.id, data: { ...row, permanent: true } })
		else await payload.create({ collection: 'redirects', data: { ...row, permanent: true } })
	}
}

// ---------------------------------------------------------------------------------------------- main

log(`${DRY_RUN ? 'dry run, nothing is written; SEED_V7_WRITE=1 writes' : 'writing'} · copy ${COPY_DIR} · assets ${ASSETS_DIR}`)

for (const writeBothLanguages of [importGlobals, importServices, importExperience, importProjects, importTestimonials, importPages]) await writeBothLanguages()
if (conflicts.length > 0) {
	log('stopped, nothing was written. The CMS stores these fields once for both languages, so copy.en.json and copy.cs.json need the same value:')
	for (const conflict of conflicts) console.log(`    ${conflict}`)
	process.exit(1)
}
checking = false

await importMedia()
await importGlobals()
await importServices()
await importExperience()
await importProjects()
await importTestimonials()
await importPages()
await importPrivacyFixes()
await importPostImageAlts()
await importPostText()
await importTraefikCzech()
await importPostCover()
await importV7Posts()
await renderTexts()
await importRedirects()
log(`done · ${changed} ${DRY_RUN ? 'would change' : 'changed'} · ${unchanged} unchanged · ${leftAlone.size} left alone`)
process.exit(0)
