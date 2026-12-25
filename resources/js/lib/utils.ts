import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export function formatSoles(cents: number | null | undefined): string {
    if (cents === null || cents === undefined) {
        return 'S/ 0.00';
    }

    const negative = cents < 0;
    const absolute = Math.abs(Math.trunc(cents));
    const integerPart = Math.floor(absolute / 100);
    const decimalPart = String(absolute % 100).padStart(2, '0');
    const formattedInteger = integerPart.toLocaleString('en-US');

    return `${negative ? '-S/ ' : 'S/ '}${formattedInteger}.${decimalPart}`;
}

const LIMA_TZ = 'America/Lima';

export function todayLimaIso(addDays = 0): string {
    const target = new Date(Date.now() + addDays * 86400000);
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: LIMA_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(target);
}

export function formatFechaHoraLima(isoString: string | null | undefined): string {
    if (!isoString) {
        return 'Sin fecha';
    }

    const date = new Date(isoString);
    const dateIso = new Intl.DateTimeFormat('en-CA', {
        timeZone: LIMA_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
    const sameDay = dateIso === todayLimaIso();

    const time = date.toLocaleTimeString('es-PE', {
        timeZone: LIMA_TZ,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });

    if (sameDay) {
        return `${time} · Hoy`;
    }

    const day = date.toLocaleDateString('es-PE', {
        timeZone: LIMA_TZ,
        day: '2-digit',
        month: 'short',
    });

    return `${time} · ${day}`;
}

export function formatFechaCorta(dateString: string): string {
    const [year, month, day] = dateString.split('-').map(Number);
    if (!year || !month || !day) {
        return dateString;
    }

    const date = new Date(year, month - 1, day);
    return date.toLocaleDateString('es-PE', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

const providerLabels: Record<string, string> = {
    yape: 'Yape',
    plin: 'Plin',
    bcp: 'BCP',
    bbva: 'BBVA',
    interbank: 'Interbank',
    scotiabank: 'Scotiabank',
    other: 'Otro',
    otro: 'Otro',
};

export function formatProveedorLabel(provider: string | null | undefined): string {
    if (!provider) {
        return 'Otro';
    }

    return providerLabels[provider.toLowerCase()] ?? provider;
}
