<?php

namespace App\Auth;

use Illuminate\Auth\EloquentUserProvider;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Support\Str;

final class UuidEloquentUserProvider extends EloquentUserProvider
{
    public function retrieveById($identifier): ?Authenticatable
    {
        if (! is_string($identifier) || ! Str::isUuid($identifier)) {
            return null;
        }

        return parent::retrieveById($identifier);
    }

    public function retrieveByToken($identifier, #[\SensitiveParameter] $token): ?Authenticatable
    {
        if (! is_string($identifier) || ! Str::isUuid($identifier)) {
            return null;
        }

        return parent::retrieveByToken($identifier, $token);
    }
}
