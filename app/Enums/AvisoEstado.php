<?php

namespace App\Enums;

enum AvisoEstado: string
{
    case Recibido = 'recibido';
    case Procesado = 'procesado';
    case ErrorParseo = 'error_parseo';
    case ErrorSistema = 'error_sistema';
}
