<?php

namespace App\Enums;

enum HistoryAction: string
{
    case AutoReconciled = 'auto_reconciled';
    case ManuallyAssigned = 'manually_assigned';
    case PartialApplied = 'partial_applied';
    case MultipleApplied = 'multiple_applied';
    case MarkedUnderReview = 'marked_under_review';
    case Ignored = 'ignored';
    case Reverted = 'reverted';
    case TieResolved = 'tie_resolved';
}
