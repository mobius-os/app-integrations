// Integrations — remote MCP services shared by both agent runtimes.
// The platform owns keys, health probes, and per-turn wiring; this app is the
// owner's management surface: list, add, re-check, toggle, remove, and a
// curated set of suggestions worth adding.
//
// Screens are module-level components taking a `ctx` prop (the parent's state
// and actions). They must NOT be nested inside the parent component: a nested
// function is a fresh component type on every parent render, which makes React
// remount the screen and wipe its local state — the parent re-renders on every
// background list refresh (window focus), so form fields would clear the
// moment the owner returned from another tab.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, WebsiteNetwork } from '@openai/apps-sdk-ui/components/Icon'
import {
  Alert,
  AppHeader,
  AppIcon,
  AppShell,
  Badge,
  Button,
  Card,
  ContentContainer,
  EmptyState,
  ErrorState,
  Field,
  Input,
  List,
  ListRow,
  LoadingState,
  PageHeader,
  SearchField,
  Section,
  Stack,
  StatusIndicator,
  Switch,
} from '@mobius/ui'
import { CSS } from './theme.js'
import {
  addConnection,
  clearOAuthClient,
  completeGoogleSignIn,
  getRedirectUri,
  listConnections,
  listGoogleProjects,
  listReusableGoogle,
  recheckConnection,
  removeConnection,
  reuseGoogleSignIn,
  setGoogleProject,
  setOAuthClient,
  signOut,
  startGoogleSignIn,
  startSignIn,
  updateConnection,
} from './api.js'
import { SUGGESTIONS } from './suggestions.js'

