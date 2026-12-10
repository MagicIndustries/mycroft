import { Link } from 'react-router';
import { z } from 'zod';
import { tsr } from '../../tsr.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.js';
import { HodorForm } from '../../form/HodorForm.js';
import { TextField } from '../../form/TextField.js';
import { useHodorForm } from '../../form/useHodorForm.js';

const forgotSchema = z.object({
  email: z.email('Enter your email address'),
});

export function Forgot() {
  const forgot = tsr.auth.forgot.useMutation();
  const form = useHodorForm({
    schema: forgotSchema,
    // The screen swaps to its own "check your email" state on success.
    toast: false,
    defaults: { email: '' },
    onSubmit: async (value) => {
      await forgot.mutateAsync({ body: value });
    },
    serverError: forgot.error ?? undefined,
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Forgot password</CardTitle>
        </CardHeader>
        <CardContent>
          {forgot.isSuccess ? (
            // The API answers 204 either way — this message never confirms an address.
            <p className="text-sm text-muted-foreground">
              If that address exists, a reset link is on its way. Check your mail.
            </p>
          ) : (
            <HodorForm form={form} submitLabel="Send reset link">
              <TextField label="Email" type="email" autoFocus {...form.bind('email')} />
            </HodorForm>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            <Link to="/login" className="underline underline-offset-4 hover:text-foreground">
              Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
