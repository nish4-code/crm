<?php

namespace App\Enums;

enum ReviewReason: string
{
    case UnknownAlias = 'unknown_alias';
    case AmountMismatch = 'amount_mismatch';
    case AmbiguousTie = 'ambiguous_tie';
    case PossibleDuplicate = 'possible_duplicate';
    case IncompleteData = 'incomplete_data';
    case OwnTransfer = 'own_transfer';
    case NoPendingDebt = 'no_pending_debt';
}