function displayEndpoint(value) {
  try {
    const endpoint = new URL(value)
    return `${endpoint.origin}${endpoint.pathname}`
  } catch {
    return String(value || '').split(/[?#]/, 1)[0]
  }
}

// est_tokens approximates the size of the integration's full tool schemas
// (names, descriptions, input schemas). Same-count catalogs differ severalfold,
// so show the size, not just the count.
function schemaTokens(estTokens) {
  const value = estTokens >= 1000
    ? `${(estTokens / 1000).toFixed(estTokens >= 10000 ? 0 : 1)}k`
    : String(estTokens)
  return `~${value}`
}

// Ask the shell to open one Settings section (a known section id).
function openSettings(section) {
  window.parent.postMessage({ type: 'moebius:open-settings', section }, '*')
}

// A Google Cloud connection uses the link-and-code Google sign-in, not the
// standard popup. The platform flags it with oauth_flavor === 'gcloud'.
function isGoogleCloud(connection) {
  return connection.auth_kind === 'oauth' && connection.oauth_flavor === 'gcloud'
}

// Signed in with Google but no billing project chosen yet: usable only once a
// project is set, so the platform withholds it (status oauth_required) until
// then. This is a "finish setup" state, distinct from a lapsed sign-in.
function needsProject(connection) {
  return isGoogleCloud(connection) && connection.signed_in && !connection.user_project
}

function healthText(connection) {
  if (needsProject(connection)) return 'Choose a project'
  if (connection.status === 'oauth_required') {
    return connection.signed_in ? 'Sign-in expired' : 'Needs sign-in'
  }
  if (connection.status === 'error') return 'Needs attention'
  if (connection.status_detail) return 'Unreachable at last check'
  return 'Reachable'
}

// Green works, amber waits for the owner to sign in or could not be reached at
// the last check, red needs attention.
function healthState(connection) {
  if (connection.status === 'error') return 'error'
  if (connection.status === 'oauth_required') return 'waiting'
  if (!connection.enabled) return 'idle'
  return connection.status_detail ? 'waiting' : 'success'
}

function normalizedUrl(value) {
  return displayEndpoint(value).replace(/\/+$/, '').toLowerCase()
}

function preopenOAuthPopup() {
  try {
    return window.open(
      'about:blank', 'mobius-connector-signin', 'width=520,height=680',
    )
  } catch {
    return null
  }
}

function closePopup(popup) {
  try { popup?.close() } catch { /* already closed or cross-origin */ }
}

// ── screens (module-level; see header comment) ─────────────────────────────

// The way back is named after the screen it opens.
function backLabel(ctx, view) {
  if (view.name === 'suggestions') return 'Suggestions'
  if (view.name === 'detail') return ctx.byId.get(view.id)?.name || 'Integrations'
  return 'Integrations'
}

// Null for a service without a known icon, so its title keeps the page's line.
function serviceIcon(ctx, connection) {
  const src = ctx.iconByUrl.get(normalizedUrl(connection.url))
  return src ? <AppIcon src={src} name={connection.name} size={28} /> : null
}

// Every screen is the same shell: one header, one column.
function Screen({ ctx, title, subtitle, icon, back, right, children }) {
  return (
    <AppShell
      header={(
        <AppHeader
          title={title}
          subtitle={subtitle}
          back={back && { label: backLabel(ctx, back), onClick: () => ctx.open(back) }}
          icon={<AppIcon name="Integrations" src={`/api/apps/${ctx.appId}/icon?size=64`} size={34} />}
          actions={right}
        />
      )}
    >
      <style>{CSS}</style>
      <ContentContainer>
        {back && <PageHeader large title={title} description={subtitle} icon={icon} />}
        <Stack gap={4}>{children}</Stack>
      </ContentContainer>
    </AppShell>
  )
}

function Note({ children, ...rest }) {
  return <p className="m-section__description" {...rest}>{children}</p>
}

// Whether the agent may use the integration.
function EnabledSwitch({ ctx, connection }) {
  const blocked = !connection.enabled && connection.status === 'error'
  return (
    <Switch
      checked={connection.enabled}
      aria-label={`${connection.name} available to your agent`}
      disabled={ctx.pending || blocked}
      title={blocked ? 'Refresh status successfully before turning on' : undefined}
      onChange={() => ctx.toggle(connection)}
    />
  )
}

function ListScreen({ ctx }) {
  const {
    rows, connections, loadError, permissionBlocked, enabledCount, pending,
    actionError, view, iconByUrl, signingInId, open, load, signIn,
  } = ctx
  const rowAction = connection => (
    connection.status === 'oauth_required' && connection.managed_by ? (
      <Button size="sm"
        title={`Signed in from ${connection.managed_by.name}`}
        onClick={() => openSettings(connection.managed_by.settings_section)}>
        Open Settings
      </Button>
    ) : connection.status === 'oauth_required' ? (
      <Button size="sm"
        disabled={pending || signingInId === connection.id}
        onClick={() => signIn(connection)}>
        {signingInId === connection.id ? 'Starting…'
          : needsProject(connection) ? 'Choose project'
          : isGoogleCloud(connection) ? 'Sign in with Google'
          : 'Sign in'}
      </Button>
    ) : <EnabledSwitch ctx={ctx} connection={connection} />
  )
  return (
    <Screen
      ctx={ctx}
      title="Integrations"
      subtitle={rows.length
        ? `${enabledCount} active · ${rows.length} total`
        : undefined}
      right={(
        <>
          <Button variant="outline" size="sm" disabled={pending}
            onClick={() => open({ name: 'suggestions' })}>
            Suggestions
          </Button>
          <Button size="sm" disabled={pending || permissionBlocked}
            onClick={() => open({ name: 'add' })}>
            Add
          </Button>
        </>
      )}
    >
      {permissionBlocked ? (
        <Alert>
          This app's access to integrations isn't active yet — a platform
          restart applies it. Everything else here works read-only until
          then.
        </Alert>
      ) : loadError && connections === null ? (
        <ErrorState title="Couldn't load integrations" onRetry={load}>{loadError.message}</ErrorState>
      ) : connections === null ? (
        <LoadingState label="Loading integrations…" />
      ) : rows.length === 0 ? (
        <EmptyState icon={<WebsiteNetwork />} title="No integrations yet"
          actions={<Button onClick={() => open({ name: 'suggestions' })}>Browse suggestions</Button>}>
          An integration gives your agent a new remote capability — search,
          docs, scraping — usable from every chat on both runtimes.
        </EmptyState>
      ) : (
        <List className="cx-rows" label="Integrations">
          {rows.map(connection => (
            <ListRow key={connection.id}
              aria-label={`Open ${connection.name}`}
              onClick={() => open({ name: 'detail', id: connection.id })}
              lead={<AppIcon src={iconByUrl.get(normalizedUrl(connection.url))} name={connection.name} size={28} />}
              title={connection.name}
              subtitle={<>
                <span className="cx-endpoint">{displayEndpoint(connection.url)}</span>
                <span className="cx-meta">
                  <StatusIndicator state={healthState(connection)}
                    label={`${connection.enabled ? 'On' : 'Off'} · ${healthText(connection)}`} />
                  {' · '}{connection.tool_count} tool{connection.tool_count === 1 ? '' : 's'}
                  {connection.est_tokens ? ` · ${schemaTokens(connection.est_tokens)} schema tokens` : ''}
                </span>
              </>}
              action={rowAction(connection)}
            />
          ))}
        </List>
      )}
      {actionError && view.name === 'list' && <Alert tone="danger">{actionError}</Alert>}
      {loadError && connections !== null && !permissionBlocked && (
        <Alert tone="warning" actions={<Button size="sm" onClick={load}>Refresh</Button>}>
          The list may be out of date.
        </Alert>
      )}
    </Screen>
  )
}

function DetailScreen({ ctx }) {
  const {
    view, byId, pending, actionError, confirmRemove, setConfirmRemove,
    probingId, signingInId, open, recheck, signIn, disconnect, remove,
    autoProbe,
  } = ctx
  const connection = byId.get(view.id)
  useEffect(() => {
    autoProbe(connection)
    // Entry-time freshen only; autoProbe's own throttle absorbs re-entries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.id])
  if (!connection) {
    // Removed under us (another surface, or our own remove) — go home.
    return <ListScreen ctx={ctx} />
  }
  const removing = confirmRemove === connection.generation
  const checking = probingId === connection.id
  const facts = [
    ['Status', (
      <>
        <StatusIndicator state={healthState(connection)}
          label={`${connection.enabled ? 'On' : 'Off'} · ${healthText(connection)}`} />
        {checking ? ' · Checking…' : ''}
      </>
    )],
    connection.status_detail && ['Last check', connection.status_detail],
    ['Tools', connection.tool_count],
    connection.est_tokens > 0 && ['Schema size', `${schemaTokens(connection.est_tokens)} tokens`],
    connection.auth_kind === 'oauth'
      ? ['Sign-in', connection.signed_in ? 'Connected' : 'Not signed in']
      : ['API key', connection.has_auth ? 'Saved (encrypted)' : 'None'],
    isGoogleCloud(connection) && connection.signed_in
      && ['Billing project', connection.user_project || 'Not chosen yet'],
    connection.auth_kind === 'oauth' && connection.scopes?.length > 0
      && ['Access', connection.scopes.join(', ')],
  ].filter(Boolean)
  return (
    <Screen
      ctx={ctx}
      title={connection.name}
      subtitle={displayEndpoint(connection.url)}
      icon={serviceIcon(ctx, connection)}
      back={{ name: 'list' }}
      right={connection.status === 'oauth_required'
        ? null : <EnabledSwitch ctx={ctx} connection={connection} />}
    >
      <Card as="dl" className="cx-facts">
        {facts.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </Card>

      {connection.tools?.length > 0 && (
        <Section title="What it can do">
          <Stack direction="row" gap={2} className="cx-tools">
            {connection.tools.map(name => <Badge key={name}>{name}</Badge>)}
          </Stack>
        </Section>
      )}

      {actionError && (
        <Alert tone="danger">{actionError}</Alert>
      )}

      {removing ? (
        <Stack direction="row" gap={2}>
          <Button className="cx-confirm" color="danger"
            disabled={pending} onClick={() => remove(connection)}>
            Remove integration
          </Button>
          <Button variant="outline"
            disabled={pending} onClick={() => setConfirmRemove(null)}>
            Keep
          </Button>
        </Stack>
      ) : connection.managed_by ? (
        // Set up and owned by a settings area (for example Settings › Google,
        // which signs several services in at once): its sign-in, credentials
        // and removal happen there, so acting on this one alone can't split it.
        <>
          <Alert>
            Part of your {connection.managed_by.connection} connection, managed in {connection.managed_by.name}.
          </Alert>
          <Stack direction="row" gap={2}>
            <Button
              onClick={() => openSettings(connection.managed_by.settings_section)}>
              Open {connection.managed_by.name}
            </Button>
            {connection.status === 'error' && (
              <Button variant="outline"
                disabled={pending || checking}
                onClick={() => recheck(connection)}>
                {pending || checking ? 'Checking…' : 'Check again'}
              </Button>
            )}
          </Stack>
        </>
      ) : (
        <Stack direction="row" gap={2}>
          {connection.status === 'oauth_required' && (
            <Button
              disabled={pending || signingInId === connection.id}
              onClick={() => signIn(connection)}>
              {signingInId === connection.id ? 'Starting…'
                : needsProject(connection) ? 'Choose project'
                : isGoogleCloud(connection)
                  ? (connection.signed_in ? 'Sign in with Google again'
                     : 'Sign in with Google')
                : (connection.signed_in ? 'Sign in again' : 'Sign in')}
            </Button>
          )}
          {/* Google Cloud's easy path IS the Google sign-in above. Other
              providers can supply or replace issuer-scoped app credentials
              even while an existing sign-in is healthy. */}
          {connection.auth_kind === 'oauth' && !isGoogleCloud(connection) && (
            <Button variant="outline"
              disabled={pending}
              onClick={() => open({
                name: 'client-setup', id: connection.id, manage: true,
              })}>
              {connection.status === 'oauth_required'
                ? 'Use your own app credentials'
                : 'Manage app credentials'}
            </Button>
          )}
          {isGoogleCloud(connection) && connection.signed_in
            && connection.status !== 'oauth_required' && (
            <Button variant="outline"
              disabled={pending}
              onClick={() => open({ name: 'google-signin', id: connection.id })}>
              Change project
            </Button>
          )}
          {connection.auth_kind === 'oauth' && connection.signed_in
            && connection.status !== 'oauth_required' && (
            <Button variant="outline"
              disabled={pending}
              onClick={() => disconnect(connection)}>
              Sign out
            </Button>
          )}
          {connection.status === 'error' && (
            <Button variant="outline"
              disabled={pending || checking}
              onClick={() => recheck(connection)}>
              {pending || checking ? 'Checking…' : 'Check again'}
            </Button>
          )}
          <Button variant="outline" color="danger" className="cx-remove"
            disabled={pending}
            onClick={() => setConfirmRemove(connection.generation)}>
            Remove
          </Button>
        </Stack>
      )}
    </Screen>
  )
}

function AddScreen({ ctx }) {
  const { token, view, open, load } = ctx
  const prefill = view.prefill || null
  const [url, setUrl] = useState(prefill?.url || '')
  const [name, setName] = useState(prefill?.name || '')
  const [usesKey, setUsesKey] = useState(Boolean(prefill?.needsKey))
  const [authValue, setAuthValue] = useState('')
  const [authHeader, setAuthHeader] = useState('Authorization')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (saving || !url.trim()) return
    setError('')
    setSaving(true)
    try {
      await addConnection(token, {
        url: url.trim(),
        name: name.trim(),
        auth_header: usesKey ? authHeader.trim() : '',
        auth_value: usesKey ? authValue.trim() : '',
      })
      await load()
      open({ name: 'list' })
    } catch (submitError) {
      setError(submitError.message || 'Could not add the integration')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen
      ctx={ctx}
      title={prefill ? `Add ${prefill.name}` : 'Add an integration'}
      subtitle="Checked live before it saves"
      back={prefill ? { name: 'suggestions' } : { name: 'list' }}
    >
      <Stack as="form" gap={4} onSubmit={submit} aria-busy={saving}>
        <Field label="Service address">
          <Input type="url" inputMode="url" required autoFocus={!prefill}
            placeholder="https://example.com/mcp"
            value={url} onChange={event => setUrl(event.target.value)} />
        </Field>
        <Field label="Name (optional)">
          <Input type="text" maxLength={128}
            placeholder="Use the service's own name"
            value={name} onChange={event => setName(event.target.value)} />
        </Field>
        {prefill?.signIn ? (
          <Note>
            After you add this, a <strong>Sign in</strong> button appears on
            its card — you approve access in {prefill.name}'s own window.
          </Note>
        ) : (
          <div>
            <Button variant="outline" size="sm" aria-expanded={usesKey}
              onClick={() => setUsesKey(current => {
                if (current) { setAuthValue(''); setAuthHeader('Authorization') }
                return !current
              })}>
              {usesKey ? 'Remove API key' : 'Add API key'}
            </Button>
          </div>
        )}
        {usesKey && (
          <>
            <Field label="API key">
              <Input type="password" autoComplete="off" required
                autoFocus={Boolean(prefill?.needsKey)}
                value={authValue}
                onChange={event => setAuthValue(event.target.value)} />
            </Field>
            <Field label="Header">
              <Input type="text" required placeholder="Authorization"
                value={authHeader}
                onChange={event => setAuthHeader(event.target.value)} />
            </Field>
          </>
        )}
        <Note>
          Public HTTPS services with no sign-in or one static key. The key
          is stored encrypted by the platform and never shown again.
        </Note>
        <div>
          <Button type="submit"
            disabled={saving || !url.trim() || (usesKey && !authValue.trim())}>
            {saving ? 'Checking…' : 'Check and add'}
          </Button>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
      </Stack>
    </Screen>
  )
}

function ClientSetupScreen({ ctx }) {
  const {
    token, view, byId, pending, actionError, open, load, signIn,
    removeClientCredentials,
  } = ctx
  const connection = byId.get(view.id)
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [redirectUri, setRedirectUri] = useState(view.redirectUri || '')
  const [redirectFailed, setRedirectFailed] = useState(false)
  const [copyState, setCopyState] = useState('') // '' | 'copied' | 'manual'
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmRemoveClient, setConfirmRemoveClient] = useState(false)
  const redirectInput = useRef(null)

  function fetchRedirect() {
    setRedirectFailed(false)
    getRedirectUri(token)
      .then(setRedirectUri)
      .catch(() => setRedirectFailed(true))
  }

  useEffect(() => {
    if (!redirectUri) fetchRedirect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!connection) return <ListScreen ctx={ctx} />

  function flashCopied() {
    setCopyState('copied')
    setTimeout(() => setCopyState(current =>
      current === 'copied' ? '' : current), 1500)
  }

  // iOS Safari's select() creates no real selection — the standard
  // setSelectionRange pairing makes the selection (and execCommand) work.
  function selectAll(node) {
    if (!node) return
    node.focus()
    node.select()
    node.setSelectionRange(0, node.value.length)
  }

  async function copyRedirect() {
    // The modern clipboard call can be withheld from an embedded app; fall
    // back to the selection-based command, and never fail silently — worst
    // case the address is left selected with a visible hint.
    try {
      await navigator.clipboard.writeText(redirectUri)
      flashCopied()
      return
    } catch { /* fall through */ }
    try {
      selectAll(redirectInput.current)
      if (document.execCommand('copy')) {
        flashCopied()
        return
      }
    } catch { /* fall through */ }
    selectAll(redirectInput.current)
    setCopyState('manual')
  }

  async function save(event) {
    event.preventDefault()
    if (saving || !clientId.trim()) return
    // Reserve the popup while this submit still has user activation. Saving,
    // reloading and OAuth discovery can outlive Safari's popup allowance.
    const popup = preopenOAuthPopup()
    setError('')
    setSaving(true)
    try {
      await setOAuthClient(
        token, connection.id, connection.generation,
        clientId.trim(), clientSecret.trim(),
      )
      const refreshed = await load()
      const current = refreshed?.find(row =>
        row.id === connection.id && row.generation === connection.generation)
      setClientId('')
      setClientSecret('')
      // Credentials stored — start the real sign-in immediately.
      open({ name: 'detail', id: connection.id })
      await signIn(current || connection, popup)
    } catch (saveError) {
      closePopup(popup)
      setError(saveError.message || 'Could not save the credentials')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Screen
      ctx={ctx}
      title={view.manage
        ? `App credentials for ${connection.name}`
        : `Set up ${connection.name}`}
      subtitle={view.manage ? 'Manage provider app credentials' : 'Use your own OAuth app'}
      back={{ name: 'detail', id: connection.id }}
    >
      <Note>
        {view.manage
          ? "Enter OAuth app credentials for this provider to save or replace them. You can also remove any saved credentials for every connection that shares them below."
          : "This service needs your own OAuth app. Create one in the provider's developer console, add the redirect address below, then paste the client ID (and secret, if it gives one) here."}
        {view.issuer ? ` Provider: ${displayEndpoint(view.issuer)}.` : ''}
      </Note>
      <Stack as="form" gap={4} onSubmit={save} aria-busy={saving}>
        <Field label="Redirect address — paste this into your OAuth app">
          <Stack direction="row" gap={2} className="cx-copy">
            <Input type="text" readOnly value={redirectUri} ref={redirectInput}
              onFocus={event => selectAll(event.target)} />
            <Button variant="outline" onClick={copyRedirect} disabled={!redirectUri}>
              {copyState === 'copied' ? 'Copied' : 'Copy'}
            </Button>
          </Stack>
        </Field>
        {copyState === 'manual' && (
          <Note>
            Automatic copy is blocked here — the address is highlighted, so
            copy it with your device's usual copy action.
          </Note>
        )}
        {!redirectUri && redirectFailed && (
          <Alert tone="warning" actions={<Button size="sm" onClick={fetchRedirect}>Try again</Button>}>
            Couldn't load the redirect address.
          </Alert>
        )}
        <Field label="Client ID">
          <Input type="text" required autoFocus value={clientId}
            onChange={event => setClientId(event.target.value)} />
        </Field>
        <Field label="Client secret" hint="If your app has one">
          <Input type="password" autoComplete="off" value={clientSecret}
            onChange={event => setClientSecret(event.target.value)} />
        </Field>
        <Note>
          Your secret is stored encrypted by the platform and never shown
          again. These credentials are reused by every connection to the
          same provider.
        </Note>
        <div>
          <Button type="submit"
            disabled={saving || !clientId.trim()}>
            {saving ? 'Saving…' : 'Save and sign in'}
          </Button>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
      </Stack>
      {actionError && (
        <Alert tone="danger">{actionError}</Alert>
      )}
      {view.manage && !confirmRemoveClient && (
        <div>
          <Button variant="outline" color="danger" className="cx-remove" disabled={pending}
            onClick={() => setConfirmRemoveClient(true)}>
            Remove saved credentials
          </Button>
        </div>
      )}
      {view.manage && confirmRemoveClient && (
        <>
          <Alert tone="danger">
            These OAuth app credentials are shared by every connection to
            this provider. Removing them does not revoke active provider
            grants: signed-in connections can keep working until you sign
            them out or their current grants expire. Remove the saved
            credentials?
          </Alert>
          <Stack direction="row" gap={2}>
            <Button className="cx-confirm" color="danger" disabled={pending}
              onClick={() => removeClientCredentials(connection)}>
              Remove for this provider
            </Button>
            <Button variant="outline" disabled={pending}
              onClick={() => setConfirmRemoveClient(false)}>
              Keep credentials
            </Button>
          </Stack>
        </>
      )}
    </Screen>
  )
}

function BrowserSignInScreen({ ctx }) {
  const { view, byId } = ctx
  const connection = byId.get(view.id)
  if (!connection) return <ListScreen ctx={ctx} />
  return (
    <Screen
      ctx={ctx}
      title={`Sign in to ${connection.name}`}
      subtitle="Open the provider's approval page"
      back={{ name: 'detail', id: connection.id }}
    >
      <Note>
        Your browser blocked the automatic sign-in window. Open it directly,
        approve access, then return here.
      </Note>
      <div>
        <Button href={view.authorizeUrl} target="_blank" rel="noopener noreferrer">Open sign-in</Button>
      </div>
    </Screen>
  )
}

// Google-account sign-in: open a link, approve in Google's own page, paste the
// code it shows, then pick the billing project. No console app, no callback.
// One screen, two phases — 'link' (sign in) then 'project' (choose) — so a
// signed-in owner who just needs a project jumps straight to the picker.
function GoogleSignInScreen({ ctx }) {
  const { token, view, byId, open, load } = ctx
  const connection = byId.get(view.id)
  const alreadySignedIn = Boolean(connection?.signed_in)
  const [phase, setPhase] = useState(alreadySignedIn ? 'project' : 'link')
  const [authUrl, setAuthUrl] = useState('')
  const [flowState, setFlowState] = useState('')
  const [startError, setStartError] = useState('')
  const [startAttempt, setStartAttempt] = useState(0)
  const [code, setCode] = useState('')
  const [projects, setProjects] = useState([])
  const [projectsLoaded, setProjectsLoaded] = useState(false)
  const [loadingProjects, setLoadingProjects] = useState(false)
  const [projectInput, setProjectInput] = useState('')
  const [reuseSources, setReuseSources] = useState([])
  const [showFresh, setShowFresh] = useState(false)
  const [reusingId, setReusingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const connId = connection?.id
  const connGen = connection?.generation
  const currentProject = connection?.user_project || ''

  // Fetch the consent link once when we actually need to sign in.
  useEffect(() => {
    if (phase !== 'link' || !connId) return
    let alive = true
    setAuthUrl('')
    setFlowState('')
    setStartError('')
    startGoogleSignIn(token, connId, connGen)
      .then(res => {
        if (!alive) return
        setAuthUrl(res.authorize_url || '')
        setFlowState(res.state || '')
      })
      .catch(err => {
        if (alive) setStartError(err.message || 'Could not start Google sign-in')
      })
    return () => { alive = false }
  }, [phase, token, connId, connGen, startAttempt])

  // In the sign-in step, also look for an existing Google sign-in to adopt so
  // the owner needn't approve again for a second Google Cloud service. Silent
  // on failure — the fresh sign-in below always remains available.
  useEffect(() => {
    if (phase !== 'link' || !connId) return
    let alive = true
    listReusableGoogle(token, connId, connGen)
      .then(res => {
        if (alive) setReuseSources(Array.isArray(res.sources) ? res.sources : [])
      })
      .catch(() => {})
    return () => { alive = false }
  }, [phase, token, connId, connGen])

  async function reuse(source) {
    if (busy || !source?.connector_id || !source?.generation) return
    setError('')
    setReusingId(source.connector_id)
    setBusy(true)
    try {
      const res = await reuseGoogleSignIn(
        token, connection.id, connection.generation,
        source.connector_id, source.generation,
      )
      await load()
      if (res.needs_project) {
        setProjects(Array.isArray(res.projects) ? res.projects : [])
        setProjectsLoaded(true)
        setPhase('project')
      } else {
        open({ name: 'detail', id: connection.id })
      }
    } catch (err) {
      const current = await refreshCurrentConnection()
      if (current?.signed_in) {
        if (current.user_project) open({ name: 'detail', id: connection.id })
        else {
          setProjectsLoaded(false)
          setPhase('project')
        }
        return
      }
      setError(err.message || 'Could not reuse your Google sign-in')
    } finally {
      setReusingId(null)
      setBusy(false)
    }
  }

  // Entering the project step without a list already in hand (the "change
  // project" path, where the owner is signed in but we skipped sign-in) — fetch
  // their live projects so we can offer a picker. Any failure leaves the list
  // empty and the manual-entry field below is the fallback.
  useEffect(() => {
    if (phase !== 'project' || projectsLoaded || !connId) return
    let alive = true
    setLoadingProjects(true)
    listGoogleProjects(token, connId, connGen)
      .then(res => {
        if (!alive) return
        setProjects(Array.isArray(res.projects) ? res.projects : [])
      })
      .catch(err => {
        if (!alive) return
        if (err?.status === 409) {
          setProjects([])
          setError(err.message || 'Sign in with Google again.')
          setShowFresh(true)
          setPhase('link')
          setStartAttempt(current => current + 1)
          load()
        }
        // Other failures fall through to manual project entry.
      })
      .finally(() => {
        if (!alive) return
        setProjectsLoaded(true)
        setLoadingProjects(false)
      })
    return () => { alive = false }
  }, [phase, projectsLoaded, token, connId, connGen])

  if (!connection) return <ListScreen ctx={ctx} />

  async function refreshCurrentConnection() {
    const refreshed = await load()
    return refreshed?.find(row =>
      row.id === connection.id && row.generation === connection.generation)
  }

  async function connect(event) {
    event.preventDefault()
    if (busy || !code.trim() || !flowState) return
    setError('')
    setBusy(true)
    try {
      const res = await completeGoogleSignIn(
        token, connection.id, connection.generation, flowState, code.trim(),
      )
      await load()
      if (res.needs_project) {
        setProjects(Array.isArray(res.projects) ? res.projects : [])
        setProjectsLoaded(true)  // complete already returned the live list
        setPhase('project')
      } else {
        open({ name: 'detail', id: connection.id })
      }
    } catch (err) {
      const current = await refreshCurrentConnection()
      if (current?.signed_in) {
        if (current.user_project) open({ name: 'detail', id: connection.id })
        else {
          setProjectsLoaded(false)
          setPhase('project')
        }
        return
      }
      setError(err.message || 'Could not finish sign-in')
    } finally {
      setBusy(false)
    }
  }

  async function choose(projectId) {
    const chosen = (projectId || '').trim()
    if (busy || !chosen) return
    setError('')
    setBusy(true)
    try {
      await setGoogleProject(token, connection.id, connection.generation, chosen)
      await load()
      open({ name: 'detail', id: connection.id })
    } catch (err) {
      const current = await refreshCurrentConnection()
      if (current?.user_project === chosen) {
        open({ name: 'detail', id: connection.id })
        return
      }
      if (err?.status === 409) {
        setShowFresh(true)
        setPhase('link')
        setStartAttempt(current => current + 1)
      }
      setError(err.message || 'Could not set the project')
    } finally {
      setBusy(false)
    }
  }

  function restartFreshSignIn() {
    setCode('')
    setError('')
    setShowFresh(true)
    setPhase('link')
    setStartAttempt(current => current + 1)
  }

  return (
    <Screen
      ctx={ctx}
      title={phase === 'project' ? 'Choose a project' : 'Sign in with Google'}
      subtitle={connection.name}
      back={{ name: 'detail', id: connection.id }}
    >
      {phase === 'link' && reuseSources.length > 0 && !showFresh ? (
        // Reuse stays one tap when there is one source. Multiple sources may
        // hold different credentials, so let the owner choose explicitly.
        <>
          <Note>
            {reuseSources.length === 1
              ? "You're already signed in to Google — reuse it for this service too. No approval needed; just pick a project next."
              : "You have more than one Google sign-in available. Choose which connection to reuse from; no new approval is needed."}
          </Note>
          {reuseSources.length === 1 ? (
            <div>
              <Button disabled={busy} onClick={() => reuse(reuseSources[0])}>
                {reusingId === reuseSources[0].connector_id
                  ? 'Connecting…' : 'Use your Google account'}
              </Button>
            </div>
          ) : (
            <List className="cx-rows" label="Google sign-ins">
              {reuseSources.map(source => (
                <ListRow key={source.connector_id} wrap chevron
                  disabled={busy}
                  onClick={() => reuse(source)}
                  title={reusingId === source.connector_id
                    ? 'Connecting…' : `Reuse sign-in from ${source.name}`}
                  subtitle={byId.get(source.connector_id)?.user_project} />
              ))}
            </List>
          )}
          <div>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setShowFresh(true)}>
              Use a different Google account
            </Button>
          </div>
        </>
      ) : phase === 'link' ? (
        <>
          {reuseSources.length > 0 && (
            <div>
              <Button variant="outline" size="sm" icon={<ArrowLeft />} onClick={() => setShowFresh(false)}>
                Reuse an existing Google sign-in
              </Button>
            </div>
          )}
          <Note>
            Open the Google sign-in page, approve access, then paste the code
            Google shows you here. There is no OAuth app to create — this
            uses Google's own sign-in.
          </Note>
          {startError ? (
            <Alert tone="danger" actions={(
              <Button size="sm" onClick={() => {
                setStartError('')
                setStartAttempt(current => current + 1)
              }}>
                Try again
              </Button>
            )}>
              {startError}
            </Alert>
          ) : (
            <div>
              <Button href={authUrl || undefined} disabled={!authUrl}
                target={authUrl ? '_blank' : undefined} rel={authUrl ? 'noopener noreferrer' : undefined}
                onClick={() => setShowFresh(true)}>
                {authUrl ? 'Open Google sign-in' : 'Preparing…'}
              </Button>
            </div>
          )}
          <Stack as="form" gap={4} onSubmit={connect}>
            <Field label="Code from Google">
              <Input type="text" inputMode="text" autoComplete="off"
                placeholder="Paste the code here"
                value={code}
                onChange={event => setCode(event.target.value)} />
            </Field>
            <div>
              <Button type="submit"
                disabled={busy || !code.trim() || !flowState}>
                {busy ? 'Connecting…' : 'Connect'}
              </Button>
            </div>
          </Stack>
        </>
      ) : (
        <>
          <Note>
            Choose the Google Cloud project used for API quota and billing.
            The service's API may need enabling there, and your Google
            account needs access. You can change this later.
          </Note>
          {loadingProjects && (
            <Note role="status">Loading your projects…</Note>
          )}
          {projects.length > 0 && (
            <List className="cx-rows" label="Your Google Cloud projects">
              {projects.map(project => {
                const isCurrent = project.project_id === currentProject
                return (
                  <ListRow key={project.project_id} wrap
                    disabled={busy || isCurrent} current={isCurrent}
                    onClick={() => choose(project.project_id)}
                    title={project.name}
                    subtitle={<span className="cx-mono">{project.project_id}</span>}
                    trail={isCurrent && <Badge>Current</Badge>} chevron={!isCurrent} />
                )
              })}
            </List>
          )}
          {projectsLoaded && projects.length === 0 && !loadingProjects && (
            <Note>
              Couldn't list your projects automatically — enter the project ID
              below (you'll find it in the Google Cloud console).
            </Note>
          )}
          <Stack as="form" gap={4}
            onSubmit={event => { event.preventDefault(); choose(projectInput) }}>
            <Field label={projects.length > 0 ? 'Or enter a project ID' : 'Project ID'}>
              <Input type="text" inputMode="text" autoComplete="off"
                placeholder="my-project-123"
                value={projectInput}
                onChange={event => setProjectInput(event.target.value)} />
            </Field>
            <div>
              <Button type="submit"
                disabled={busy || !projectInput.trim()}>
                {busy ? 'Saving…' : 'Use this project'}
              </Button>
            </div>
          </Stack>
        </>
      )}
      {error && (
        <Alert tone="danger" actions={phase === 'link' && (
          <Button size="sm" onClick={restartFreshSignIn}>Restart sign-in</Button>
        )}>
          {error}
        </Alert>
      )}
    </Screen>
  )
}

function SuggestionsScreen({ ctx }) {
  const { pending, permissionBlocked, addedUrls, open } = ctx
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const visible = [...SUGGESTIONS]
    .filter(suggestion => !needle || (
      `${suggestion.name} ${suggestion.tagline} ${suggestion.detail}`
        .toLowerCase()
        .includes(needle)
    ))
    .sort((a, b) =>
      Number(addedUrls.has(normalizedUrl(a.url)))
      - Number(addedUrls.has(normalizedUrl(b.url))))
  return (
    <Screen
      ctx={ctx}
      title="Suggestions"
      subtitle="Provider-published services, checked when added"
      back={{ name: 'list' }}
    >
      <SearchField autoFocus value={query} onChange={setQuery} label="Search suggestions" placeholder="Search suggestions…" />
      {visible.length === 0 && (
        <Note role="status">
          Nothing matches "{query.trim()}" — the agent can also add any
          service by address from the main screen.
        </Note>
      )}
      <Stack as="ul" gap={2} aria-label="Suggested services">
        {visible.map(suggestion => (
          <Card key={suggestion.id} as="li">
            <div className="cx-suggestion">
              <AppIcon src={suggestion.icon} name={suggestion.name} size={34} />
              <div className="cx-suggestion-text">
                <h2 className="cx-suggestion-name">{suggestion.name}</h2>
                <Note>{suggestion.tagline}</Note>
              </div>
              {addedUrls.has(normalizedUrl(suggestion.url)) ? <Badge tone="success">Added</Badge> : (
                <Button size="sm" aria-label={`Add ${suggestion.name}`}
                  disabled={pending || permissionBlocked}
                  onClick={() => open({ name: 'add', prefill: suggestion })}>
                  Add
                </Button>
              )}
            </div>
            <p className="cx-suggestion-detail">{suggestion.detail}</p>
            <span className="cx-meta">
              {suggestion.signIn
                ? 'Sign-in required'
                : (suggestion.needsKey ? 'Needs an API key' : 'No key needed')}
              {' · '}{suggestion.costNote}
            </span>
          </Card>
        ))}
      </Stack>
    </Screen>
  )
}

export default function Integrations({ appId, token }) {
  const [connections, setConnections] = useState(null) // null = first load
  const [loadError, setLoadError] = useState(null)
  const [view, setView] = useState({ name: 'list' })
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState('')
  const [signingInId, setSigningInId] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(null)
  const [probingId, setProbingId] = useState(null)
  const mutationPending = useRef(false)
  const signInPending = useRef(false)
  const oauthMessageCleanup = useRef(null)
  const readySignalled = useRef(false)
  const probedAt = useRef(new Map())

  const load = useCallback(async () => {
    try {
      const rows = await listConnections(token)
      setConnections(rows)
      setLoadError(null)
      if (!readySignalled.current) {
        readySignalled.current = true
        window.mobius?.signal?.('app_ready', { item_count: rows.length })
      }
      return rows
    } catch (error) {
      setLoadError(error)
      if (!readySignalled.current) {
        readySignalled.current = true
        window.mobius?.signal?.('error', { message: error.message })
      }
    }
  }, [token])

  useEffect(() => {
    load()
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  useEffect(() => () => {
    oauthMessageCleanup.current?.()
    oauthMessageCleanup.current = null
  }, [])

  async function perform(action) {
    if (mutationPending.current) {
      setActionError('Another change is still finishing.')
      return null
    }
    mutationPending.current = true
    setPending(true)
    setActionError('')
    try {
      const result = await action()
      await load()
      return result
    } catch (error) {
      // The change may have committed server-side (lost response) or hit a
      // stale generation — resync so a row cannot wedge behind stale state.
      load()
      setActionError(error.message || 'Could not update the connection')
      return null
    } finally {
      mutationPending.current = false
      setPending(false)
    }
  }

  const rows = connections || []
  const byId = useMemo(() => {
    const map = new Map()
    rows.forEach(row => map.set(row.id, row))
    return map
  }, [rows])
  const addedUrls = useMemo(
    () => new Set(rows.map(row => normalizedUrl(row.url))),
    [rows],
  )
  const iconByUrl = useMemo(
    () => new Map(SUGGESTIONS
      .filter(s => s.icon)
      .map(s => [normalizedUrl(s.url), s.icon])),
    [],
  )
  const enabledCount = rows.filter(
    row => row.enabled && row.status === 'ok',
  ).length

  function open(next) {
    setActionError('')
    setConfirmRemove(null)
    setView(next)
  }

  async function toggle(connection) {
    await perform(() => updateConnection(
      token, connection.id, connection.generation,
      { enabled: !connection.enabled },
    ))
  }

  async function recheck(connection) {
    await perform(() => recheckConnection(
      token, connection.id, connection.generation,
    ))
  }

  // Sign-in opens the provider's consent screen in a popup. The platform holds
  // the tokens; this app only learns success via the callback page's postMessage
  // (or, if the popup is blocked from messaging back, the next list refresh).
  // If the provider can't self-register, start reports needs_client_setup and
  // we open the setup screen to collect the owner's own app credentials first.
  async function signIn(connection, reservedPopup = null) {
    setActionError('')
    // Google Cloud connections use the link-and-code flow (no popup, no
    // callback): route to the dedicated screen, which also handles picking the
    // billing project when the owner is already signed in but hasn't chosen one.
    if (isGoogleCloud(connection)) {
      closePopup(reservedPopup)
      open({ name: 'google-signin', id: connection.id })
      return
    }
    if (signInPending.current) {
      closePopup(reservedPopup)
      setActionError('Another sign-in is still starting.')
      return
    }
    // Reserve the window synchronously while a direct tap still carries user
    // activation. Discovery/registration can take longer than popup blockers
    // allow; if even this reservation is blocked we render a direct link.
    const popup = reservedPopup || preopenOAuthPopup()
    signInPending.current = true
    setSigningInId(connection.id)
    let started
    try {
      started = await startSignIn(token, connection.id, connection.generation)
    } catch (error) {
      closePopup(popup)
      setActionError(error.message || 'Could not start sign-in')
      return
    } finally {
      signInPending.current = false
      setSigningInId(null)
    }
    if (started.needs_client_setup) {
      closePopup(popup)
      open({
        name: 'client-setup', id: connection.id,
        issuer: started.issuer, redirectUri: started.redirect_uri,
      })
      return
    }
    const authorizeUrl = started.authorize_url
    if (!authorizeUrl) {
      closePopup(popup)
      setActionError('The provider did not return a sign-in address.')
      return
    }
    oauthMessageCleanup.current?.()
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return
      if (popup && event.source !== popup) return
      if (event?.data?.type !== 'mobius-connector-oauth') return
      oauthMessageCleanup.current?.()
      oauthMessageCleanup.current = null
      if (event.data.ok === false) {
        setActionError('Sign-in did not complete. Try again.')
      }
      load()
    }
    window.addEventListener('message', onMessage)
    oauthMessageCleanup.current = () => {
      window.removeEventListener('message', onMessage)
    }
    let navigated = false
    if (popup && !popup.closed) {
      try {
        popup.location.href = authorizeUrl
        navigated = true
      } catch { /* use the direct-link fallback below */ }
    }
    if (!navigated) {
      closePopup(popup)
      oauthMessageCleanup.current?.()
      oauthMessageCleanup.current = null
      open({
        name: 'browser-signin', id: connection.id, authorizeUrl,
      })
    }
  }

  async function disconnect(connection) {
    await perform(() => signOut(token, connection.id, connection.generation))
  }

  async function removeClientCredentials(connection) {
    const removed = await perform(() => clearOAuthClient(
      token, connection.id, connection.generation,
    ))
    if (removed !== null) open({ name: 'detail', id: connection.id })
  }

  // Opening a card freshens its status quietly. Safe by construction: a
  // transient failure keeps last known health server-side, and a toggle that
  // races this probe rotates the row generation so the stale write misses.
  // Throttled so hopping between cards doesn't hammer the remote service;
  // deliberately outside perform() so the toggle stays live while checking.
  async function autoProbe(connection) {
    if (!connection) return
    const last = probedAt.current.get(connection.id) || 0
    if (Date.now() - last < 60000) return
    probedAt.current.set(connection.id, Date.now())
    setProbingId(connection.id)
    try {
      await recheckConnection(token, connection.id, connection.generation)
    } catch {
      // Quiet freshen: the row's own status tells the story after reload.
    } finally {
      setProbingId(current => (current === connection.id ? null : current))
      load()
    }
  }

  async function remove(connection) {
    const done = await perform(() => removeConnection(
      token, connection.id, connection.generation,
    ))
    setConfirmRemove(null)
    if (done !== null) open({ name: 'list' })
  }

  const permissionBlocked = loadError && loadError.status === 403

  const ctx = {
    appId, token, rows, connections, loadError, permissionBlocked, enabledCount,
    view, open, load, pending, actionError, confirmRemove, setConfirmRemove,
    probingId, signingInId, byId, addedUrls, iconByUrl,
    toggle, recheck, signIn, disconnect, removeClientCredentials,
    autoProbe, remove,
  }

  return (
    <>
      {/* Identity-scoped screens use id + generation: a parent re-render
          keeps the instance (typed state survives the window-focus refresh),
          but a deleted/recreated row that reuses a numeric id remounts before
          old credentials or Google flow state can reach the replacement. */}
      {view.name === 'detail' ? (
        <DetailScreen key={`${view.id}:${byId.get(view.id)?.generation || ''}`} ctx={ctx} />
      )
        : view.name === 'add' ? <AddScreen ctx={ctx} />
        : view.name === 'client-setup' ? (
          <ClientSetupScreen
            key={`${view.id}:${byId.get(view.id)?.generation || ''}`} ctx={ctx} />
        )
        : view.name === 'browser-signin' ? (
          <BrowserSignInScreen
            key={`${view.id}:${byId.get(view.id)?.generation || ''}`} ctx={ctx} />
        )
        : view.name === 'google-signin' ? (
          <GoogleSignInScreen
            key={`${view.id}:${byId.get(view.id)?.generation || ''}`} ctx={ctx} />
        )
        : view.name === 'suggestions' ? <SuggestionsScreen ctx={ctx} />
        : <ListScreen ctx={ctx} />}
    </>
  )
}
