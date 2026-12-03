/**
 * Fixed visual tokens for the plugin-owned 2ESDS UI shell.
 * Separate from note Palette/Background tokens; independent of host theme.
 */
export const UI_ROOT_CLASS = "esds-ui";

export const UI_TOKENS = {
	color: {
		background: "#000000", surface1: "#09090D", surface2: "#121218", surface3: "#1B1B23",
		text: "#F5F5F7", textSecondary: "#A7A7B0", textMuted: "#8A8A94",
		outline: "#303039", outlineStrong: "#555563", outlineAccessible: "#7A7A86",
		focus: "#F5F5F7", accentCyan: "#36D9F2", accentBlue: "#438DFF",
		accentViolet: "#8657FF", accentMagenta: "#D94BD8", accentPink: "#F05AAE",
		success: "#5FE1A4", warning: "#FFD166", danger: "#FF6B7A", info: "#68C8F0",
	},
	spacing: {
		0: "0", 1: "0.25rem", 2: "0.5rem", 3: "0.75rem", 4: "1rem",
		5: "1.25rem", 6: "1.5rem", 8: "2rem", 10: "2.5rem", 12: "3rem",
	},
	radius: {
		small: "0.75rem", medium: "1rem", large: "1.375rem", card: "1.5rem", pill: "999px",
	},
	typography: {
		fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
		screenTitle: "1.5rem", cardTitle: "1rem", body: "0.9375rem", metadata: "0.8125rem",
		weightRegular: 400, weightMedium: 500, weightSemibold: 600,
	},
	control: { minimumTarget: "48px", focusWidth: "2px", focusOffset: "2px" },
	responsive: { compactMax: "479px", mediumMax: "899px", cardMinWidth: "15rem" },
	motion: { fast: "120ms", normal: "180ms", slow: "260ms" },
} as const;

export const UI_CSS_VARIABLES: Readonly<Record<string, string>> = {
	"--esds-ui-bg": UI_TOKENS.color.background,
	"--esds-ui-surface-1": UI_TOKENS.color.surface1,
	"--esds-ui-surface-2": UI_TOKENS.color.surface2,
	"--esds-ui-surface-3": UI_TOKENS.color.surface3,
	"--esds-ui-text": UI_TOKENS.color.text,
	"--esds-ui-text-secondary": UI_TOKENS.color.textSecondary,
	"--esds-ui-text-muted": UI_TOKENS.color.textMuted,
	"--esds-ui-outline": UI_TOKENS.color.outline,
	"--esds-ui-outline-strong": UI_TOKENS.color.outlineStrong,
	"--esds-ui-outline-accessible": UI_TOKENS.color.outlineAccessible,
	"--esds-ui-focus": UI_TOKENS.color.focus,
	"--esds-ui-focus-width": UI_TOKENS.control.focusWidth,
	"--esds-ui-focus-offset": UI_TOKENS.control.focusOffset,
	"--esds-ui-accent-cyan": UI_TOKENS.color.accentCyan,
	"--esds-ui-accent-blue": UI_TOKENS.color.accentBlue,
	"--esds-ui-accent-violet": UI_TOKENS.color.accentViolet,
	"--esds-ui-accent-magenta": UI_TOKENS.color.accentMagenta,
	"--esds-ui-accent-pink": UI_TOKENS.color.accentPink,
	"--esds-ui-success": UI_TOKENS.color.success,
	"--esds-ui-warning": UI_TOKENS.color.warning,
	"--esds-ui-danger": UI_TOKENS.color.danger,
	"--esds-ui-info": UI_TOKENS.color.info,
	"--esds-ui-space-1": UI_TOKENS.spacing[1],
	"--esds-ui-space-2": UI_TOKENS.spacing[2],
	"--esds-ui-space-3": UI_TOKENS.spacing[3],
	"--esds-ui-space-4": UI_TOKENS.spacing[4],
	"--esds-ui-space-5": UI_TOKENS.spacing[5],
	"--esds-ui-space-6": UI_TOKENS.spacing[6],
	"--esds-ui-space-8": UI_TOKENS.spacing[8],
	"--esds-ui-radius-small": UI_TOKENS.radius.small,
	"--esds-ui-radius-medium": UI_TOKENS.radius.medium,
	"--esds-ui-radius-large": UI_TOKENS.radius.large,
	"--esds-ui-radius-card": UI_TOKENS.radius.card,
	"--esds-ui-font-family": UI_TOKENS.typography.fontFamily,
	"--esds-ui-font-size-title": UI_TOKENS.typography.screenTitle,
	"--esds-ui-font-size-body": UI_TOKENS.typography.body,
	"--esds-ui-font-size-metadata": UI_TOKENS.typography.metadata,
	"--esds-ui-target-min": UI_TOKENS.control.minimumTarget,
	"--esds-ui-card-min-width": UI_TOKENS.responsive.cardMinWidth,
	"--esds-ui-motion-fast": UI_TOKENS.motion.fast,
	"--esds-ui-motion-normal": UI_TOKENS.motion.normal,
};
