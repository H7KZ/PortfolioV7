/** Class and custom property that recolor everything inside for one case study. */
export function projectAccent(color: string | null | undefined): { class?: string; style?: Record<string, string> } {
	return color && /^#[0-9a-f]{6}$/i.test(color) ? { class: 'project-accent', style: { '--project-accent': color } } : {}
}
