<?php

use App\Http\Controllers\Web\AccountDeviceController;
use App\Http\Controllers\Web\AlertSettingsController;
use App\Http\Controllers\Web\AuthController;
use App\Http\Controllers\Web\BrandPortalController;
use App\Http\Controllers\Web\CashRegisterController;
use App\Http\Controllers\Web\ClientController;
use App\Http\Controllers\Web\ClientPortalController;
use App\Http\Controllers\Web\CollectionController;
use App\Http\Controllers\Web\CollectionRuleController;
use App\Http\Controllers\Web\DashboardController;
use App\Http\Controllers\Web\DebtAdjustmentController;
use App\Http\Controllers\Web\DebtController;
use App\Http\Controllers\Web\IntegrationController;
use App\Http\Controllers\Web\NotificationFeedController;
use App\Http\Controllers\Web\PaymentPromiseController;
use App\Http\Controllers\Web\PortalVoucherController;
use App\Http\Controllers\Web\ProfileController;
use App\Http\Controllers\Web\ReceiptController;
use App\Http\Controllers\Web\ReconciliationController;
use App\Http\Controllers\Web\ReportController;
use App\Http\Controllers\Web\SearchController;
use App\Http\Controllers\Web\SubscriptionController;
use App\Http\Controllers\Web\SuperadminController;
use App\Http\Controllers\Web\SupportController;
use App\Http\Controllers\Web\SystemController;
use App\Http\Controllers\Web\TeamController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect()->route('dashboard'));
Route::get('/portal', [ClientPortalController::class, 'entry'])->name('portal.entry');
Route::post('/portal/lookup', [ClientPortalController::class, 'lookupByDocument'])->name('portal.lookup');
Route::get('/portal/{token}', [ClientPortalController::class, 'show'])->name('portal.show');
Route::post('/portal/{token}/authenticate', [ClientPortalController::class, 'authenticate'])->name('portal.authenticate');
Route::post('/portal/{token}/passcode', [ClientPortalController::class, 'savePasscode'])->name('portal.passcode');
Route::post('/portal/{token}/logout', [ClientPortalController::class, 'logout'])->name('portal.logout');
Route::post('/portal/{token}/voucher', [ClientPortalController::class, 'storeVoucher'])->name('portal.voucher');
Route::get('/portal/{token}/receipt/{debtId}', [ReceiptController::class, 'showPublic'])->name('portal.receipt');

Route::middleware('guest')->group(function (): void {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.store');
});

