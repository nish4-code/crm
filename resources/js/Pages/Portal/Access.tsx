import { Head, useForm } from '@inertiajs/react';
import {
    ArrowRight,
    Eye,
    EyeOff,
    IdCard,
    KeyRound,
    Lock,
    MessageCircle,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FormField, errorRing } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface PortalAccessProps {
    mode: 'lookup' | 'dni_first_entry' | 'passcode';
    token: string | null;
    passcodeType: 'pin' | 'password' | null;
    clientHint: string | null;
    company: {
        name: string;
        logo_url?: string | null;
        portal_color?: string;
        support_whatsapp?: string | null;
    };
}

export default function PortalAccess({
    mode,
    token,
    passcodeType,
    clientHint,
    company,
}: PortalAccessProps) {
    const [showSecret, setShowSecret] = useState(false);

    const dniForm = useForm({
        document_number: '',
    });

    const passcodeForm = useForm({
        passcode: '',
    });

    const accentColor = company.portal_color || '#2563eb';
    const isPin = passcodeType === 'pin';

    const handleDniSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (mode === 'lookup') {
            dniForm.post('/portal/lookup');
            return;
        }
        if (token) {
            dniForm.post(`/portal/${token}/authenticate`);
        }
    };

    const handlePasscodeSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!token) return;
        passcodeForm.post(`/portal/${token}/authenticate`);
    };

    const titleText =
        mode === 'lookup'
            ? 'Consulta tu estado de cuenta'
            : mode === 'dni_first_entry'
              ? 'Confirma tu identidad'
              : 'Ingresa a tu portal';

    const subtitleText =
        mode === 'lookup'
            ? 'Ingresa tu DNI para ver tus cuotas, recibos y enviar comprobantes de pago.'
            : mode === 'dni_first_entry'
              ? 'Es tu primer ingreso. Confirma tu DNI para entrar y luego podrás crear un PIN o contraseña.'
              : isPin
                ? 'Ingresa tu PIN numérico de acceso para ver tu estado de cuenta.'
                : 'Ingresa tu contraseña de acceso para ver tu estado de cuenta.';

    return (
        <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900">
            <Head title={`${company.name} · Acceso al portal`} />

            <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

            <main className="flex flex-1 items-center justify-center px-4 py-12">
                <div className="w-full max-w-md space-y-6">
                    <div className="flex flex-col items-center text-center">
                        {company.logo_url ? (
                            <img
                                src={company.logo_url}
                                alt={company.name}
                                className="h-14 w-14 rounded-2xl border border-zinc-200 bg-white object-contain p-1.5 shadow-xs"
                            />
                        ) : (
                            <div
                                className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm"
                                style={{ backgroundColor: accentColor }}
                            >
                                <Wallet className="h-7 w-7" />
                            </div>
                        )}
                        <p className="mt-3 text-sm font-semibold text-zinc-900">{company.name}</p>
                        {clientHint && (
                            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-0.5 text-xs font-medium text-zinc-600">
                                Hola, {clientHint}
                            </span>
                        )}
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
                        <div className="border-b border-zinc-100 px-6 py-5">
                            <div className="flex items-center gap-2.5">
                                <div
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                                    style={{ backgroundColor: accentColor }}
                                >
                                    {mode === 'passcode' ? (
                                        isPin ? (
                                            <KeyRound className="h-4 w-4" />
                                        ) : (
                                            <Lock className="h-4 w-4" />
                                        )
                                    ) : (
                                        <IdCard className="h-4 w-4" />
                                    )}
                                </div>
                                <div>
                                    <h1 className="text-base font-bold tracking-tight text-zinc-950">
                                        {titleText}
                                    </h1>
                                    <p className="text-xs text-zinc-500">{subtitleText}</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-6">
                            {mode === 'passcode' ? (
                                <form onSubmit={handlePasscodeSubmit} className="space-y-4">
                                    <FormField
                                        label={isPin ? 'PIN de acceso' : 'Contraseña de acceso'}
                                        htmlFor="portal-passcode-input"
                                        required
                                        error={passcodeForm.errors.passcode}
                                    >
                                        <div className="relative">
                                            <Input
                                                id="portal-passcode-input"
                                                autoFocus
                                                type={showSecret ? 'text' : 'password'}
                                                inputMode={isPin ? 'numeric' : 'text'}
                                                maxLength={isPin ? 6 : 64}
                                                placeholder={isPin ? 'Ingresa tu PIN (4 a 6 dígitos)' : 'Ingresa tu contraseña'}
                                                value={passcodeForm.data.passcode}
                                                onChange={(e) => {
                                                    const nextValue = isPin
                                                        ? e.target.value.replace(/\D/g, '').slice(0, 6)
                                                        : e.target.value;
                                                    passcodeForm.setData('passcode', nextValue);
                                                }}
                                                className={cn(
                                                    isPin ? 'pr-10 text-center font-mono text-base tracking-[0.3em]' : 'pr-10',
                                                    errorRing(passcodeForm.errors.passcode)
                                                )}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowSecret((prev) => !prev)}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                                                aria-label={showSecret ? 'Ocultar clave' : 'Mostrar clave'}
                                            >
                                                {showSecret ? (
                                                    <EyeOff className="h-4 w-4" />
                                                ) : (
                                                    <Eye className="h-4 w-4" />
                                                )}
                                            </button>
                                        </div>
                                    </FormField>

                                    <Button
                                        type="submit"
                                        className="w-full text-white"
                                        style={{ backgroundColor: accentColor }}
                                        disabled={passcodeForm.processing}
                                    >
                                        Desbloquear portal
                                        <ArrowRight className="h-4 w-4" />
                                    </Button>

                                    {company.support_whatsapp && (
                                        <div className="pt-1 text-center">
                                            <a
                                                href={`https://wa.me/51${company.support_whatsapp.replace(/\D/g, '')}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800 hover:underline"
                                            >
                                                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                                                ¿Olvidaste tu clave? Solicita restablecimiento por WhatsApp
                                            </a>
                                        </div>
                                    )}
                                </form>
                            ) : (
                                <form onSubmit={handleDniSubmit} className="space-y-4">
                                    <FormField
                                        label="Número de DNI o documento"
                                        htmlFor="portal-dni-input"
                                        required
                                        error={dniForm.errors.document_number}
                                    >
                                        <Input
                                            id="portal-dni-input"
                                            autoFocus
                                            inputMode="numeric"
                                            maxLength={20}
                                            placeholder="Ej. 72114589"
                                            value={dniForm.data.document_number}
                                            onChange={(e) => dniForm.setData('document_number', e.target.value)}
                                            className={cn(
                                                'font-mono text-base tracking-wider',
                                                errorRing(dniForm.errors.document_number)
                                            )}
                                        />
                                    </FormField>

                                    <Button
                                        type="submit"
                                        className="w-full text-white"
                                        style={{ backgroundColor: accentColor }}
                                        disabled={dniForm.processing}
                                    >
                                        {mode === 'lookup' ? 'Continuar' : 'Ingresar con mi DNI'}
                                        <ArrowRight className="h-4 w-4" />
                                    </Button>
                                </form>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-xs text-zinc-400">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Acceso seguro al portal de clientes · Kobra</span>
                    </div>
                </div>
            </main>
        </div>
    );
}
