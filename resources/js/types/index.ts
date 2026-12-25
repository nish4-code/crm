export interface AuthUser {
    id: string;
    name: string;
    email: string;
    rol: string;
    densidad_tabla?: 'comoda' | 'compacta';
    empresa_id: string;
    empresa_nombre: string | null;
}

export interface PaginatedData<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export interface ImportSummary {
    tipo: 'clientes' | 'deudas';
    creados?: number;
    actualizados?: number;
    aliases_creados?: number;
    creadas?: number;
    clientes_creados?: number;
    monto_total_cents?: number;
    errores: string[];
}

export interface SharedProps {
    auth: {
        user: AuthUser | null;
    };
    nav: {
        pending_review_count: number;
    };
    flash: {
        success: string | null;
        error: string | null;
        undo_pago_id: string | null;
        generated_token: string | null;
        generated_device_name: string | null;
        import_summary: ImportSummary | null;
    };
    [key: string]: unknown;
}