Route::middleware(['auth', 'company.context'])->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::get('/notifications/feed', [NotificationFeedController::class, 'feed'])->name('notifications.feed');
    Route::post('/notifications/read', [NotificationFeedController::class, 'markRead'])->name('notifications.read');

    Route::get('/profile', [ProfileController::class, 'index'])->name('profile.index');
    Route::put('/profile/details', [ProfileController::class, 'updateDetails'])->name('profile.details');
    Route::put('/profile/password', [ProfileController::class, 'updatePassword'])->name('profile.password');
    Route::delete('/profile/sessions', [ProfileController::class, 'closeOtherSessions'])->name('profile.sessions');

    Route::get('/search/clients', [SearchController::class, 'clients'])->name('search.clients');
    Route::get('/search/available-debts', [SearchController::class, 'availableDebts'])->name('search.debts');

    Route::get('/reconciliation', [ReconciliationController::class, 'index'])->name('reconciliation.index');
    Route::post('/reconciliation/{payment}/assign', [ReconciliationController::class, 'assign'])->name('reconciliation.assign');
    Route::post('/reconciliation/{payment}/apply-multiple', [ReconciliationController::class, 'applyMultiple'])->name('reconciliation.apply_multiple');
    Route::post('/reconciliation/{payment}/ignore', [ReconciliationController::class, 'ignore'])->name('reconciliation.ignore');
    Route::post('/reconciliation/{payment}/undo', [ReconciliationController::class, 'undo'])->name('reconciliation.undo');
    Route::post('/reconciliation/import-statement', [ReconciliationController::class, 'importStatement'])->name('reconciliation.import_statement');
    Route::get('/reconciliation/vouchers', [PortalVoucherController::class, 'index'])->name('reconciliation.vouchers');
    Route::post('/reconciliation/vouchers/{voucher}/approve', [PortalVoucherController::class, 'approve'])->name('reconciliation.vouchers.approve');
    Route::post('/reconciliation/vouchers/{voucher}/reject', [PortalVoucherController::class, 'reject'])->name('reconciliation.vouchers.reject');

    Route::get('/clients', [ClientController::class, 'index'])->name('clients.index');
    Route::post('/clients', [ClientController::class, 'store'])->name('clients.store');
    Route::get('/clients/template', [ClientController::class, 'downloadTemplate'])->name('clients.template');
    Route::post('/clients/import', [ClientController::class, 'import'])->name('clients.import');
    Route::get('/clients/{client}', [ClientController::class, 'show'])->name('clients.show');
    Route::put('/clients/{client}', [ClientController::class, 'update'])->name('clients.update');
    Route::patch('/clients/{client}/toggle', [ClientController::class, 'toggle'])->name('clients.toggle');
    Route::post('/clients/{client}/reset-portal-passcode', [ClientController::class, 'resetPortalPasscode'])->name('clients.reset_portal_passcode');
    Route::post('/clients/{client}/aliases', [ClientController::class, 'storeAlias'])->name('clients.aliases.store');
    Route::delete('/clients/{client}/aliases/{alias}', [ClientController::class, 'destroyAlias'])->name('clients.aliases.destroy');
    Route::post('/clients/{client}/activities', [SupportController::class, 'storeActivity'])->name('clients.activities.store');

    Route::get('/debts', [DebtController::class, 'index'])->name('debts.index');
    Route::post('/debts', [DebtController::class, 'store'])->name('debts.store');
    Route::post('/debts/bulk-actions', [DebtController::class, 'bulkActions'])->name('debts.bulk');
    Route::get('/debts/template', [DebtController::class, 'downloadTemplate'])->name('debts.template');
    Route::post('/debts/import', [DebtController::class, 'import'])->name('debts.import');
    Route::get('/debts/{debt}', [DebtController::class, 'show'])->name('debts.show');
    Route::put('/debts/{debt}', [DebtController::class, 'update'])->name('debts.update');
    Route::post('/debts/{debt}/manual-payment', [DebtController::class, 'manualPayment'])->name('debts.manual_payment');
    Route::patch('/debts/{debt}/cancel', [DebtController::class, 'cancel'])->name('debts.cancel');
    Route::post('/debts/{debt}/adjustments', [DebtAdjustmentController::class, 'store'])->name('debts.adjustments.store');
    Route::post('/debts/{debt}/split', [PaymentPromiseController::class, 'split'])->name('debts.split');
    Route::patch('/debts/{debt}/collector', [CollectionController::class, 'assignCollector'])->name('debts.collector');
    Route::get('/debts/{debt}/receipt', [ReceiptController::class, 'show'])->name('debts.receipt');

    Route::get('/cash-register', [CashRegisterController::class, 'index'])->name('cash_register.index');
    Route::post('/cash-register/open', [CashRegisterController::class, 'open'])->name('cash_register.open');
    Route::post('/cash-register/{shift}/close', [CashRegisterController::class, 'close'])->name('cash_register.close');
    Route::post('/cash-register/movements', [CashRegisterController::class, 'storeMovement'])->name('cash_register.movements.store');
    Route::delete('/cash-register/movements/{movement}', [CashRegisterController::class, 'destroyMovement'])->name('cash_register.movements.destroy');

    Route::get('/subscriptions', [SubscriptionController::class, 'index'])->name('subscriptions.index');
    Route::post('/subscriptions/plans', [SubscriptionController::class, 'storePlan'])->name('subscriptions.plans.store');
    Route::post('/subscriptions', [SubscriptionController::class, 'storeSubscription'])->name('subscriptions.store');
    Route::patch('/subscriptions/{subscription}/status', [SubscriptionController::class, 'updateStatus'])->name('subscriptions.status');
    Route::post('/subscriptions/{subscription}/generate-installment', [SubscriptionController::class, 'generateSingleInstallment'])->name('subscriptions.generate_single');
    Route::post('/subscriptions/generate-cycle', [SubscriptionController::class, 'generateCycle'])->name('subscriptions.generate_cycle');

    Route::get('/collections', [CollectionController::class, 'index'])->name('collections.index');
    Route::post('/collections/templates', [CollectionController::class, 'storeTemplate'])->name('collections.templates.store');
    Route::post('/collections/debts/{debt}/reminder', [CollectionController::class, 'sendReminder'])->name('collections.reminder');
    Route::post('/collections/rules', [CollectionRuleController::class, 'store'])->name('collections.rules.store');
    Route::patch('/collections/rules/{rule}/toggle', [CollectionRuleController::class, 'toggle'])->name('collections.rules.toggle');
    Route::delete('/collections/rules/{rule}', [CollectionRuleController::class, 'destroy'])->name('collections.rules.destroy');
    Route::post('/collections/rules/run', [CollectionRuleController::class, 'runNow'])->name('collections.rules.run');

    Route::get('/promises', [PaymentPromiseController::class, 'index'])->name('promises.index');
    Route::post('/promises', [PaymentPromiseController::class, 'store'])->name('promises.store');
    Route::patch('/promises/{promise}/status', [PaymentPromiseController::class, 'updateStatus'])->name('promises.status');

    Route::get('/tickets', [SupportController::class, 'indexTickets'])->name('tickets.index');
    Route::post('/tickets', [SupportController::class, 'storeTicket'])->name('tickets.store');
    Route::patch('/tickets/{ticket}/status', [SupportController::class, 'updateTicketStatus'])->name('tickets.status');

    Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
    Route::get('/reports/export/collections', [ReportController::class, 'exportCollections'])->name('reports.export.collections');
    Route::get('/reports/export/debts', [ReportController::class, 'exportDebts'])->name('reports.export.debts');
    Route::get('/reports/export/daily-closing', [ReportController::class, 'exportDailyClosing'])->name('reports.export.daily_closing');

    Route::get('/settings/accounts', [AccountDeviceController::class, 'index'])->name('settings.accounts');
    Route::post('/settings/accounts', [AccountDeviceController::class, 'storeAccount'])->name('settings.accounts.store');
    Route::put('/settings/accounts/{account}', [AccountDeviceController::class, 'updateAccount'])->name('settings.accounts.update');
    Route::patch('/settings/accounts/{account}/toggle', [AccountDeviceController::class, 'toggleAccount'])->name('settings.accounts.toggle');
    Route::post('/settings/accounts/{account}/qr', [AccountDeviceController::class, 'uploadQr'])->name('settings.accounts.qr');
    Route::delete('/settings/accounts/{account}/qr', [AccountDeviceController::class, 'removeQr'])->name('settings.accounts.qr.destroy');
    Route::post('/settings/devices', [AccountDeviceController::class, 'storeDevice'])->name('settings.devices.store');
    Route::patch('/settings/devices/{device}/toggle', [AccountDeviceController::class, 'toggleDevice'])->name('settings.devices.toggle');
    Route::post('/settings/devices/{device}/rotate-token', [AccountDeviceController::class, 'rotateToken'])->name('settings.devices.rotate');

    Route::get('/settings/brand', [BrandPortalController::class, 'index'])->name('settings.brand');
    Route::post('/settings/brand', [BrandPortalController::class, 'update'])->name('settings.brand.update');
    Route::delete('/settings/brand/logo', [BrandPortalController::class, 'removeLogo'])->name('settings.brand.logo.destroy');
    Route::patch('/settings/theme', [BrandPortalController::class, 'updateTheme'])->name('settings.theme.update');

    Route::get('/settings/team', [TeamController::class, 'index'])->name('settings.team');
    Route::post('/settings/team/users', [TeamController::class, 'storeUser'])->name('settings.team.users.store');
    Route::patch('/settings/team/users/{user}/role', [TeamController::class, 'updateRole'])->name('settings.team.users.role');
    Route::patch('/settings/team/users/{user}/toggle', [TeamController::class, 'toggleUser'])->name('settings.team.users.toggle');
    Route::post('/settings/team/branches', [TeamController::class, 'storeBranch'])->name('settings.team.branches.store');

    Route::get('/settings/integrations', [IntegrationController::class, 'index'])->name('settings.integrations');
    Route::post('/settings/integrations/webhooks', [IntegrationController::class, 'storeWebhook'])->name('settings.integrations.webhooks.store');
    Route::patch('/settings/integrations/webhooks/{webhook}/toggle', [IntegrationController::class, 'toggleWebhook'])->name('settings.integrations.webhooks.toggle');
    Route::post('/settings/integrations/webhooks/{webhook}/test', [IntegrationController::class, 'testWebhook'])->name('settings.integrations.webhooks.test');
    Route::delete('/settings/integrations/webhooks/{webhook}', [IntegrationController::class, 'destroyWebhook'])->name('settings.integrations.webhooks.destroy');
    Route::post('/settings/integrations/api-tokens', [IntegrationController::class, 'storeApiToken'])->name('settings.integrations.tokens.store');
    Route::delete('/settings/integrations/api-tokens/{apiToken}', [IntegrationController::class, 'destroyApiToken'])->name('settings.integrations.tokens.destroy');

    Route::get('/settings/alerts', [AlertSettingsController::class, 'index'])->name('settings.alerts');
    Route::put('/settings/alerts', [AlertSettingsController::class, 'update'])->name('settings.alerts.update');
    Route::post('/settings/alerts/test-email', [AlertSettingsController::class, 'testEmail'])->name('settings.alerts.test_email');
    Route::post('/settings/alerts/test-telegram', [AlertSettingsController::class, 'testTelegram'])->name('settings.alerts.test_telegram');

    Route::get('/settings/system', [SystemController::class, 'index'])->name('settings.system');

    Route::get('/superadmin', [SuperadminController::class, 'index'])->name('superadmin.index');
    Route::post('/superadmin/companies', [SuperadminController::class, 'storeCompany'])->name('superadmin.companies.store');
    Route::patch('/superadmin/companies/{company}/toggle', [SuperadminController::class, 'toggleCompany'])->name('superadmin.companies.toggle');
});
