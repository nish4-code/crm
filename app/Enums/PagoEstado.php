<?php

namespace App\Enums;

enum PagoEstado: string
{
    case EnRevision = 'en_revision';
    case AutoConciliado = 'auto_conciliado';
    case Asignado = 'asignado';
    case Ignorado = 'ignorado';
}
