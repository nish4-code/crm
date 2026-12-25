<?php

namespace App\Enums;

enum MotivoRevision: string
{
    case DatosIncompletos = 'datos_incompletos';
    case TransferenciaPropia = 'transferencia_propia';
    case PosibleDuplicado = 'posible_duplicado';
    case SinAlias = 'sin_alias';
    case Empate = 'empate';
    case MontoDistinto = 'monto_distinto';
}
