<?php

namespace App\Enums;

enum HistorialAccion: string
{
    case AutoAsignar = 'auto_asignar';
    case MarcarEnVerificacion = 'marcar_en_verificacion';
    case AsignarManual = 'asignar_manual';
    case AplicarParcial = 'aplicar_parcial';
    case AplicarMultiple = 'aplicar_multiple';
    case Ignorar = 'ignorar';
    case Deshacer = 'deshacer';
}
