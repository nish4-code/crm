<?php

namespace App\Enums;

enum DeudaEstado: string
{
    case Pendiente = 'pendiente';
    case EnVerificacion = 'en_verificacion';
    case Pagada = 'pagada';
    case Anulada = 'anulada';
}
