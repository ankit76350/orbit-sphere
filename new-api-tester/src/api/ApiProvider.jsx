/**
 * The one place the app talks to the backend.
 *
 * Screens call `call('activate-school', { pathParams: { id } })` and get the result back.
 * Everything else happens here: the tenant header is added, the call is written into the
 * activity log, and anything that CHANGES something opens the details pop-up straight away —
 * what was sent, what came back, how long it took.
 *
 * Reads are silent. A GET runs when a page loads, and a pop-up on every page load would be
 * unusable; a list that fails says so in the page itself instead.
 *
 * The paths and methods are not repeated here — they come from config/endpoints.js, which is
 * generated from the Postman collection.
 *
 * The contexts and the hooks that read them are in apiContext.js — see the note there for why
 * there are two of them, and why this file must export nothing but its component.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { sendRequest } from '../lib/httpClient.js';
import { store } from '../lib/store.js';
import { buildCall } from './buildCall.js';
import { ApiActionsContext, ApiStateContext } from './apiContext.js';

/**
 * The stand-in result for an environment with no address. Shaped exactly like a real one, so
 * the activity list and the details pop-up handle it without a special case.
 */
function notConfigured(prepared, environment) {
  const now = new Date().toISOString();
  return {
    ok: false,
    request: prepared,
    status: null,
    statusText: null,
    headers: {},
    bodyText: '',
    bodyJson: null,
    jsonParseError: null,
    sizeBytes: 0,
    durationMs: 0,
    startedAtIso: now,
    finishedAtIso: now,
    timeoutMs: 0,
    error: {
      kind: 'not-configured',
      title: `${environment.name} has no address`,
      message: `Nothing was sent. ${environment.name} has no server address set, so there is nowhere to send it.`,
      hint: 'Pick "Development (proxy)" in the header to work against the local backend.',
    },
  };
}

/**
 * The stand-in result for an address with a hole in it: a path part such as {year} that nothing
 * filled, because the navbar has no academic year picked or a screen was opened before its id
 * loaded. Sent as it is, the address would go out with two slashes together and the backend
 * would answer 404 NO_SUCH_API about an address nobody meant to send. Shaped like a real
 * answer, with a code and a message in the body, so every screen shows it in its own error card.
 */
function addressIncomplete(prepared, missing) {
  const now = new Date().toISOString();
  const names = missing.map((name) => `{${name}}`).join(' and ');
  const hint = missing.includes('year')
    ? 'In the navbar at the top, pick the School you signed in to, then the Year (its list fills once a school is picked), then try again.'
    : 'Open the record from its list so the id is in the address, then try again.';
  const message = `Nothing was sent. The address ${prepared.path} needs ${names}, and nothing filled it in. ${hint}`;
  return {
    ok: false,
    request: prepared,
    status: null,
    statusText: null,
    headers: {},
    bodyText: JSON.stringify({ code: 'ADDRESS_INCOMPLETE', message }),
    bodyJson: { code: 'ADDRESS_INCOMPLETE', message },
    jsonParseError: null,
    sizeBytes: 0,
    durationMs: 0,
    startedAtIso: now,
    finishedAtIso: now,
    timeoutMs: 0,
    error: {
      kind: 'address-incomplete',
      title: `The address needs ${names}`,
      message,
      hint,
    },
  };
}

