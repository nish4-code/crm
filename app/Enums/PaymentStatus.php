<?php

namespace App\Enums;

enum PaymentStatus: string
{
    case AutoReconciled = 'auto_reconciled';
    case Assigned = 'assigned';
    case InReview = 'in_review';
    case Ignored = 'ignored';
}
