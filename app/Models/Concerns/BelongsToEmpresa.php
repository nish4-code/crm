<?php

namespace App\Models\Concerns;

use App\Models\Empresa;
use App\Support\EmpresaContext;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait BelongsToEmpresa
{
    protected static function bootBelongsToEmpresa(): void
    {
        static::addGlobalScope('empresa', function (Builder $builder): void {
            $empresaId = EmpresaContext::get();

            if ($empresaId !== null) {
                $builder->where($builder->getModel()->getTable().'.empresa_id', $empresaId);
            }
        });

        static::creating(function (Model $model): void {
            if ($model->getAttribute('empresa_id') === null) {
                $empresaId = EmpresaContext::get();

                if ($empresaId !== null) {
                    $model->setAttribute('empresa_id', $empresaId);
                }
            }
        });
    }

    public function empresa(): BelongsTo
    {
        return $this->belongsTo(Empresa::class, 'empresa_id');
    }
}
