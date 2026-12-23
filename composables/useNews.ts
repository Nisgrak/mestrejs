// Change this when there is something new to tell: everyone sees the notice once more.
export const NEWS_VERSION = '2026-12'
const NEWS_KEY = 'mestrejs:news'

/** The "what's new" notice: opens by itself once per version, and from the help menu at any time. */
export function useNews() {
	const newsOpen = useState('news-open', () => false)

	function offerNews() {
		// Not inside scores embedded in other sites.
		if (window.self !== window.top) return
		try {
			if (localStorage.getItem(NEWS_KEY) === NEWS_VERSION) return
			// Without storage it would come back on every visit, so it is only offered when it can be remembered.
			localStorage.setItem(NEWS_KEY, NEWS_VERSION)
		} catch {
			return
		}
		newsOpen.value = true
	}

	return { newsOpen, offerNews, openNews: () => { newsOpen.value = true } }
}
