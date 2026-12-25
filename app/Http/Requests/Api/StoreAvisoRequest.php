<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class StoreAvisoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'app_origen' => ['required', 'string', 'max:120'],
            'titulo' => ['required', 'string', 'max:500'],
            'cuerpo' => ['required', 'string', 'max:2000'],
            'timestamp_dispositivo' => ['nullable', 'string', 'max:60'],
        ];
    }
}