export default function ApiProvider({ children }) {
  const [environments] = useState(() => store.loadEnvironments());
  const [environmentId, setEnvironmentId] = useState(() => store.loadActiveEnvironmentId());
  const [log, setLog] = useState([]);
  const [inspecting, setInspecting] = useState(null);

  // Which school the app is acting as, for the school surface. The platform surface names its
  // school in the URL and ignores this entirely.
  const [actingSubdomain, setActingSubdomain] = useState(() => store.loadActingSubdomain());

  // Which academic year the school surface is working in. A year is named, and a name is only
  // unique within one school, so this is cleared whenever the school changes — see chooseSchool.
  const [actingAcademicYear, setActingAcademicYear] =
    useState(() => store.loadActingAcademicYear());

  const environment = useMemo(
    () => environments.find((one) => one.id === environmentId) || environments[0],
    [environments, environmentId],
  );

  // Read through a ref inside call(), so switching environment does not give call() a new
  // identity and quietly reintroduce the reload loop.
  //
  // Assigning to a ref during render is what the linter objects to, and here it is the whole
  // point: call() has to keep ONE identity for the life of the provider. Putting `environment`
  // in its dependencies instead would give every screen that loads itself a new load(), which
  // re-runs the effect, which calls again — the loop this ref exists to prevent.
  const environmentRef = useRef(environment);
  // oxlint-disable-next-line react/refs
  environmentRef.current = environment;

  const chooseEnvironment = useCallback((id) => {
    setEnvironmentId(id);
    store.saveActiveEnvironmentId(id);
  }, []);

  // Same ref trick as the environment, and for the same reason: call() has to keep one identity.
  const actingRef = useRef(actingSubdomain);
  // oxlint-disable-next-line react/refs
  actingRef.current = actingSubdomain;

  const chooseSchool = useCallback((subdomain) => {
    const next = subdomain ? subdomain.trim() : null;
    setActingSubdomain(next);
    store.saveActingSubdomain(next);

    // THE YEAR GOES WITH IT. Academic years are identified by name, and a name is unique only
    // within a school: "2026-2027" is a different document for every tenant. Keeping the old
    // name would point every year-scoped call at a year the new school may not have, and the
    // 404 would read as a broken endpoint rather than a stale choice.
    setActingAcademicYear(null);
    store.saveActingAcademicYear(null);
  }, []);

  const chooseAcademicYear = useCallback((name) => {
    const next = name ? name.trim() : null;
    setActingAcademicYear(next);
    store.saveActingAcademicYear(next);
  }, []);

  const call = useCallback(
    async (endpointId, options = {}) => {
      const environment = environmentRef.current;

      // The school surface reads the tenant from a header and never from the URL, so every call
      // to it needs one. Filled in here rather than at each call site: a screen that forgot
      // would get a 400 TENANT_NOT_RESOLVED that looks like a bug in the screen, and one that
      // passed the wrong school would be worse — it would answer, about the wrong tenant.
      const withTenant = options.subdomain
        ? options
        : { ...options, subdomain: actingRef.current || undefined };

      const { endpoint, prepared } = buildCall(endpointId, withTenant, environment);

      // A path part nothing filled in would go out as two slashes together. Say which part,
      // rather than sending an address nobody meant and showing the backend's 404 for it.
      const missing = endpoint.pathParams
        .map((param) => param.name)
        .filter((name) => String(withTenant.pathParams?.[name] ?? '').trim() === '');

      // An environment nobody has set up yet has no address. Say that, rather than letting the
      // browser fail to look up a host and report it as a network error.
      const result = missing.length
        ? addressIncomplete(prepared, missing)
        : environment?.placeholder && !environment.baseUrl
          ? notConfigured(prepared, environment)
          : await sendRequest(prepared, { timeoutMs: store.loadTimeout() });

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        at: result.startedAtIso,
        endpointId,
        endpointName: endpoint.name,
        action: options.label || endpoint.name,
        module: endpoint.module,
        method: result.request.method,
        path: result.request.path,
        url: result.request.url,
        status: result.status,
        ok: result.ok,
        durationMs: result.durationMs,
        sizeBytes: result.sizeBytes,
        environmentName: environment?.name,
        result,
        endpoint,
      };
      setLog((was) => [entry, ...was].slice(0, 100));

      // Anything that changes something shows its answer straight away. A read does not: it
      // runs on page load, and the page shows its own message if it fails.
      if (endpoint.method !== 'GET') setInspecting(entry);

      return result;
    },
    [],
  );

  const clearLog = useCallback(() => setLog([]), []);

  const actions = useMemo(
    () => ({ call, inspect: setInspecting, clearLog, chooseEnvironment, chooseSchool,
      chooseAcademicYear }),
    [call, clearLog, chooseEnvironment, chooseSchool, chooseAcademicYear],
  );

  const state = useMemo(
    () => ({ log, inspecting, environment, environments, actingSubdomain, actingAcademicYear }),
    [log, inspecting, environment, environments, actingSubdomain, actingAcademicYear],
  );

  return (
    <ApiActionsContext.Provider value={actions}>
      <ApiStateContext.Provider value={state}>{children}</ApiStateContext.Provider>
    </ApiActionsContext.Provider>
  );
}
