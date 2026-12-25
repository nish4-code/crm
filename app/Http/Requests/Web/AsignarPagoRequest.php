<?php

namespace App\Http\Requests\Web;

use Illuminate\Foundation\Http\FormRequest;

class AsignarPagoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'deuda_id' => ['required', 'integer'],
            'guardar_alias' => ['sometimes', 'boolean'],
        ];
    }
}
