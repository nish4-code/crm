<?php

namespace App\Http\Requests\Web;

use Illuminate\Foundation\Http\FormRequest;

class StoreDeudaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'cliente_id' => ['required', 'integer'],
            'concepto' => ['required', 'string', 'max:180'],
            'monto_soles' => ['required', 'string', 'regex:/^\d{1,9}(?:,\d{3})*(?:\.\d{1,2})?$/'],
            'vencimiento' => ['required', 'date'],
        ];
    }
}
