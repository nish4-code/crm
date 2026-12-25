<?php

namespace App\Support;

final class RolePermissions
{
    public static function forRole(?string $rol): array
    {
        return match ($rol) {
            'superadmin' => [
                'superadmin',
                'conciliar',
                'cartera.editar',
                'cartera.anular',
                'clientes.editar',
                'reportes.ver',
                'caja.operar',
                'config.ver',
                'equipo.gestionar',
            ],
            'admin' => [
                'conciliar',
                'cartera.editar',
                'cartera.anular',
                'clientes.editar',
                'reportes.ver',
                'caja.operar',
                'config.ver',
                'equipo.gestionar',
            ],
            'supervisor' => [
                'conciliar',
                'cartera.editar',
                'cartera.anular',
                'clientes.editar',
                'reportes.ver',
                'caja.operar',
            ],
            'operador' => [
                'conciliar',
                'cartera.editar',
                'clientes.editar',
                'caja.operar',
            ],
            'cobrador' => [
                'cartera.editar',
                'caja.operar',
            ],
            'contador' => [
                'reportes.ver',
            ],
            default => ['conciliar', 'cartera.editar', 'clientes.editar'],
        };
    }

    public static function can(?string $rol, string $permission): bool
    {
        return in_array($permission, self::forRole($rol), true);
    }
}
