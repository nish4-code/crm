<?php

namespace App\Enums;

enum HistorialAccion: string
{
    case AutoAsignar = 'auto_asignar';
    case MarcarEnVerificacion = 'marcar_en_verificacion';
    case AsignarManual = 'asignar_manual';
    case Ignorar = 'ignorar';
    case Deshacer = 'deshacer';
}
