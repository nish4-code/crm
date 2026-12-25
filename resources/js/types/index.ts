export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: string;
    permissions?: string[];
    table_density?: 'comfortable' | 'compact';
    company_id: string;
    company_name: string | null;
    panel_theme?: string;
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
    type: 'clients' | 'debts';
    created?: number;
    updated?: number;
    aliases_created?: number;
    clients_created?: number;
    total_amount_cents?: number;
    errors: string[];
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
        undo_payment_id: string | null;
        generated_token: string | null;
        generated_device_name: string | null;
        import_summary: ImportSummary | null;
    };
    [key: string]: unknown;
}
