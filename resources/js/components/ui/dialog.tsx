import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        className={cn(
            'kobra-dialog-overlay fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px]',
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const sizeClasses: Record<'sm' | 'md' | 'lg', string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
};

interface DialogContentProps
    extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
    size?: 'sm' | 'md' | 'lg';
}

const DialogContent = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Content>,
    DialogContentProps
>(({ className, children, size = 'md', ...props }, ref) => (
    <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
            ref={ref}
            className={cn(
                'kobra-dialog-content fixed left-1/2 top-1/2 z-50 flex w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-0 shadow-2xl ring-1 ring-zinc-950/5',
                sizeClasses[size],
                className
            )}
            {...props}
        >
            {children}
            <DialogPrimitive.Close className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 focus:outline-none focus:ring-2 focus:ring-zinc-900/20 cursor-pointer">
                <X className="h-4 w-4" />
                <span className="sr-only">Cerrar</span>
            </DialogPrimitive.Close>
        </DialogPrimitive.Content>
    </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

interface DialogHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
    icon?: React.ReactNode;
    badge?: string;
}

const DialogHeader = ({ className, icon, badge, children, ...props }: DialogHeaderProps) => (
    <div
        className={cn(
            'flex items-start gap-3.5 border-b border-zinc-100 bg-zinc-50/75 px-6 py-4 pr-14 text-left',
            className
        )}
        {...props}
    >
        {icon && (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200/90 bg-white text-zinc-800 shadow-xs">
                {icon}
            </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
            {badge && (
                <span className="inline-flex items-center rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                    {badge}
                </span>
            )}
            {children}
        </div>
    </div>
);

const DialogBody = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn('max-h-[68vh] overflow-y-auto px-6 py-5 space-y-4', className)}
        {...props}
    />
);

interface DialogFooterProps extends React.HTMLAttributes<HTMLDivElement> {
    hint?: string;
}

const DialogFooter = ({ className, hint = 'Esc para cerrar', children, ...props }: DialogFooterProps) => (
    <div
        className={cn(
            'flex flex-col-reverse gap-2 border-t border-zinc-100 bg-zinc-50/60 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between',
            className
        )}
        {...props}
    >
        <span className="hidden text-[11px] text-zinc-400 sm:inline">{hint}</span>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            {children}
        </div>
    </div>
);

const DialogTitle = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        className={cn('text-base font-semibold tracking-tight text-zinc-950', className)}
        {...props}
    />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        className={cn('text-xs leading-relaxed text-zinc-500', className)}
        {...props}
    />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
    Dialog,
    DialogPortal,
    DialogOverlay,
    DialogTrigger,
    DialogClose,
    DialogContent,
    DialogHeader,
    DialogBody,
    DialogFooter,
    DialogTitle,
    DialogDescription,
};
