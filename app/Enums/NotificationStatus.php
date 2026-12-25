<?php

namespace App\Enums;

enum NotificationStatus: string
{
    case Received = 'received';
    case Processed = 'processed';
    case ParseError = 'parse_error';
    case Failed = 'failed';
    case Ignored = 'ignored';
}
