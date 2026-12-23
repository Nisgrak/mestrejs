/** Small or touch screens get the mobile editor. Same rule everywhere that needs to know. */
export function isMobileScreen() {
	return window.matchMedia('(max-width: 1023px)').matches || window.matchMedia('(hover: none) and (pointer: coarse)').matches
}
