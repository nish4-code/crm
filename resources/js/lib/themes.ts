export type PanelThemeKey = 'cobalt' | 'indigo' | 'teal' | 'emerald' | 'amber' | 'rose' | 'slate';

export interface PanelThemeOption {
    key: PanelThemeKey;
    label: string;
    description: string;
    sidebarHex: string;
    accentHex: string;
    softHex: string;
}

export const PANEL_THEMES: PanelThemeOption[] = [
    {
        key: 'cobalt',
        label: 'Azul cobalto',
        description: 'Profesional y moderno, ideal para finanzas',
        sidebarHex: '#0f172a',
        accentHex: '#2563eb',
        softHex: '#eff6ff',
    },
    {
        key: 'indigo',
        label: 'Índigo',
        description: 'Elegante y tecnológico',
        sidebarHex: '#1e1b4b',
        accentHex: '#4f46e5',
        softHex: '#eef2ff',
    },
    {
        key: 'teal',
        label: 'Petróleo',
        description: 'Fresco, sobrio y equilibrado',
        sidebarHex: '#042f2e',
        accentHex: '#0d9488',
        softHex: '#f0fdfa',
    },
    {
        key: 'emerald',
        label: 'Esmeralda',
        description: 'Enfocado en cobros y liquidez',
        sidebarHex: '#052e23',
        accentHex: '#059669',
        softHex: '#ecfdf5',
    },
    {
        key: 'amber',
        label: 'Ámbar',
        description: 'Cálido y con alta energía',
        sidebarHex: '#271a12',
        accentHex: '#d97706',
        softHex: '#fffbeb',
    },
    {
        key: 'rose',
        label: 'Carmesí',
        description: 'Distintivo y vibrante',
        sidebarHex: '#2c0f18',
        accentHex: '#e11d48',
        softHex: '#fff1f2',
    },
    {
        key: 'slate',
        label: 'Grafito',
        description: 'Neutro monocromático clásico',
        sidebarHex: '#09090b',
        accentHex: '#18181b',
        softHex: '#f4f4f5',
    },
];

export function applyDocumentTheme(themeKey: string | undefined): void {
    if (typeof document === 'undefined') return;
    const valid = PANEL_THEMES.some((t) => t.key === themeKey) ? (themeKey as PanelThemeKey) : 'cobalt';
    document.documentElement.setAttribute('data-theme', valid);
}
