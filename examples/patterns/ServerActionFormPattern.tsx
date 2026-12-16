import { useActionState } from 'react';
import { Alert, Button, Field, Fieldset, Input, Textarea } from '@boundui/ui';
import styles from './SettingsFormPattern.module.css';

export interface ReleaseNoteActionState {
  readonly status: 'idle' | 'saved' | 'error';
  readonly intent?: 'draft' | 'publish' | undefined;
  readonly summary?: string | undefined;
  readonly fieldErrors?:
    | {
        readonly title?: string | undefined;
        readonly notes?: string | undefined;
      }
    | undefined;
}

const INITIAL_STATE: ReleaseNoteActionState = { status: 'idle' };

/**
 * Server Action / native FormData form pattern using React 19 `useActionState`.
 * Uses native `name` props on governed inputs and `name`/`value` intent attributes on submit
 * buttons so progressive-enhancement forms submit cleanly without manual client state wiring.
 */
export function ServerActionFormPattern({
  action,
}: {
  action: (
    prevState: ReleaseNoteActionState,
    formData: FormData,
  ) => Promise<ReleaseNoteActionState> | ReleaseNoteActionState;
}) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);

  return (
    <form className={styles.form} action={formAction} noValidate>
      {state.status === 'error' && state.summary ? (
        <Alert tone="danger" title="Could not save release notes">
          {state.summary}
        </Alert>
      ) : null}
      {state.status === 'saved' && state.summary ? (
        <Alert tone="success" title={state.intent === 'publish' ? 'Published' : 'Draft saved'}>
          {state.summary}
        </Alert>
      ) : null}

      <Fieldset
        legend="Release announcement"
        description="Submitted through native FormData and Button intent values."
      >
        <Field required error={state.fieldErrors?.title}>
          <Input label="Release title" name="title" placeholder="v0.2.0 publishable packages" />
        </Field>
        <Field
          required
          description="Plain-English changelog visible to workspace members."
          error={state.fieldErrors?.notes}
        >
          <Textarea label="Changelog notes" name="notes" rows={4} />
        </Field>
      </Fieldset>

      <div className={styles.actions}>
        <Button type="submit" name="intent" value="draft" loading={isPending}>
          Save draft
        </Button>
        <Button type="submit" variant="primary" name="intent" value="publish" loading={isPending}>
          Publish release
        </Button>
      </div>
    </form>
  );
}
