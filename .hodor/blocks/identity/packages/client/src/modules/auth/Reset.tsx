import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { tsr } from '../../tsr.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.js';
import { HodorForm } from '../../form/HodorForm.js';
import { PasswordField } from '../../form/PasswordField.js';
import { useHodorForm } from '../../form/useHodorForm.js';

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">{children}</Card>
    </div>
  );
}

const resetSchema = z
  .object({
    password: z.string().min(12, 'At least 12 characters'),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ['confirm'],
    message: 'Passwords differ',
  });

export function Reset() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const reset = tsr.auth.reset.useMutation({
    onSuccess: () => void navigate('/login'),
  });
  const form = useHodorForm({
    schema: resetSchema,
    // Success sends the user on to sign in; the failure shows inline.
    toast: false,
    defaults: { password: '', confirm: '' },
    onSubmit: async (value) => {
      await reset.mutateAsync({ body: { token, password: value.password } });
    },
    serverError: reset.error ?? undefined,
  });

  if (!token) {
    return (
      <Frame>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">This reset link is incomplete.</p>
          <p className="mt-4 text-sm">
            <Link to="/forgot" className="underline underline-offset-4 hover:text-foreground">
              Request a new one
            </Link>
          </p>
        </CardContent>
      </Frame>
    );
  }

  return (
    <Frame>
      <CardHeader>
        <CardTitle className="text-xl">Choose a new password</CardTitle>
      </CardHeader>
      <CardContent>
        <HodorForm form={form} submitLabel="Set password">
          <PasswordField
            label="New password (12+ characters)"
            autoComplete="new-password"
            {...form.bind('password')}
          />
          <PasswordField label="Repeat it" autoComplete="new-password" {...form.bind('confirm')} />
        </HodorForm>
        {reset.isError ? (
          <p className="mt-4 text-sm text-field-error">
            That link is expired or already used.{' '}
            <Link to="/forgot" className="underline underline-offset-4">
              Request a new one
            </Link>
            .
          </p>
        ) : null}
      </CardContent>
    </Frame>
  );
}
