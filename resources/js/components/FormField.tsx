import { AlertCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { validateSchema, type ValidationRule } from '@/lib/validation';

interface FieldErrorProps {
    message?: string | null;
    className?: string;
}

export function FieldError({ message, className }: FieldErrorProps) {
    if (!message) return null;

    return (
        <p role="alert" className={cn('mt-1 flex items-center gap-1.5 text-xs font-medium text-red-600', className)}>
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{message}</span>
        </p>
    );
}

interface FormFieldProps {
    label?: string;
    htmlFor?: string;
    error?: string | null;
    hint?: string;
    required?: boolean;
    children: ReactNode;
    className?: string;
}

export function FormField({
    label,
    htmlFor,
    error,
    hint,
    required,
    children,
    className,
}: FormFieldProps) {
    return (
        <div className={cn('space-y-1.5', className)}>
            {label && (
                <Label htmlFor={htmlFor} className={cn(error && 'text-red-600')}>
                    {label}
                    {required && <span className="ml-0.5 text-red-500">*</span>}
                </Label>
            )}
            {children}
            {error ? (
                <FieldError message={error} />
            ) : hint ? (
                <p className="text-[11px] text-zinc-500">{hint}</p>
            ) : null}
        </div>
    );
}

export function errorRing(error?: string | null): string {
    return error ? 'border-red-500 focus-visible:ring-red-500/20' : '';
}

export function useClientValidation<T extends Record<string, unknown>>(
    schema: Partial<Record<keyof T, ValidationRule[]>>
) {
    const [clientErrors, setClientErrors] = useState<Partial<Record<keyof T, string>>>({});

    const validate = (data: T): boolean => {
        const next = validateSchema(data, schema);
        setClientErrors(next);
        return Object.keys(next).length === 0;
    };

    const validateField = (field: keyof T, value: unknown) => {
        const rules = schema[field];
        if (!rules) return;
        let found: string | undefined;
        for (const rule of rules) {
            const err = rule(value);
            if (err) {
                found = err;
                break;
            }
        }
        setClientErrors((prev) => {
            if (prev[field] === found) return prev;
            const copy = { ...prev };
            if (found) {
                copy[field] = found;
            } else {
                delete copy[field];
            }
            return copy;
        });
    };

    const clear = () => setClientErrors({});

    const getError = (
        field: keyof T,
        serverErrors?: Partial<Record<keyof T, string>>
    ): string | undefined => clientErrors[field] ?? serverErrors?.[field];

    return {
        clientErrors,
        validate,
        validateField,
        clear,
        getError,
    };
}
