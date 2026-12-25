<?php

namespace App\Support;

final class RolePermissions
{
    public static function forRole(?string $role): array
    {
        return match ($role) {
            'superadmin' => [
                'superadmin',
                'reconcile',
                'portfolio.edit',
                'portfolio.cancel',
                'clients.edit',
                'reports.view',
                'cash.operate',
                'settings.view',
                'team.manage',
            ],
            'admin' => [
                'reconcile',
                'portfolio.edit',
                'portfolio.cancel',
                'clients.edit',
                'reports.view',
                'cash.operate',
                'settings.view',
                'team.manage',
            ],
            'supervisor' => [
                'reconcile',
                'portfolio.edit',
                'portfolio.cancel',
                'clients.edit',
                'reports.view',
                'cash.operate',
            ],
            'operator' => [
                'reconcile',
                'portfolio.edit',
                'clients.edit',
                'cash.operate',
            ],
            'collector' => [
                'portfolio.edit',
                'cash.operate',
            ],
            'accountant' => [
                'reports.view',
            ],
            default => ['reconcile', 'portfolio.edit', 'clients.edit'],
        };
    }

    public static function can(?string $role, string $permission): bool
    {
        return in_array($permission, self::forRole($role), true);
    }
}
