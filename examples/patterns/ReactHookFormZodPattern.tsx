import { Controller, useForm, type Resolver } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Button, Checkbox, Field, Fieldset, Input, Select } from '@boundui/ui';
import styles from './SettingsFormPattern.module.css';

const InviteMemberSchema = z.object({
  email: z.string().trim().email('Enter a valid work email address.'),
  role: z.enum(['member', 'admin', 'billing']),
  sendWelcome: z.boolean(),
});

type InviteMemberValues = z.infer<typeof InviteMemberSchema>;

const ROLE_OPTIONS = [
  { value: 'member', label: 'Member', description: 'Can view dashboards and edit drafts.' },
  { value: 'admin', label: 'Admin', description: 'Can manage workspace roles and keys.' },
  { value: 'billing', label: 'Billing', description: 'Can inspect invoices and plans.' },
] as const;

const zodFormResolver: Resolver<InviteMemberValues> = async (values) => {
  const parsed = InviteMemberSchema.safeParse(values);
  if (parsed.success) return { values: parsed.data, errors: {} };
  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? 'root');
    if (!errors[key]) errors[key] = { type: issue.code, message: issue.message };
  }
  return { values: {}, errors };
};

export interface ReactHookFormZodPatternProps {
  onInvite: (values: InviteMemberValues) => Promise<void> | void;
}

/**
 * Validated form pattern using React Hook Form Controller + Zod with governed @boundui/ui inputs.
 * Controls emit value-only callbacks (onValueChange, onCheckedChange) rather than DOM events,
 * so Controller connects field state, refs, and validation errors cleanly without spreading register().
 */
export function ReactHookFormZodPattern({ onInvite }: ReactHookFormZodPatternProps) {
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<InviteMemberValues>({
    resolver: zodFormResolver,
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      email: '',
      role: 'member',
      sendWelcome: true,
    },
  });

  const errorList = Object.values(errors)
    .map((entry) => entry?.message)
    .filter((message): message is string => Boolean(message));

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        void handleSubmit(onInvite)(event);
      }}
    >
      {errorList.length > 0 ? (
        <Alert tone="danger" title="Fix the highlighted fields">
          {errorList.join(' ')}
        </Alert>
      ) : null}
      {isSubmitSuccessful ? (
        <Alert tone="success" title="Invitation sent">
          The teammate will receive a sign-in link shortly.
        </Alert>
      ) : null}

      <Fieldset legend="Invite a teammate" description="Validated with React Hook Form and Zod.">
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <Field
              required
              description="Company domain address for SSO matching."
              error={fieldState.error?.message}
            >
              <Input
                ref={field.ref}
                label="Work email"
                type="email"
                name={field.name}
                autoComplete="email"
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
              />
            </Field>
          )}
        />

        <Controller
          control={control}
          name="role"
          render={({ field, fieldState }) => (
            <Field required error={fieldState.error?.message}>
              <Select
                ref={field.ref}
                label="Workspace role"
                name={field.name}
                options={ROLE_OPTIONS}
                value={field.value}
                onValueChange={field.onChange}
              />
            </Field>
          )}
        />

        <Controller
          control={control}
          name="sendWelcome"
          render={({ field }) => (
            <Checkbox
              ref={field.ref}
              label="Send onboarding checklist email"
              name={field.name}
              checked={field.value}
              onCheckedChange={field.onChange}
            />
          )}
        />
      </Fieldset>

      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={isSubmitting}>
          Send invitation
        </Button>
      </div>
    </form>
  );
}
