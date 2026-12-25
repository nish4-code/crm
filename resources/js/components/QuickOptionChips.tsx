import { Check, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

const STORAGE_EVENT = 'kobra:quick-options-updated';

function readCustomOptions(storageKey: string): string[] {
    if (typeof window === 'undefined') return [];
    try {
        const raw = window.localStorage.getItem(storageKey);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            : [];
    } catch {
        return [];
    }
}

function writeCustomOptions(storageKey: string, items: string[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(storageKey, JSON.stringify(items));
        window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: { storageKey } }));
    } catch {
        return;
    }
}

export function useCustomOptions(storageKey: string, defaults: readonly string[]) {
    const [customOptions, setCustomOptions] = useState<string[]>(() => readCustomOptions(storageKey));

    useEffect(() => {
        setCustomOptions(readCustomOptions(storageKey));

        const handleUpdate = (event: Event) => {
            const detail = (event as CustomEvent<{ storageKey?: string }>).detail;
            if (!detail?.storageKey || detail.storageKey === storageKey) {
                setCustomOptions(readCustomOptions(storageKey));
            }
        };

        window.addEventListener(STORAGE_EVENT, handleUpdate);
        return () => window.removeEventListener(STORAGE_EVENT, handleUpdate);
    }, [storageKey]);

    const addOption = (rawValue: string): string | null => {
        const cleaned = rawValue.trim();
        if (!cleaned) return null;
        const exists = [...defaults, ...customOptions].some(
            (item) => item.toLowerCase() === cleaned.toLowerCase()
        );
        if (!exists) {
            const next = [...customOptions, cleaned];
            setCustomOptions(next);
            writeCustomOptions(storageKey, next);
        }
        return cleaned;
    };

    const removeOption = (target: string) => {
        const next = customOptions.filter((item) => item !== target);
        setCustomOptions(next);
        writeCustomOptions(storageKey, next);
    };

    return {
        defaults,
        customOptions,
        allOptions: [...defaults, ...customOptions],
        addOption,
        removeOption,
    };
}

interface QuickOptionChipsProps {
    storageKey: string;
    defaults: readonly string[];
    value: string;
    onSelect: (nextValue: string) => void;
    tone?: 'emerald' | 'red' | 'accent';
    addLabel?: string;
    placeholder?: string;
    allowToggleOff?: boolean;
}

export function QuickOptionChips({
    storageKey,
    defaults,
    value,
    onSelect,
    tone = 'accent',
    addLabel = 'Otro',
    placeholder = 'Escribe una opción...',
    allowToggleOff = true,
}: QuickOptionChipsProps) {
    const { customOptions, addOption, removeOption } = useCustomOptions(storageKey, defaults);
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState('');

    const handleToggle = (option: string) => {
        if (allowToggleOff && value.trim() === option) {
            onSelect('');
            return;
        }
        onSelect(option);
    };

    const handleConfirmAdd = () => {
        const added = addOption(draft);
        if (added) {
            onSelect(added);
        }
        setDraft('');
        setAdding(false);
    };

    const activeClass =
        tone === 'emerald'
            ? 'border-emerald-300 bg-emerald-50 font-medium text-emerald-800'
            : tone === 'red'
              ? 'border-red-300 bg-red-50 font-medium text-red-700'
              : 'border-[var(--kobra-accent)] bg-[var(--kobra-accent)] font-medium text-[var(--kobra-accent-fg)]';

    const idleHoverClass =
        tone === 'emerald'
            ? 'hover:border-emerald-200 hover:bg-emerald-50/50'
            : tone === 'red'
              ? 'hover:border-red-200 hover:bg-red-50/50'
              : 'hover:bg-zinc-50';

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {defaults.map((option) => {
                const selected = value.trim() === option;
                return (
                    <button
                        key={option}
                        type="button"
                        onClick={() => handleToggle(option)}
                        className={cn(
                            'rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer',
                            selected
                                ? activeClass
                                : cn('border-zinc-200 bg-white text-zinc-600', idleHoverClass)
                        )}
                    >
                        {option}
                    </button>
                );
            })}

            {customOptions.map((option) => {
                const selected = value.trim() === option;
                return (
                    <span
                        key={option}
                        className={cn(
                            'inline-flex items-center rounded-full border text-[11px] transition-colors',
                            selected
                                ? activeClass
                                : cn('border-zinc-200 bg-white text-zinc-600', idleHoverClass)
                        )}
                    >
                        <button
                            type="button"
                            onClick={() => handleToggle(option)}
                            className="py-1 pl-2.5 pr-1 cursor-pointer"
                        >
                            {option}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                removeOption(option);
                                if (value.trim() === option) {
                                    onSelect('');
                                }
                            }}
                            className="mr-1 inline-flex h-4 w-4 items-center justify-center rounded-full opacity-60 hover:bg-black/10 hover:opacity-100 cursor-pointer"
                            title="Quitar opción"
                            aria-label={`Quitar ${option}`}
                        >
                            <X className="h-2.5 w-2.5" />
                        </button>
                    </span>
                );
            })}

            {adding ? (
                <div className="inline-flex items-center gap-1 rounded-full border border-zinc-300 bg-white py-0.5 pl-2.5 pr-1 shadow-xs">
                    <input
                        type="text"
                        autoFocus
                        maxLength={80}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleConfirmAdd();
                            } else if (e.key === 'Escape') {
                                setDraft('');
                                setAdding(false);
                            }
                        }}
                        placeholder={placeholder}
                        className="w-36 bg-transparent text-[11px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
                    />
                    <button
                        type="button"
                        onClick={handleConfirmAdd}
                        disabled={!draft.trim()}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--kobra-accent)] text-[var(--kobra-accent-fg)] disabled:opacity-40 cursor-pointer"
                        title="Guardar opción"
                        aria-label="Guardar opción"
                    >
                        <Check className="h-3 w-3" />
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setDraft('');
                            setAdding(false);
                        }}
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                        title="Cancelar"
                        aria-label="Cancelar"
                    >
                        <X className="h-3 w-3" />
                    </button>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 bg-zinc-50/70 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                >
                    <Plus className="h-3 w-3" />
                    {addLabel}
                </button>
            )}
        </div>
    );
}
