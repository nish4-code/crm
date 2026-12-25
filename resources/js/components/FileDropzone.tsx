import { FileSpreadsheet, UploadCloud, X } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
    id: string;
    file: File | null;
    onChange: (file: File | null) => void;
    accept?: string;
    helperText?: string;
}

export function FileDropzone({
    id,
    file,
    onChange,
    accept = '.xlsx,.xls,.csv',
    helperText = 'Formatos soportados: .xlsx, .xls o .csv',
}: FileDropzoneProps) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [dragging, setDragging] = useState(false);

    const handleDrop = (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        setDragging(false);
        const dropped = event.dataTransfer.files?.[0] ?? null;
        if (dropped) {
            onChange(dropped);
        }
    };

    const formatSize = (bytes: number) => {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    };

    return (
        <div>
            <input
                ref={inputRef}
                id={id}
                type="file"
                accept={accept}
                className="hidden"
                onChange={(e) => onChange(e.target.files?.[0] ?? null)}
            />

            {file ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/80 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-800">
                            <FileSpreadsheet className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-zinc-900">{file.name}</p>
                            <p className="text-[11px] text-zinc-500 tabular-nums">{formatSize(file.size)}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            onChange(null);
                            if (inputRef.current) inputRef.current.value = '';
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
                        aria-label="Quitar archivo"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ) : (
                <div
                    role="button"
                    tabIndex={0}
                    onClick={() => inputRef.current?.click()}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            inputRef.current?.click();
                        }
                    }}
                    onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    className={cn(
                        'flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center transition-colors cursor-pointer',
                        dragging
                            ? 'border-zinc-900 bg-zinc-100/80'
                            : 'border-zinc-300 bg-zinc-50/50 hover:border-zinc-400 hover:bg-zinc-50'
                    )}
                >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-xs">
                        <UploadCloud className="h-4 w-4" />
                    </div>
                    <div className="space-y-0.5">
                        <p className="text-xs font-medium text-zinc-900">
                            Arrastra tu archivo aquí o haz clic para seleccionar
                        </p>
                        <p className="text-[11px] text-zinc-500">{helperText}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
