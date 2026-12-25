export type ValidationRule = (value: unknown) => string | null;

export const v = {
    required:
        (message = 'Este campo es obligatorio.'): ValidationRule =>
        (value) => {
            if (value === null || value === undefined) return message;
            if (typeof value === 'string' && value.trim() === '') return message;
            if (Array.isArray(value) && value.length === 0) return message;
            return null;
        },

    email:
        (message = 'Ingresa un correo electrónico válido.'): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str) ? null : message;
        },

    minLength:
        (min: number, message?: string): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            return str.length >= min ? null : (message ?? `Debe tener al menos ${min} caracteres.`);
        },

    maxLength:
        (max: number, message?: string): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            return str.length <= max ? null : (message ?? `No debe superar ${max} caracteres.`);
        },

    money:
        (allowZero = false): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim().replace(',', '.');
            if (str === '') return null;
            if (!/^\d{1,9}(\.\d{1,2})?$/.test(str)) {
                return 'Ingresa un monto válido (ej. 85.50).';
            }
            const num = Number(str);
            if (!allowZero && num <= 0) {
                return 'El monto debe ser mayor a S/ 0.00.';
            }
            return null;
        },

    dniOrRuc:
        (): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            if (!/^\d{8}$|^\d{11}$/.test(str)) {
                return 'Ingresa un DNI (8 dígitos) o RUC (11 dígitos).';
            }
            return null;
        },

    phone:
        (): ValidationRule =>
        (value) => {
            const str = String(value ?? '').replace(/\s+/g, '');
            if (str === '') return null;
            if (!/^\+?\d{7,15}$/.test(str)) {
                return 'Ingresa un número de teléfono válido.';
            }
            return null;
        },

    url:
        (): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            try {
                const parsed = new URL(str);
                return parsed.protocol === 'http:' || parsed.protocol === 'https:'
                    ? null
                    : 'La URL debe iniciar con https:// o http://.';
            } catch {
                return 'Ingresa una URL válida.';
            }
        },

    integerRange:
        (min: number, max: number): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            if (!/^-?\d+$/.test(str)) return 'Ingresa un número entero.';
            const n = Number(str);
            if (n < min || n > max) {
                return `El valor debe estar entre ${min} y ${max}.`;
            }
            return null;
        },

    date:
        (): ValidationRule =>
        (value) => {
            const str = String(value ?? '').trim();
            if (str === '') return null;
            return /^\d{4}-\d{2}-\d{2}$/.test(str) ? null : 'Selecciona una fecha válida.';
        },
};

export function validateSchema<T extends Record<string, unknown>>(
    data: T,
    schema: Partial<Record<keyof T, ValidationRule[]>>
): Partial<Record<keyof T, string>> {
    const errors: Partial<Record<keyof T, string>> = {};

    for (const key of Object.keys(schema) as Array<keyof T>) {
        const rules = schema[key];
        if (!rules) continue;
        for (const rule of rules) {
            const err = rule(data[key]);
            if (err) {
                errors[key] = err;
                break;
            }
        }
    }

    return errors;
}
