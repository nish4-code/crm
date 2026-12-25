<?php

namespace App\Enums;

enum DebtStatus: string
{
    case Pending = 'pending';
    case PartiallyPaid = 'partially_paid';
    case UnderReview = 'under_review';
    case Paid = 'paid';
    case Cancelled = 'cancelled';
}
