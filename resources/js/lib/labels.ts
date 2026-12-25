export const auditEventLabels: Record<string, string> = {
    'debt.manual_payment': 'Pago manual registrado',
    'debt.cancelled': 'Deuda anulada',
    'debt.split': 'Deuda dividida en cuotas',
    'debt.adjustment_discount': 'Descuento aplicado',
    'debt.adjustment_waiver': 'Condonación aplicada',
    'debt.adjustment_late_fee': 'Mora agregada',
    'voucher.approved': 'Comprobante aprobado',
    'voucher.rejected': 'Comprobante rechazado',
    'promise.created': 'Promesa de pago registrada',
    'alert.sent': 'Alerta de pago enviada',
    'device.offline': 'Dispositivo sin señal',
    'payment.auto_reconciled': 'Pago conciliado automáticamente',
    'payment.in_review': 'Pago enviado a revisión',
    'payment.manual': 'Pago manual en caja',
    'payment.reconciled': 'Pago conciliado',
    'debt.paid': 'Deuda pagada',
    'debt.overdue': 'Deuda vencida',
    'subscription.suspended': 'Suscripción suspendida',
    'webhook.test': 'Prueba de conexión',
};

export function formatEventLabel(event: string | null | undefined): string {
    if (!event) return '-';
    return auditEventLabels[event] ?? event;
}

export const channelDisplayLabels: Record<string, string> = {
    email: 'Correo',
    telegram: 'Telegram',
    whatsapp: 'WhatsApp',
    sms: 'SMS',
    call: 'Llamada',
    visit: 'Visita',
    other: 'Otro',
};

export function formatChannelLabel(channel: string | null | undefined): string {
    if (!channel) return '-';
    return channelDisplayLabels[channel.toLowerCase()] ?? channel;
}

export const cashCategoryLabels: Record<string, string> = {
    operating_expense: 'Gasto operativo',
    supplier: 'Pago a proveedor',
    refund: 'Devolución a cliente',
    bank_withdrawal: 'Depósito o retiro a banco',
    other: 'Otro',
};

export const roleDetails: Record<string, { label: string; scope: string }> = {
    superadmin: { label: 'Superadministrador', scope: 'Acceso global a todas las empresas' },
    admin: { label: 'Administrador', scope: 'Control total de la empresa y configuración' },
    supervisor: { label: 'Supervisor', scope: 'Supervisión de equipo, reportes y conciliación' },
    operator: { label: 'Operador', scope: 'Cobros en caja, conciliación y clientes' },
    collector: { label: 'Cobrador', scope: 'Seguimiento de cartera, promesas y avisos' },
    accountant: { label: 'Contador', scope: 'Reportes financieros, cierres y exportaciones' },
};

export function formatRoleLabel(role: string | null | undefined): string {
    if (!role) return '-';
    return roleDetails[role]?.label ?? role;
}

export const reviewReasonInfo: Record<string, { badge: string; explanation: string }> = {
    unknown_alias: {
        badge: 'Cliente no reconocido',
        explanation: 'Este nombre de pagador aún no está vinculado a ningún cliente. Asigna el pago para vincularlo.',
    },
    ambiguous_tie: {
        badge: 'Varias cuotas iguales',
        explanation: 'Este cliente tiene más de una cuota abierta por el mismo monto. Elige cuál deseas cancelar.',
    },
    amount_mismatch: {
        badge: 'Monto distinto',
        explanation: 'El monto recibido no coincide con el saldo exacto de ninguna cuota pendiente de este cliente.',
    },
    possible_duplicate: {
        badge: 'Posible repetido',
        explanation: 'Llegó otro pago con el mismo pagador y monto en los últimos 15 minutos. Verifica si es real o duplicado.',
    },
    incomplete_data: {
        badge: 'Datos incompletos',
        explanation: 'La notificación llegó recortada o sin monto legible. Revisa el comprobante antes de asignarlo.',
    },
    own_transfer: {
        badge: 'Transferencia propia',
        explanation: 'Coincide con el nombre de tu propia cuenta receptora.',
    },
    no_pending_debt: {
        badge: 'Sin cuotas pendientes',
        explanation: 'El cliente fue reconocido, pero no tiene cuotas pendientes por cobrar.',
    },
};
