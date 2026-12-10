import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { useAuth } from '../../auth.js';
import { tsr } from '../../tsr.js';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card.js';
import { HodorForm } from '../../form/HodorForm.js';
import { PasswordField } from '../../form/PasswordField.js';
import { TextField } from '../../form/TextField.js';
import { useHodorForm } from '../../form/useHodorForm.js';

// Proper hodor form (useHodorForm + the field kit) — the engine owns
// validation timing and server-error mapping; the card frame is ours.

const loginSchema = z.object({
  email: z.email('Enter your email address'),
  password: z.string().min(1, 'Enter your password'),
});

export function Login() {
  const setToken = useAuth((s) => s.setToken);
  const navigate = useNavigate();
  const login = tsr.auth.login.useMutation({
    onSuccess: (res) => {
      setToken(res.body.token);
      void navigate('/');
    },
  });
  const form = useHodorForm({
    schema: loginSchema,
    // Signing in isn't "saving" anything: success is the navigation away,
    // and a bad password already shows inline on the card.
    toast: false,
    defaults: { email: '', password: '' },
    onSubmit: async (value) => {
      await login.mutateAsync({ body: value });
    },
    serverError: login.error ?? undefined,
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Sign in</CardTitle>
          </CardHeader>
          <CardContent>
            <HodorForm
              form={form}
              submitLabel="Sign in"
              actions={
                <Link
                  className="mr-auto text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  to="/forgot"
                >
                  Forgot password?
                </Link>
              }
            >
              <TextField label="Email" type="email" autoFocus {...form.bind('email')} />
              <PasswordField
                label="Password"
                autoComplete="current-password"
                {...form.bind('password')}
              />
            </HodorForm>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
